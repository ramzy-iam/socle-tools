// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

#[allow(dead_code)]
mod common;

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use common::{Probe, Recorder, queue, wait_for_end};
use lopdf::content::{Content, Operation as ContentOperation};
use lopdf::{
    Document, EncryptionState, EncryptionVersion, Object, Permissions, Stream, dictionary,
};
use serde_json::json;
use socle_engine::files::FileKind;
use socle_engine::job::{ItemState, Job, JobOrigin, JobState};
use socle_engine::operation::{Operation, Resource};
use socle_engine::pdf_split::PdfSplit;
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;
use tokio::time::sleep;

/// A PDF with one page per label, each page showing its label. The page size is set on the page
/// tree, not on the pages, as many PDF writers do.
fn pdf(labels: &[String]) -> Document {
    let mut document = Document::with_version("1.5");
    let pages_id = document.new_object_id();
    let font_id = document.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Courier",
    });
    let kids: Vec<Object> = labels
        .iter()
        .map(|label| {
            let content = Content {
                operations: vec![
                    ContentOperation::new("BT", vec![]),
                    ContentOperation::new("Tf", vec!["F1".into(), 24.into()]),
                    ContentOperation::new("Td", vec![100.into(), 600.into()]),
                    ContentOperation::new("Tj", vec![Object::string_literal(label.as_str())]),
                    ContentOperation::new("ET", vec![]),
                ],
            };
            let content_id =
                document.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
            document
                .add_object(dictionary! {
                    "Type" => "Page",
                    "Parent" => pages_id,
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
            "Count" => i64::try_from(labels.len()).unwrap(),
            "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
        }),
    );
    let catalog_id = document.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    document.trailer.set("Root", catalog_id);
    document
}

fn labels(count: usize) -> Vec<String> {
    (1..=count).map(|number| format!("p{number}")).collect()
}

fn save(mut document: Document, folder: &Path, name: &str) -> PathBuf {
    let path = folder.join(name);
    document.save(&path).unwrap();
    path
}

fn protected(folder: &Path, name: &str, user_password: &str) -> PathBuf {
    let mut document = pdf(&["secret".to_owned()]);
    // The encryption key is derived from the file identifier.
    let id = Object::string_literal(b"socle-test-file-id".to_vec());
    document.trailer.set("ID", vec![id.clone(), id]);
    let version = EncryptionVersion::V2 {
        document: &document,
        owner_password: "owner",
        user_password,
        key_length: 128,
        permissions: Permissions::all(),
    };
    let state = EncryptionState::try_from(version).unwrap();
    document.encrypt(&state).unwrap();
    save(document, folder, name)
}

fn page_texts(document: &Document) -> Vec<String> {
    document
        .get_pages()
        .into_keys()
        .map(|number| document.extract_text(&[number]).unwrap().trim().to_owned())
        .collect()
}

fn files_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

async fn split(paths: Vec<PathBuf>, options: serde_json::Value) -> Job {
    let registry = Registry::new(vec![Box::new(PdfSplit)]).unwrap();
    let queue = Queue::new(Arc::new(registry), Recorder::default().sink());
    let job_id = queue
        .submit("pdf_split", JobOrigin::User, paths, options, None)
        .await
        .unwrap();
    wait_for_end(&queue, &job_id).await
}

#[tokio::test]
async fn every_page_of_a_twenty_page_pdf_becomes_its_own_pdf_in_a_folder_named_after_the_file() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(pdf(&labels(20)), folder.path(), "report.pdf");

    let job = split(vec![path], json!({ "mode": "every-page" })).await;

    assert_eq!(job.state, JobState::Done);
    assert_eq!(job.items[0].state, ItemState::Done { notice: None });
    let pages_folder = folder.path().join("report");
    let expected: Vec<String> = (1..=20)
        .map(|number| format!("report-page-{number:02}.pdf"))
        .collect();
    assert_eq!(files_in(&pages_folder), expected);
    for number in 1..=20 {
        let document =
            Document::load(pages_folder.join(format!("report-page-{number:02}.pdf"))).unwrap();
        assert_eq!(page_texts(&document), [format!("p{number}")]);
    }
    assert_eq!(files_in(folder.path()), ["report", "report.pdf"]);
}

#[tokio::test]
async fn chosen_pages_one_to_three_seven_and_ten_to_twelve_become_one_pdf_of_seven_pages() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(pdf(&labels(12)), folder.path(), "doc.pdf");

    let job = split(
        vec![path],
        json!({ "mode": "pages", "pages": [1, 2, 3, 7, 10, 11, 12] }),
    )
    .await;

    assert_eq!(job.state, JobState::Done);
    let output = &job.items[0].outputs[0];
    assert_eq!(output.path, folder.path().join("doc-pages.pdf"));
    let document = Document::load(&output.path).unwrap();
    assert_eq!(
        page_texts(&document),
        ["p1", "p2", "p3", "p7", "p10", "p11", "p12"]
    );
    // The page size was inherited from the original's page tree, so it is copied onto each page.
    let page = document.get_dictionary(document.get_pages()[&1]).unwrap();
    assert_eq!(
        page.get(b"MediaBox").unwrap(),
        &Object::Array(vec![0.into(), 0.into(), 595.into(), 842.into()])
    );
    assert_eq!(files_in(folder.path()), ["doc-pages.pdf", "doc.pdf"]);
}

#[tokio::test]
async fn a_page_beyond_the_document_is_refused_before_anything_is_written() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(pdf(&labels(3)), folder.path(), "doc.pdf");

    let job = split(vec![path], json!({ "mode": "pages", "pages": [1, 25] })).await;

    assert_eq!(job.state, JobState::Failed);
    let ItemState::Failed { error } = &job.items[0].state else {
        panic!("item is {:?}", job.items[0].state);
    };
    assert_eq!(error.code, "options-invalid");
    assert_eq!(files_in(folder.path()), ["doc.pdf"]);
}

#[tokio::test]
async fn an_existing_folder_named_like_the_file_is_not_touched() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(pdf(&labels(2)), folder.path(), "doc.pdf");
    let existing = folder.path().join("doc");
    fs::create_dir(&existing).unwrap();
    fs::write(existing.join("keep.txt"), "keep me").unwrap();

    let job = split(vec![path], json!({ "mode": "every-page" })).await;

    assert_eq!(job.state, JobState::Done);
    let numbered = folder.path().join("doc (2)");
    assert_eq!(files_in(&numbered), ["doc-page-1.pdf", "doc-page-2.pdf"]);
    assert_eq!(files_in(&existing), ["keep.txt"]);
    assert_eq!(files_in(folder.path()), ["doc", "doc (2)", "doc.pdf"]);
}

/// A split that makes its folder, writes a first page, then keeps going until it is cancelled.
fn split_folder() -> Box<dyn Operation> {
    Box::new(Probe {
        id: "split_folder",
        resource: Resource::Cpu,
        accepts: &[FileKind::Pdf],
        output_size: None,
        run: Box::new(|_item, ctx| {
            Box::pin(async move {
                let folder = ctx.create_output_folder("report")?;
                let mut output = folder.create_file("page-01", "pdf")?;
                output.write_all(b"%PDF-1.7\n").unwrap();
                loop {
                    ctx.check_cancelled()?;
                    sleep(Duration::from_millis(10)).await;
                }
            })
        }),
    })
}

#[tokio::test(start_paused = true)]
async fn a_cancelled_split_leaves_no_folder() {
    let queue = queue(vec![split_folder()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let path = save(pdf(&labels(1)), folder.path(), "report.pdf");
    let job_id = queue
        .submit("split_folder", JobOrigin::User, vec![path], json!({}), None)
        .await
        .unwrap();
    // The folder exists while the split is running.
    while !folder.path().join("report").exists() {
        sleep(Duration::from_millis(5)).await;
    }

    queue.cancel(&job_id).unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Cancelled);
    assert_eq!(files_in(folder.path()), ["report.pdf"]);
}

#[test]
fn page_count_of_a_twenty_page_pdf_is_twenty() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(pdf(&labels(20)), folder.path(), "report.pdf");

    assert_eq!(socle_engine::pdf::page_count(&path).unwrap(), 20);
}

#[test]
fn page_count_of_an_encrypted_pdf_gives_pdf_encrypted() {
    let folder = tempfile::tempdir().unwrap();
    let path = protected(folder.path(), "locked.pdf", "open-me");

    assert_eq!(
        socle_engine::pdf::page_count(&path).unwrap_err().code,
        "pdf-encrypted"
    );
}

#[tokio::test]
async fn a_five_hundred_page_pdf_splits_into_one_pdf_per_page() {
    let path = common::large_pdf();
    let destination = tempfile::tempdir().unwrap();
    let registry = Registry::new(vec![Box::new(PdfSplit)]).unwrap();
    let queue = Queue::new(Arc::new(registry), Recorder::default().sink());
    let job_id = queue
        .submit(
            "pdf_split",
            JobOrigin::User,
            vec![path],
            json!({ "mode": "every-page" }),
            Some(destination.path().to_path_buf()),
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Done, "{:?}", job.items[0].state);
    let pages_folder = destination.path().join("500-pages");
    let pages = files_in(&pages_folder);
    assert_eq!(pages.len(), 500);
    assert_eq!(pages[0], "500-pages-page-001.pdf");
    assert_eq!(pages[499], "500-pages-page-500.pdf");
    // Each page file is itself a one-page PDF.
    let first = Document::load(pages_folder.join(&pages[0])).unwrap();
    assert_eq!(first.get_pages().len(), 1);
}
