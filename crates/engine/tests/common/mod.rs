// Shared by the queue and output tests.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Deserialize;
use socle_engine::files::FileKind;
use socle_engine::job::{EventSink, Job, JobContext, JobEvent};
use socle_engine::operation::{Item, OpError, Operation, Resource, RunFuture, parse_options};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;
use tokio::time::{Instant, sleep};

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

// The queue and output tests make no video.
#[allow(dead_code)]
pub mod video;
