use lopdf::{Document, Object, dictionary};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::operation::{
    Item, OPTIONS_INVALID, OpError, Operation, Resource, RunFuture, parse_options,
};
use crate::output::{OutputFile, output_error};
use crate::pdf::{self, FILE_DAMAGED, carry_inherited, load, page};
use crate::queue::JOB_FAILED;

const ACCEPTS: &[FileKind] = &[FileKind::Pdf];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(tag = "mode", rename_all = "kebab-case")]
pub enum SplitOptions {
    /// One PDF per page, in a new folder named after the file.
    EveryPage,
    /// One PDF holding the chosen pages, in the order given.
    Pages {
        /// One-based page numbers, in the order they appear in the result.
        pages: Vec<u32>,
    },
}

pub struct PdfSplit;

impl Operation for PdfSplit {
    fn id(&self) -> &'static str {
        "pdf_split"
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(SplitOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        validated(options).map(drop)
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
        Box::pin(async move {
            let options = validated(&options)?;
            let ctx = ctx.clone();
            tokio::task::spawn_blocking(move || split(&item, &options, &ctx))
                .await
                .map_err(stopped)?
        })
    }
}

/// Reads the options and refuses an unknown field. serde ignores `deny_unknown_fields` on an
/// internally-tagged enum, so the keys are checked here: the screen and the MCP tool must send
/// only `mode` (`every-page`) or `mode` and `pages`.
fn validated(options: &serde_json::Value) -> Result<SplitOptions, OpError> {
    let parsed: SplitOptions = parse_options(options)?;
    if let Some(object) = options.as_object() {
        let allowed: &[&str] = match &parsed {
            SplitOptions::EveryPage => &["mode"],
            SplitOptions::Pages { .. } => &["mode", "pages"],
        };
        if object.keys().any(|key| !allowed.contains(&key.as_str())) {
            return Err(OpError::new(OPTIONS_INVALID));
        }
    }
    Ok(parsed)
}

fn split(
    item: &Item,
    options: &SplitOptions,
    ctx: &JobContext,
) -> Result<Vec<OutputFile>, OpError> {
    match options {
        SplitOptions::EveryPage => every_page(item, ctx),
        SplitOptions::Pages { pages } => chosen_pages(item, ctx, pages),
    }
}

fn every_page(item: &Item, ctx: &JobContext) -> Result<Vec<OutputFile>, OpError> {
    let source = load(item)?;
    let count = page_count(&source)?;
    let width = digits(count);
    let mut folder = ctx.create_output_folder(&pdf::title(&item.path))?;
    let mut outputs = Vec::with_capacity(count as usize);
    for number in 1..=count {
        ctx.check_cancelled()?;
        let action = format!("page-{number:0width$}", width = width);
        let mut output = folder.create_file(&action, "pdf")?;
        extract(&source, &[number])?
            .save_to(&mut output)
            .map_err(|error| output_error(&error))?;
        outputs.push(output);
        ctx.report(Progress::Percent(percent(number, count)));
    }
    folder.disarm();
    Ok(outputs)
}

fn chosen_pages(item: &Item, ctx: &JobContext, pages: &[u32]) -> Result<Vec<OutputFile>, OpError> {
    let source = load(item)?;
    let count = page_count(&source)?;
    if pages.is_empty() || pages.iter().any(|number| !(1..=count).contains(number)) {
        return Err(OpError::new(OPTIONS_INVALID));
    }
    let mut output = ctx.create_output("pages", "pdf")?;
    extract(&source, pages)?
        .save_to(&mut output)
        .map_err(|error| output_error(&error))?;
    ctx.report(Progress::Percent(100));
    Ok(vec![output])
}

/// The page count of a document; a PDF with no pages cannot be split and is refused as damaged.
fn page_count(source: &Document) -> Result<u32, OpError> {
    let count = source.get_pages().len() as u32;
    if count == 0 {
        tracing::debug!("PDF without pages");
        return Err(OpError::new(FILE_DAMAGED));
    }
    Ok(count)
}

/// A new document holding `numbers`, the one-based pages to keep, in that order, under one flat
/// page tree. The source is cloned, so the original's objects stay untouched. Inherited page
/// attributes are copied onto the kept pages first, since their old page tree is dropped.
fn extract(source: &Document, numbers: &[u32]) -> Result<Document, OpError> {
    let mut source = source.clone();
    let mut document = Document::with_version(source.version.clone());
    let pages_id = document.new_object_id();

    let pages = source.get_pages();
    for number in numbers {
        let id = *pages
            .get(number)
            .ok_or_else(|| OpError::new(OPTIONS_INVALID))?;
        carry_inherited(&mut source, id)?;
    }

    source.renumber_objects_with(document.max_id + 1);

    let pages = source.get_pages();
    let mut kids = Vec::with_capacity(numbers.len());
    for number in numbers {
        let id = *pages
            .get(number)
            .ok_or_else(|| OpError::new(FILE_DAMAGED))?;
        page(&mut source, id)?.set("Parent", pages_id);
        kids.push(Object::Reference(id));
    }

    document.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => kids,
            "Count" => numbers.len() as i64,
        }),
    );
    document.objects.extend(source.objects);
    document.max_id = source.max_id;
    let catalog_id = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
    document.trailer.set("Root", catalog_id);
    document.prune_objects();
    Ok(document)
}

/// How many digits `count` has: 5 pages give one digit, 20 give two.
fn digits(count: u32) -> usize {
    count.to_string().len()
}

fn percent(done: u32, total: u32) -> u8 {
    u8::try_from(done * 100 / total.max(1)).unwrap_or(100)
}

fn stopped(error: tokio::task::JoinError) -> OpError {
    tracing::error!(error = %error, "split stopped");
    OpError::new(JOB_FAILED)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(SplitOptions).to_value();

        let every_page: SplitOptions =
            serde_json::from_value(json!({ "mode": "every-page" })).unwrap();
        assert_eq!(every_page, SplitOptions::EveryPage);

        let pages: SplitOptions =
            serde_json::from_value(json!({ "mode": "pages", "pages": [1, 3, 7] })).unwrap();
        assert_eq!(
            pages,
            SplitOptions::Pages {
                pages: vec![1, 3, 7]
            }
        );

        // An unknown field, a wrong type or an unknown mode are refused before the job is queued.
        assert_eq!(
            validated(&json!({ "mode": "every-page", "extra": 1 })).err(),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            validated(&json!({ "mode": "pages", "pages": [1], "extra": 2 })).err(),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert!(validated(&json!({ "mode": "pages", "pages": "1-3" })).is_err());
        assert!(validated(&json!({ "mode": "odd" })).is_err());

        assert!(schema["oneOf"].is_array());
    }
}
