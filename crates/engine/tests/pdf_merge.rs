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
    Document, EncryptionState, EncryptionVersion, Object, ObjectId, Permissions, Stream, dictionary,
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
    assert!(
        job.items
            .iter()
            .all(|item| item.state == ItemState::Done { notice: None })
    );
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

#[tokio::test]
async fn a_pdf_protected_by_an_owner_password_only_is_merged() {
    let folder = tempfile::tempdir().unwrap();
    let paths = vec![
        save(pdf(&["a1"]), folder.path(), "annex.pdf"),
        protected(folder.path(), "statement.pdf", ""),
    ];

    let job = merge(paths, json!({})).await;

    let document = merged(&job);
    assert_eq!(page_texts(&document), ["a1", "secret"]);
    assert!(!document.trailer.has(b"Encrypt"));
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

fn link(page_id: ObjectId, destination: (&str, Object)) -> Object {
    let mut link = dictionary! {
        "Type" => "Annot",
        "Subtype" => "Link",
        "Rect" => vec![0.into(), 0.into(), 100.into(), 20.into()],
        "P" => page_id,
    };
    link.set(destination.0, destination.1);
    Object::Dictionary(link)
}

fn fit(page_id: ObjectId) -> Object {
    Object::Array(vec![page_id.into(), "Fit".into()])
}

fn destination_page(destination: &Object) -> ObjectId {
    destination.as_array().unwrap()[0].as_reference().unwrap()
}

#[tokio::test]
async fn internal_links_by_name_still_lead_to_their_page_after_the_merge() {
    let folder = tempfile::tempdir().unwrap();
    let mut guide = pdf(&["g1", "g2", "g3"]);
    let pages = guide.get_pages();
    let (first, second, third) = (pages[&1], pages[&2], pages[&3]);
    let names_leaf = guide.add_object(dictionary! {
        "Names" => vec![
            Object::string_literal("chapter-3"),
            Object::Dictionary(dictionary! { "D" => fit(third) }),
        ],
    });
    let catalog = guide.catalog_mut().unwrap();
    catalog.set("Dests", dictionary! { "intro" => fit(second) });
    catalog.set(
        "Names",
        dictionary! { "Dests" => dictionary! { "Kids" => vec![names_leaf.into()] } },
    );
    let annotations = vec![
        link(first, ("Dest", Object::string_literal("chapter-3"))),
        link(
            first,
            (
                "A",
                Object::Dictionary(dictionary! { "S" => "GoTo", "D" => "intro" }),
            ),
        ),
        link(first, ("Dest", Object::string_literal("missing"))),
        link(first, ("Dest", fit(second))),
    ];
    let annotations_id = guide.add_object(annotations);
    guide
        .get_dictionary_mut(first)
        .unwrap()
        .set("Annots", annotations_id);
    let paths = vec![
        save(pdf(&["a1"]), folder.path(), "annex.pdf"),
        save(guide, folder.path(), "guide.pdf"),
    ];

    let job = merge(paths, json!({})).await;

    let document = merged(&job);
    let pages = document.get_pages();
    let page = document.get_dictionary(pages[&2]).unwrap();
    let annotations = page
        .get_deref(b"Annots", &document)
        .unwrap()
        .as_array()
        .unwrap();
    let links: Vec<&lopdf::Dictionary> = annotations
        .iter()
        .map(|annotation| annotation.as_dict().unwrap())
        .collect();
    assert_eq!(destination_page(links[0].get(b"Dest").unwrap()), pages[&4]);
    let action = links[1].get(b"A").unwrap().as_dict().unwrap();
    assert_eq!(destination_page(action.get(b"D").unwrap()), pages[&3]);
    assert_eq!(
        links[2].get(b"Dest").unwrap(),
        &Object::string_literal("missing")
    );
    assert_eq!(destination_page(links[3].get(b"Dest").unwrap()), pages[&3]);
}

/// A one-page form with a text field named `total`, filled in by the viewer.
fn invoice_form() -> Document {
    let mut document = pdf(&["invoice"]);
    let page_id = document.get_pages()[&1];
    let font_id = document.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });
    let field_id = document.add_object(dictionary! {
        "Type" => "Annot",
        "Subtype" => "Widget",
        "FT" => "Tx",
        "T" => Object::string_literal("total"),
        "Rect" => vec![100.into(), 500.into(), 300.into(), 520.into()],
        "P" => page_id,
    });
    document
        .get_dictionary_mut(page_id)
        .unwrap()
        .set("Annots", vec![field_id.into()]);
    document.catalog_mut().unwrap().set(
        "AcroForm",
        dictionary! {
            "Fields" => vec![field_id.into()],
            "NeedAppearances" => true,
            "DR" => dictionary! { "Font" => dictionary! { "Helv" => font_id } },
            "DA" => Object::string_literal("/Helv 0 Tf 0 g"),
        },
    );
    document
}

/// Every field that holds a value, by its full name: the names of its parents and its own,
/// joined by periods.
fn field_names(document: &Document, fields: &[Object], prefix: &str) -> Vec<String> {
    fields
        .iter()
        .flat_map(|field| {
            let field = document
                .get_dictionary(field.as_reference().unwrap())
                .unwrap();
            let own =
                String::from_utf8(field.get(b"T").unwrap().as_str().unwrap().to_vec()).unwrap();
            let name = if prefix.is_empty() {
                own
            } else {
                format!("{prefix}.{own}")
            };
            match field.get(b"Kids") {
                Ok(kids) => field_names(document, kids.as_array().unwrap(), &name),
                Err(_) => vec![name],
            }
        })
        .collect()
}

#[tokio::test]
async fn form_fields_stay_fillable_and_two_copies_of_one_form_get_distinct_names() {
    let folder = tempfile::tempdir().unwrap();
    let paths = vec![
        save(invoice_form(), folder.path(), "invoice.pdf"),
        save(invoice_form(), folder.path(), "invoice-2.pdf"),
    ];

    let job = merge(paths, json!({})).await;

    let document = merged(&job);
    let catalog = document.catalog().unwrap();
    let acro_form = document.get_dict_in_dict(catalog, b"AcroForm").unwrap();
    let fields = acro_form.get(b"Fields").unwrap().as_array().unwrap();
    assert_eq!(
        field_names(&document, fields, ""),
        ["total", "invoice-2.total"]
    );
    assert_eq!(
        acro_form.get(b"NeedAppearances").unwrap(),
        &Object::Boolean(true)
    );
    let fonts = document
        .get_dict_in_dict(acro_form.get(b"DR").unwrap().as_dict().unwrap(), b"Font")
        .unwrap();
    assert!(fonts.has(b"Helv"));
    for page_id in document.get_pages().into_values() {
        let page = document.get_dictionary(page_id).unwrap();
        let widget_id = page.get(b"Annots").unwrap().as_array().unwrap()[0]
            .as_reference()
            .unwrap();
        let widget = document.get_dictionary(widget_id).unwrap();
        assert_eq!(widget.get(b"FT").unwrap().as_name().unwrap(), b"Tx");
        assert_eq!(widget.get(b"P").unwrap().as_reference().unwrap(), page_id);
    }
}
