use std::path::Path;

use lopdf::{Bookmark, Dictionary, Document, Object, ObjectId, dictionary};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::files::{FILE_UNREADABLE, FileKind};
use crate::job::{JobContext, Progress};
use crate::operation::{Item, OpError, Operation, Resource, RunFuture, parse_options};
use crate::output::{OutputFile, output_error};
use crate::queue::JOB_FAILED;

pub const PDF_ENCRYPTED: &str = "pdf-encrypted";
pub const FILE_DAMAGED: &str = "file-damaged";

const ACCEPTS: &[FileKind] = &[FileKind::Pdf];

/// What a page may take from the page tree above it. The originals' trees are replaced by one
/// new tree, so each page first gets its own copy.
const INHERITED: [&[u8]; 4] = [b"MediaBox", b"CropBox", b"Resources", b"Rotate"];

/// A page tree deeper than this is not followed further: a damaged file may loop.
const MAX_TREE_DEPTH: usize = 64;

/// Reading the files is most of the work; writing the result is the rest.
const READ_SHARE: usize = 90;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
pub struct MergeOptions {
    /// Each original becomes a bookmark named after its file, pointing at its first page.
    #[ts(optional = nullable)]
    pub bookmarks: bool,
}

impl Default for MergeOptions {
    fn default() -> Self {
        Self { bookmarks: true }
    }
}

pub struct PdfMerge;

impl Operation for PdfMerge {
    fn id(&self) -> &'static str {
        "pdf_merge"
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(MergeOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        parse_options::<MergeOptions>(options).map(drop)
    }

    fn resource(&self) -> Resource {
        Resource::Cpu
    }

    fn run<'a>(
        &'a self,
        item: Item,
        options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        self.run_combined(vec![item], options, ctx)
    }

    fn combines_inputs(&self) -> bool {
        true
    }

    fn run_combined<'a>(
        &'a self,
        items: Vec<Item>,
        options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        Box::pin(async move {
            let options: MergeOptions = parse_options(&options)?;
            let output = ctx.create_output("merged", "pdf")?;
            let ctx = ctx.clone();
            let output =
                tokio::task::spawn_blocking(move || merge(&items, options.bookmarks, &ctx, output))
                    .await
                    .map_err(stopped)??;
            Ok(vec![output])
        })
    }
}

fn merge(
    items: &[Item],
    bookmarks: bool,
    ctx: &JobContext,
    mut output: OutputFile,
) -> Result<OutputFile, OpError> {
    let mut merged = Document::with_version("1.4");
    let pages_id = merged.new_object_id();
    let mut kids = Vec::new();
    for (index, item) in items.iter().enumerate() {
        ctx.check_cancelled()?;
        let first_page = load(item)
            .and_then(|source| append(&mut merged, source, pages_id, &mut kids))
            .map_err(|error| named(error, &item.path))?;
        if bookmarks {
            merged.add_bookmark(
                Bookmark::new(title(&item.path), [0.0; 3], 0, first_page),
                None,
            );
        }
        ctx.report(Progress::Percent(read_percent(index + 1, items.len())));
    }
    ctx.check_cancelled()?;
    finish(&mut merged, pages_id, kids);
    merged
        .save_to(&mut output)
        .map_err(|error| output_error(&error))?;
    Ok(output)
}

fn load(item: &Item) -> Result<Document, OpError> {
    let document = Document::load_from(item.open()?).map_err(load_error)?;
    // lopdf opens a file protected by an owner password only, but the author's restrictions
    // would not carry over to the merged file: every protected file is refused alike.
    if document.is_encrypted() || document.was_encrypted() {
        return Err(OpError::new(PDF_ENCRYPTED));
    }
    Ok(document)
}

/// Logs only the code: lopdf's messages may quote the file's content.
fn load_error(error: lopdf::Error) -> OpError {
    let code = match error {
        lopdf::Error::Decryption(_) | lopdf::Error::InvalidPassword => PDF_ENCRYPTED,
        lopdf::Error::IO(_) => FILE_UNREADABLE,
        _ => FILE_DAMAGED,
    };
    tracing::debug!(code, "PDF not read");
    OpError::new(code)
}

/// Moves every object of `source` into `merged` under new numbers, puts its pages after those
/// already in `kids`, and returns its first page. The source's catalog, page tree and bookmarks
/// are left unreferenced, and dropped when the merged file is finished.
fn append(
    merged: &mut Document,
    mut source: Document,
    pages_id: ObjectId,
    kids: &mut Vec<Object>,
) -> Result<ObjectId, OpError> {
    let pages: Vec<ObjectId> = source.page_iter().collect();
    for page_id in pages {
        carry_inherited(&mut source, page_id)?;
    }
    source.renumber_objects_with(merged.max_id + 1);
    let pages: Vec<ObjectId> = source.page_iter().collect();
    let Some(&first_page) = pages.first() else {
        tracing::debug!("PDF without pages");
        return Err(OpError::new(FILE_DAMAGED));
    };
    for page_id in pages {
        page(&mut source, page_id)?.set("Parent", pages_id);
        kids.push(Object::Reference(page_id));
    }
    if source.version > merged.version {
        merged.version = source.version;
    }
    merged.max_id = source.max_id;
    merged.objects.extend(source.objects);
    Ok(first_page)
}

fn carry_inherited(source: &mut Document, page_id: ObjectId) -> Result<(), OpError> {
    let carried: Vec<(&[u8], Object)> = INHERITED
        .into_iter()
        .filter_map(|key| inherited(source, page_id, key).map(|value| (key, value)))
        .collect();
    let page = page(source, page_id)?;
    for (key, value) in carried {
        page.set(key, value);
    }
    Ok(())
}

/// The page's own value, or the nearest one up its page tree.
fn inherited(source: &Document, page_id: ObjectId, key: &[u8]) -> Option<Object> {
    let mut node = source.get_dictionary(page_id).ok()?;
    for _ in 0..MAX_TREE_DEPTH {
        if let Ok(value) = node.get(key) {
            return Some(value.clone());
        }
        let parent = node.get(b"Parent").and_then(Object::as_reference).ok()?;
        node = source.get_dictionary(parent).ok()?;
    }
    None
}

fn page(source: &mut Document, page_id: ObjectId) -> Result<&mut Dictionary, OpError> {
    source.get_dictionary_mut(page_id).map_err(|_| {
        tracing::debug!("page is not a dictionary");
        OpError::new(FILE_DAMAGED)
    })
}

/// Gives the merged file its page tree, its bookmarks and its catalog, then drops every object
/// nothing refers to any more.
fn finish(merged: &mut Document, pages_id: ObjectId, kids: Vec<Object>) {
    let count = kids.len() as i64;
    merged.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! { "Type" => "Pages", "Kids" => kids, "Count" => count }),
    );
    let mut catalog = dictionary! { "Type" => "Catalog", "Pages" => pages_id };
    if let Some(outline_id) = merged.build_outline() {
        catalog.set("Outlines", outline_id);
        catalog.set("PageMode", "UseOutlines");
    }
    let catalog_id = merged.add_object(catalog);
    merged.trailer.set("Root", catalog_id);
    merged.prune_objects();
}

fn title(path: &Path) -> String {
    path.file_stem()
        .map(|stem| stem.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// Every item of a merge shares its error, so the error names the file that caused it.
fn named(mut error: OpError, path: &Path) -> OpError {
    if let Some(name) = path.file_name() {
        error
            .args
            .insert("name", name.to_string_lossy().into_owned());
    }
    error
}

fn read_percent(read: usize, total: usize) -> u8 {
    u8::try_from(read * READ_SHARE / total.max(1)).unwrap_or(100)
}

fn stopped(error: tokio::task::JoinError) -> OpError {
    tracing::error!(error = %error, "merge stopped");
    OpError::new(JOB_FAILED)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(MergeOptions).to_value();

        assert_eq!(schema["properties"]["bookmarks"]["default"], json!(true));
        assert!(schema.get("required").is_none());
        assert_eq!(
            parse_options::<MergeOptions>(&json!({})),
            Ok(MergeOptions { bookmarks: true })
        );
        assert!(parse_options::<MergeOptions>(&json!({ "pages": "1-3" })).is_err());
    }
}
