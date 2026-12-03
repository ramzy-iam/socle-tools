// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

#[allow(dead_code)]
mod common;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use common::{Recorder, wait_for_end};
use image::{GenericImageView, ImageFormat};
use lopdf::content::{Content, Operation as ContentOperation};
use lopdf::{
    Document, EncryptionState, EncryptionVersion, Object, Permissions, Stream, dictionary,
};
use serde_json::json;
use socle_engine::job::{ItemState, Job, JobOrigin, JobState};
use socle_engine::pdf_to_images::PdfToImages;
use socle_engine::pdfium;
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;

/// Where `pnpm fetch-deps` places PDFium.
const LIBRARIES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../app/src-tauri/libraries");
/// A4 in points.
const A4: (f32, f32) = (595.28, 841.89);

fn use_fetched_pdfium() {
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

/// A PDF of A4 pages, each with a black square in its middle and its number written above.
fn pdf(pages: usize) -> Document {
    let mut document = Document::with_version("1.5");
    let pages_id = document.new_object_id();
    let font_id = document.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });
    let kids: Vec<Object> = (1..=pages)
        .map(|number| {
            let content = Content {
                operations: vec![
                    ContentOperation::new("rg", vec![0.into(), 0.into(), 0.into()]),
                    ContentOperation::new(
                        "re",
                        vec![197.into(), 320.into(), 200.into(), 200.into()],
                    ),
                    ContentOperation::new("f", vec![]),
                    ContentOperation::new("BT", vec![]),
                    ContentOperation::new("Tf", vec!["F1".into(), 36.into()]),
                    ContentOperation::new("Td", vec![72.into(), 720.into()]),
                    ContentOperation::new(
                        "Tj",
                        vec![Object::string_literal(format!("Page {number}"))],
                    ),
                    ContentOperation::new("ET", vec![]),
                ],
            };
            let content_id =
                document.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
            document
                .add_object(dictionary! {
                    "Type" => "Page",
                    "Parent" => pages_id,
                    "MediaBox" => vec![0.into(), 0.into(), A4.0.into(), A4.1.into()],
                    "Contents" => content_id,
                    "Resources" => dictionary! { "Font" => dictionary! { "F1" => font_id } },
                })
                .into()
        })
        .collect();
    document.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => kids,
            "Count" => i64::try_from(pages).unwrap(),
        }),
    );
    let catalog_id = document.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    document.trailer.set("Root", catalog_id);
    document
}

fn save(mut document: Document, folder: &Path, name: &str) -> PathBuf {
    let path = folder.join(name);
    document.save(&path).unwrap();
    path
}

fn files_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

async fn to_images(paths: Vec<PathBuf>, options: serde_json::Value) -> Job {
    use_fetched_pdfium();
    let registry = Registry::new(vec![Box::new(PdfToImages)]).unwrap();
    let queue = Queue::new(Arc::new(registry), Recorder::default().sink());
    let job_id = queue
        .submit("pdf_to_images", JobOrigin::User, paths, options, None)
        .await
        .unwrap();
    wait_for_end(&queue, &job_id).await
}

fn failure_code(job: &Job) -> &'static str {
    let ItemState::Failed { error } = &job.items[0].state else {
        panic!("item is {:?}", job.items[0].state);
    };
    error.code
}

fn within_one(actual: u32, expected: u32) -> bool {
    actual.abs_diff(expected) <= 1
}

#[tokio::test]
async fn a_five_page_pdf_at_150_dpi_becomes_five_png_images_named_after_the_file() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(pdf(5), folder.path(), "report.pdf");
    let original = fs::read(&path).unwrap();

    let job = to_images(vec![path.clone()], json!({ "format": "png", "dpi": 150 })).await;

    assert_eq!(job.state, JobState::Done);
    let pages_folder = folder.path().join("report");
    let expected: Vec<String> = (1..=5)
        .map(|number| format!("report-p{number}.png"))
        .collect();
    assert_eq!(files_in(&pages_folder), expected);
    for name in &expected {
        let file = pages_folder.join(name);
        assert_eq!(
            image::guess_format(&fs::read(&file).unwrap()).unwrap(),
            ImageFormat::Png
        );
        let page = image::open(&file).unwrap();
        let (width, height) = page.dimensions();
        assert!(
            within_one(width, 1240) && within_one(height, 1754),
            "{width} x {height}"
        );
        // The square in the middle is drawn in black on a white page.
        assert_eq!(page.get_pixel(width / 2, height / 2).0, [0, 0, 0, 255]);
        assert_eq!(page.get_pixel(10, 10).0, [255, 255, 255, 255]);
    }
    assert_eq!(files_in(folder.path()), ["report", "report.pdf"]);
    assert_eq!(fs::read(&path).unwrap(), original);
}

#[tokio::test]
async fn jpg_uses_the_chosen_quality_and_png_jpg_and_webp_are_offered() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(pdf(1), folder.path(), "page.pdf");

    let low = to_images(
        vec![path.clone()],
        json!({ "format": "jpg", "quality": 30 }),
    )
    .await;
    let high = to_images(
        vec![path.clone()],
        json!({ "format": "jpg", "quality": 95 }),
    )
    .await;
    let webp = to_images(vec![path.clone()], json!({ "format": "webp" })).await;
    let png = to_images(vec![path], json!({ "format": "png", "dpi": 72 })).await;

    let size = |job: &Job| job.items[0].outputs[0].size;
    assert!(size(&low) < size(&high), "{} < {}", size(&low), size(&high));
    for (job, format, extension) in [
        (&low, ImageFormat::Jpeg, "jpg"),
        (&high, ImageFormat::Jpeg, "jpg"),
        (&webp, ImageFormat::WebP, "webp"),
        (&png, ImageFormat::Png, "png"),
    ] {
        assert_eq!(job.state, JobState::Done);
        let output = &job.items[0].outputs[0].path;
        assert_eq!(output.extension().unwrap(), extension);
        let bytes = fs::read(output).unwrap();
        assert_eq!(image::guess_format(&bytes).unwrap(), format);
        assert!(image::load_from_memory(&bytes).is_ok());
    }
}

#[tokio::test]
async fn pages_of_a_twenty_page_pdf_are_numbered_from_p01_to_p20() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(pdf(20), folder.path(), "book.pdf");

    let job = to_images(vec![path], json!({ "dpi": 72 })).await;

    assert_eq!(job.state, JobState::Done);
    let expected: Vec<String> = (1..=20)
        .map(|number| format!("book-p{number:02}.png"))
        .collect();
    assert_eq!(files_in(&folder.path().join("book")), expected);
}

#[tokio::test]
async fn a_pdf_that_needs_a_password_is_refused_and_leaves_no_folder() {
    let folder = tempfile::tempdir().unwrap();
    let mut document = pdf(1);
    // The encryption key is derived from the file identifier.
    let id = Object::string_literal(b"socle-test-file-id".to_vec());
    document.trailer.set("ID", vec![id.clone(), id]);
    let version = EncryptionVersion::V2 {
        document: &document,
        owner_password: "owner",
        user_password: "open-me",
        key_length: 128,
        permissions: Permissions::all(),
    };
    let state = EncryptionState::try_from(version).unwrap();
    document.encrypt(&state).unwrap();
    let path = save(document, folder.path(), "locked.pdf");

    let job = to_images(vec![path], json!({})).await;

    assert_eq!(job.state, JobState::Failed);
    assert_eq!(failure_code(&job), "pdf-encrypted");
    assert_eq!(files_in(folder.path()), ["locked.pdf"]);
}

#[tokio::test]
async fn a_damaged_pdf_is_refused_and_leaves_no_folder() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("broken.pdf");
    fs::write(&path, b"%PDF-1.7\nthis is not a PDF body").unwrap();

    let job = to_images(vec![path], json!({})).await;

    assert_eq!(job.state, JobState::Failed);
    assert_eq!(failure_code(&job), "file-damaged");
    assert_eq!(files_in(folder.path()), ["broken.pdf"]);
}

#[tokio::test]
async fn a_page_too_large_to_render_is_refused_before_it_is_drawn() {
    let folder = tempfile::tempdir().unwrap();
    let mut document = pdf(1);
    // 14 400 points is the largest page size PDF allows: 200 inches, 60 000 pixels at 300 dpi.
    for object in document.objects.values_mut() {
        if let Ok(page) = object.as_dict_mut()
            && page.has_type(b"Page")
        {
            page.set(
                "MediaBox",
                vec![0.into(), 0.into(), 14_400.into(), 14_400.into()],
            );
        }
    }
    let path = save(document, folder.path(), "poster.pdf");

    let job = to_images(vec![path], json!({ "dpi": 300 })).await;

    assert_eq!(job.state, JobState::Failed);
    assert_eq!(failure_code(&job), "image-too-large");
    assert_eq!(files_in(folder.path()), ["poster.pdf"]);
}
