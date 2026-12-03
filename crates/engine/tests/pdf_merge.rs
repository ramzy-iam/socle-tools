// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

// Only the queue helpers are used here; the probes serve the other test files.
#[allow(dead_code)]
mod common;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use common::{Recorder, wait_for_end};
use lopdf::content::{Content, Operation};
use lopdf::{
    Document, EncryptionState, EncryptionVersion, Object, Permissions, Stream, dictionary,
};
use serde_json::json;
use socle_engine::job::{ItemState, Job, JobOrigin, JobState};
use socle_engine::pdf_merge::PdfMerge;
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;

/// A PDF with one page per label, each page showing its label. The page size is set on the page
/// tree, not on the pages, as many PDF writers do.
fn pdf(labels: &[&str]) -> Document {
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
                    Operation::new("BT", vec![]),
                    Operation::new("Tf", vec!["F1".into(), 24.into()]),
                    Operation::new("Td", vec![100.into(), 600.into()]),
                    Operation::new("Tj", vec![Object::string_literal(*label)]),
                    Operation::new("ET", vec![]),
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

fn save(mut document: Document, folder: &Path, name: &str) -> PathBuf {
    let path = folder.join(name);
    document.save(&path).unwrap();
    path
}

fn protected(folder: &Path, name: &str, user_password: &str) -> PathBuf {
    let mut document = pdf(&["secret"]);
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

async fn merge(paths: Vec<PathBuf>, options: serde_json::Value) -> Job {
    let registry = Registry::new(vec![Box::new(PdfMerge)]).unwrap();
    let queue = Queue::new(Arc::new(registry), Recorder::default().sink());
    let job_id = queue
        .submit("pdf_merge", JobOrigin::User, paths, options, None)
        .await
        .unwrap();
    wait_for_end(&queue, &job_id).await
}

fn merged(job: &Job) -> Document {
    assert_eq!(job.state, JobState::Done, "{job:?}");
    Document::load(&job.items[0].outputs[0].path).unwrap()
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

#[tokio::test]
async fn three_pdfs_are_merged_into_one_with_every_page_in_the_chosen_order() {
    let folder = tempfile::tempdir().unwrap();
    let paths = vec![
        save(pdf(&["c1", "c2"]), folder.path(), "contract.pdf"),
        save(pdf(&["a1"]), folder.path(), "annex.pdf"),
        save(pdf(&["b1", "b2", "b3"]), folder.path(), "budget.pdf"),
    ];

    let job = merge(paths, json!({})).await;

    let document = merged(&job);
    assert_eq!(page_texts(&document), ["c1", "c2", "a1", "b1", "b2", "b3"]);
    let first_page = document.get_dictionary(document.get_pages()[&1]).unwrap();
    assert_eq!(
        first_page.get(b"MediaBox").unwrap(),
        &Object::Array(vec![0.into(), 0.into(), 595.into(), 842.into()])
    );
    assert_eq!(
        job.items[0].outputs[0].path,
        folder.path().join("contract-merged.pdf")
    );
    assert!(job.items[1..].iter().all(|item| item.outputs.is_empty()));
    assert!(job.items.iter().all(|item| item.state == ItemState::Done));
    assert_eq!(
        files_in(folder.path()),
        [
            "annex.pdf",
            "budget.pdf",
            "contract-merged.pdf",
            "contract.pdf"
        ]
    );
}

#[tokio::test]
async fn each_original_appears_as_a_bookmark_named_after_its_file() {
    let folder = tempfile::tempdir().unwrap();
    let mut with_its_own_bookmark = pdf(&["r1", "r2"]);
    let first_page = with_its_own_bookmark.get_pages()[&1];
    with_its_own_bookmark.add_bookmark(
        lopdf::Bookmark::new("Inside the report".to_owned(), [0.0; 3], 0, first_page),
        None,
    );
    let outline_id = with_its_own_bookmark.build_outline().unwrap();
    with_its_own_bookmark
        .catalog_mut()
        .unwrap()
        .set("Outlines", outline_id);
    let paths = vec![
        save(with_its_own_bookmark, folder.path(), "report.pdf"),
        save(pdf(&["e1"]), folder.path(), "étude 2026.pdf"),
        save(pdf(&["n1", "n2"]), folder.path(), "notes.pdf"),
    ];

    let with_bookmarks = merge(paths.clone(), json!({ "bookmarks": true })).await;
    let without_bookmarks = merge(paths, json!({ "bookmarks": false })).await;

    let toc = merged(&with_bookmarks).get_toc().unwrap();
    let bookmarks: Vec<(&str, usize, usize)> = toc
        .toc
        .iter()
        .map(|entry| (entry.title.as_str(), entry.level, entry.page))
        .collect();
    assert_eq!(
        bookmarks,
        [("report", 1, 1), ("étude 2026", 1, 3), ("notes", 1, 4)]
    );
    assert!(merged(&without_bookmarks).get_toc().is_err());
}

#[tokio::test]
async fn a_protected_pdf_stops_the_merge_and_says_to_unlock_it_first() {
    let folder = tempfile::tempdir().unwrap();
    let paths = vec![
        save(pdf(&["a1"]), folder.path(), "annex.pdf"),
        protected(folder.path(), "salary.pdf", "open-me"),
        save(pdf(&["b1"]), folder.path(), "budget.pdf"),
    ];

    let job = merge(paths, json!({})).await;

    assert_eq!(job.state, JobState::Failed);
    for item in &job.items {
        let ItemState::Failed { error } = &item.state else {
            panic!("item is {:?}", item.state);
        };
        assert_eq!(error.code, "pdf-encrypted");
        assert_eq!(error.args["name"], "salary.pdf");
    }
    assert_eq!(
        files_in(folder.path()),
        ["annex.pdf", "budget.pdf", "salary.pdf"]
    );
}

// It opens without a password, but its restrictions would not carry over to the merged file.
#[tokio::test]
async fn a_pdf_protected_by_an_owner_password_only_is_refused_too() {
    let folder = tempfile::tempdir().unwrap();
    let paths = vec![
        save(pdf(&["a1"]), folder.path(), "annex.pdf"),
        protected(folder.path(), "statement.pdf", ""),
    ];

    let job = merge(paths, json!({})).await;

    let ItemState::Failed { error } = &job.items[0].state else {
        panic!("item is {:?}", job.items[0].state);
    };
    assert_eq!(error.code, "pdf-encrypted");
    assert_eq!(error.args["name"], "statement.pdf");
}

#[tokio::test]
async fn a_damaged_pdf_stops_the_merge_and_is_named() {
    let folder = tempfile::tempdir().unwrap();
    let damaged = folder.path().join("scan.pdf");
    fs::write(&damaged, b"%PDF-1.7\nthe rest of this file is lost").unwrap();
    let paths = vec![save(pdf(&["a1"]), folder.path(), "annex.pdf"), damaged];

    let job = merge(paths, json!({})).await;

    let ItemState::Failed { error } = &job.items[0].state else {
        panic!("item is {:?}", job.items[0].state);
    };
    assert_eq!(error.code, "file-damaged");
    assert_eq!(error.args["name"], "scan.pdf");
    assert_eq!(files_in(folder.path()), ["annex.pdf", "scan.pdf"]);
}
