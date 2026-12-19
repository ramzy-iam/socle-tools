// Shared by the queue, output and fixture tests.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use lopdf::{Document, Object, Stream, dictionary};
use serde::Deserialize;
use socle_engine::files::FileKind;
use socle_engine::job::{EventSink, Job, JobContext, JobEvent};
use socle_engine::operation::{Item, OpError, Operation, Resource, RunFuture, parse_options};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;
use socle_engine::{pdfium, sidecar};
use socle_sidecar::{Pins, Runner};
use tokio::time::{Instant, sleep};

/// Where `pnpm fetch-deps` places the sidecars and PDFium.
const BINARIES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../app/src-tauri/binaries");
const LIBRARIES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../app/src-tauri/libraries");

/// The folder large cases are generated in, under the target directory (never committed).
const LARGE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/large-fixtures");

pub type Run = Box<dyn Fn(Item, JobContext) -> RunFuture<'static> + Send + Sync>;

/// An operation whose work is given by each test. It takes no options.
pub struct Probe {
    pub id: &'static str,
    pub resource: Resource,
    pub accepts: &'static [FileKind],
    pub output_size: Option<u64>,
    pub run: Run,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct NoOptions {}

impl Operation for Probe {
    fn id(&self) -> &'static str {
        self.id
    }

    fn accepts(&self) -> &'static [FileKind] {
        self.accepts
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::json_schema!({ "type": "object" })
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        parse_options::<NoOptions>(options).map(drop)
    }

    fn resource(&self) -> Resource {
        self.resource
    }

    fn estimate_output_size(&self, _input_size: u64, _options: &serde_json::Value) -> Option<u64> {
        self.output_size
    }

    fn run<'a>(
        &'a self,
        item: Item,
        _options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        (self.run)(item, ctx.clone())
    }
}

/// A probe on text files, which the engine classifies as `unknown`, with no size estimate.
pub fn probe(
    id: &'static str,
    resource: Resource,
    run: impl Fn(Item, JobContext) -> RunFuture<'static> + Send + Sync + 'static,
) -> Box<dyn Operation> {
    Box::new(Probe {
        id,
        resource,
        accepts: &[FileKind::Unknown],
        output_size: None,
        run: Box::new(run),
    })
}

/// Every event with the time it was sent.
#[derive(Clone, Default)]
pub struct Recorder {
    events: Arc<Mutex<Vec<(Instant, JobEvent)>>>,
}

impl Recorder {
    pub fn sink(&self) -> EventSink {
        let events = Arc::clone(&self.events);
        Arc::new(move |event| events.lock().unwrap().push((Instant::now(), event)))
    }

    pub fn events(&self) -> Vec<(Instant, JobEvent)> {
        self.events.lock().unwrap().clone()
    }
}

pub fn queue(operations: Vec<Box<dyn Operation>>, recorder: &Recorder) -> Queue {
    Queue::new(
        Arc::new(Registry::new(operations).unwrap()),
        recorder.sink(),
    )
}

/// Text files, which the engine classifies as `unknown`.
pub fn text_files(folder: &Path, names: &[String]) -> Vec<PathBuf> {
    names
        .iter()
        .map(|name| {
            let path = folder.join(name);
            fs::write(&path, "plain text").unwrap();
            path
        })
        .collect()
}

pub async fn wait_for_end(queue: &Queue, job_id: &str) -> Job {
    loop {
        let job = queue
            .list()
            .into_iter()
            .find(|job| job.id == job_id)
            .unwrap();
        if job.state.is_finished() {
            return job;
        }
        sleep(Duration::from_millis(10)).await;
    }
}

/// Points the sidecar runner at the fetched binaries, failing with the same message the other
/// sidecar tests use when qpdf is missing.
pub fn use_fetched_qpdf() {
    let folder = Path::new(BINARIES);
    let present = fs::read_dir(folder)
        .map(|mut entries| {
            entries.any(|entry| {
                entry.is_ok_and(|entry| entry.file_name().to_string_lossy().starts_with("qpdf-"))
            })
        })
        .unwrap_or(false);
    assert!(
        present,
        "qpdf is not in {BINARIES}: run `pnpm fetch-deps` first"
    );
    sidecar::set_runner(Runner::fetched(
        folder.to_path_buf(),
        Pins::bundled().unwrap(),
    ));
}

/// Points the engine at the fetched PDFium, failing with the same message the other PDFium tests
/// use when it is missing.
pub fn use_fetched_pdfium() {
    let folder = Path::new(LIBRARIES);
    let present = fs::read_dir(folder)
        .map(|mut entries| entries.any(|entry| entry.is_ok_and(|entry| is_pdfium(&entry.path()))))
        .unwrap_or(false);
    assert!(
        present,
        "PDFium is not in {LIBRARIES}: run `pnpm fetch-deps` first"
    );
    pdfium::set_library_folder(folder.to_path_buf());
}

fn is_pdfium(path: &Path) -> bool {
    path.file_stem()
        .is_some_and(|stem| stem == "pdfium" || stem == "libpdfium")
}

/// A 500-page PDF generated on demand under the target directory, reused when already there, so
/// a large case is never committed (FND-15).
pub fn large_pdf() -> PathBuf {
    let path = PathBuf::from(LARGE).join("500-pages.pdf");
    if path.exists() {
        return path;
    }
    fs::create_dir_all(LARGE).unwrap();
    let mut document = Document::with_version("1.5");
    let pages_id = document.new_object_id();
    let kids: Vec<Object> = (0..500)
        .map(|_| {
            let content_id = document.add_object(Stream::new(dictionary! {}, Vec::new()));
            document
                .add_object(dictionary! {
                    "Type" => "Page",
                    "Parent" => pages_id,
                    "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
                    "Contents" => content_id,
                })
                .into()
        })
        .collect();
    document.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => kids,
            "Count" => 500,
        }),
    );
    let catalog_id = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
    document.trailer.set("Root", catalog_id);
    document.save(&path).unwrap();
    path
}
