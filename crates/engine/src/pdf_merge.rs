use std::collections::{HashMap, HashSet};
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
    let mut merged = Merged::new();
    for (index, item) in items.iter().enumerate() {
        ctx.check_cancelled()?;
        let title = title(&item.path);
        let first_page = load(item)
            .and_then(|source| merged.append(source, &title))
            .map_err(|error| named(error, &item.path))?;
        if bookmarks {
            merged
                .document
                .add_bookmark(Bookmark::new(title, [0.0; 3], 0, first_page), None);
        }
        ctx.report(Progress::Percent(read_percent(index + 1, items.len())));
    }
    ctx.check_cancelled()?;
    merged
        .finish()
        .save_to(&mut output)
        .map_err(|error| output_error(&error))?;
    Ok(output)
}

fn load(item: &Item) -> Result<Document, OpError> {
    let document = Document::load_from(item.open()?).map_err(load_error)?;
    // lopdf decrypts a file protected by an owner password only with the empty user password; a
    // file that needs a password to open stays encrypted.
    if document.is_encrypted() {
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

/// The merged file being built: a new, unencrypted document with one page tree and one form.
struct Merged {
    document: Document,
    pages_id: ObjectId,
    kids: Vec<Object>,
    form: Form,
}

impl Merged {
    fn new() -> Self {
        let mut document = Document::with_version("1.4");
        let pages_id = document.new_object_id();
        Self {
            document,
            pages_id,
            kids: Vec::new(),
            form: Form::default(),
        }
    }

    /// Moves every object of `source` into the merged file under new numbers, puts its pages
    /// after those already there, and returns its first page. The source's catalog, page tree
    /// and bookmarks are left unreferenced, and dropped when the merged file is finished.
    fn append(&mut self, mut source: Document, title: &str) -> Result<ObjectId, OpError> {
        let pages: Vec<ObjectId> = source.page_iter().collect();
        for page_id in pages {
            carry_inherited(&mut source, page_id)?;
        }
        source.renumber_objects_with(self.document.max_id + 1);
        let pages: Vec<ObjectId> = source.page_iter().collect();
        let Some(&first_page) = pages.first() else {
            tracing::debug!("PDF without pages");
            return Err(OpError::new(FILE_DAMAGED));
        };
        for page_id in pages {
            page(&mut source, page_id)?.set("Parent", self.pages_id);
            self.kids.push(Object::Reference(page_id));
        }
        relink(&mut source);
        self.form.add(&mut source, title);
        if source.version > self.document.version {
            self.document.version = source.version;
        }
        self.document.max_id = source.max_id;
        self.document.objects.extend(source.objects);
        Ok(first_page)
    }

    /// Gives the merged file its page tree, its bookmarks, its form and its catalog, then drops
    /// every object nothing refers to any more.
    fn finish(mut self) -> Document {
        let count = self.kids.len() as i64;
        self.document.objects.insert(
            self.pages_id,
            Object::Dictionary(
                dictionary! { "Type" => "Pages", "Kids" => self.kids, "Count" => count },
            ),
        );
        let mut catalog = dictionary! { "Type" => "Catalog", "Pages" => self.pages_id };
        if let Some(outline_id) = self.document.build_outline() {
            catalog.set("Outlines", outline_id);
            catalog.set("PageMode", "UseOutlines");
        }
        if let Some(acro_form) = self.form.into_dictionary() {
            catalog.set("AcroForm", self.document.add_object(acro_form));
        }
        let catalog_id = self.document.add_object(catalog);
        self.document.trailer.set("Root", catalog_id);
        self.document.prune_objects();
        self.document
    }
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

/// Points every internal link that uses a named destination at the explicit destination the name
/// stands for, since the original's names are dropped with its catalog. A name the original does
/// not define is left as it is.
fn relink(source: &mut Document) {
    let destinations = named_destinations(source);
    if destinations.is_empty() {
        return;
    }
    for object in source.objects.values_mut() {
        relink_object(object, &destinations);
    }
}

/// The names of the old `/Dests` dictionary and of the `/Names` tree, each with its explicit
/// destination: a page and how to show it.
fn named_destinations(source: &Document) -> HashMap<Vec<u8>, Object> {
    let mut destinations = HashMap::new();
    let Ok(catalog) = source.catalog() else {
        return destinations;
    };
    if let Ok(dests) = source.get_dict_in_dict(catalog, b"Dests") {
        for (name, value) in dests {
            if let Some(destination) = explicit_destination(source, value) {
                destinations.insert(name.clone(), destination);
            }
        }
    }
    if let Ok(tree) = source
        .get_dict_in_dict(catalog, b"Names")
        .and_then(|names| source.get_dict_in_dict(names, b"Dests"))
    {
        collect_name_tree(source, tree, &mut destinations, 0);
    }
    destinations
}

fn collect_name_tree(
    source: &Document,
    node: &Dictionary,
    destinations: &mut HashMap<Vec<u8>, Object>,
    depth: usize,
) {
    if depth == MAX_TREE_DEPTH {
        return;
    }
    if let Ok(names) = node.get_deref(b"Names", source).and_then(Object::as_array) {
        for [name, value] in names.as_chunks::<2>().0 {
            if let Object::String(name, _) = name
                && let Some(destination) = explicit_destination(source, value)
            {
                destinations.insert(name.clone(), destination);
            }
        }
    }
    if let Ok(kids) = node.get_deref(b"Kids", source).and_then(Object::as_array) {
        for kid in kids {
            if let Ok((_, Object::Dictionary(kid))) = source.dereference(kid) {
                collect_name_tree(source, kid, destinations, depth + 1);
            }
        }
    }
}

/// A named destination is an array, or a dictionary holding the array in `/D`.
fn explicit_destination(source: &Document, value: &Object) -> Option<Object> {
    match source.dereference(value).ok()?.1 {
        array @ Object::Array(_) => Some(array.clone()),
        Object::Dictionary(dictionary) => match dictionary.get_deref(b"D", source).ok()? {
            array @ Object::Array(_) => Some(array.clone()),
            _ => None,
        },
        _ => None,
    }
}

/// Annotations and actions may sit directly inside another object, so every array and
/// dictionary is searched.
fn relink_object(object: &mut Object, destinations: &HashMap<Vec<u8>, Object>) {
    match object {
        Object::Array(items) => {
            for item in items {
                relink_object(item, destinations);
            }
        }
        Object::Dictionary(dictionary) => relink_dictionary(dictionary, destinations),
        _ => {}
    }
}

fn relink_dictionary(dictionary: &mut Dictionary, destinations: &HashMap<Vec<u8>, Object>) {
    let key: Option<&[u8]> = if has_name(dictionary, b"Subtype", b"Link") {
        Some(b"Dest")
    } else if has_name(dictionary, b"S", b"GoTo") {
        Some(b"D")
    } else {
        None
    };
    if let Some(key) = key
        && let Some(destination) = dictionary
            .get(key)
            .ok()
            .and_then(destination_name)
            .and_then(|name| destinations.get(name))
            .cloned()
    {
        dictionary.set(key, destination);
    }
    for (_, value) in dictionary.iter_mut() {
        relink_object(value, destinations);
    }
}

fn has_name(dictionary: &Dictionary, key: &[u8], name: &[u8]) -> bool {
    dictionary
        .get(key)
        .and_then(Object::as_name)
        .is_ok_and(|value| value == name)
}

/// A link names its destination with a name (old `/Dests` dictionary) or a string (`/Names`
/// tree).
fn destination_name(object: &Object) -> Option<&[u8]> {
    match object {
        Object::Name(name) | Object::String(name, _) => Some(name),
        _ => None,
    }
}

/// The interactive form of the merged file, gathered from the originals' forms.
#[derive(Default)]
struct Form {
    fields: Vec<Object>,
    names: HashSet<Vec<u8>>,
    calculation_order: Vec<Object>,
    need_appearances: bool,
    resources: Dictionary,
    default_appearance: Option<Object>,
}

impl Form {
    /// Takes the form of `source`, whose objects already carry their merged numbers. Its
    /// top-level fields whose names are taken by an earlier file are put under a new field
    /// named after the file, so `total` becomes `invoice-2.total` and filling one copy of a form
    /// does not fill the other.
    fn add(&mut self, source: &mut Document, title: &str) {
        let Some(acro_form) = source
            .catalog()
            .and_then(|catalog| source.get_dict_in_dict(catalog, b"AcroForm"))
            .ok()
            .cloned()
        else {
            return;
        };
        self.need_appearances |= acro_form
            .get_deref(b"NeedAppearances", source)
            .and_then(Object::as_bool)
            .unwrap_or(false);
        if self.default_appearance.is_none() {
            self.default_appearance = acro_form.get(b"DA").ok().cloned();
        }
        if let Ok(resources) = source.get_dict_in_dict(&acro_form, b"DR") {
            merge_resources(&mut self.resources, source, resources);
        }
        if let Ok(order) = acro_form
            .get_deref(b"CO", source)
            .and_then(Object::as_array)
        {
            self.calculation_order.extend(order.iter().cloned());
        }
        let fields = acro_form
            .get_deref(b"Fields", source)
            .and_then(Object::as_array)
            .cloned()
            .unwrap_or_default();
        let mut renamed = Vec::new();
        for field in fields {
            match field_name(source, &field) {
                Some(name) if self.names.contains(&name) => renamed.push(field),
                Some(name) => {
                    self.names.insert(name);
                    self.fields.push(field);
                }
                None => self.fields.push(field),
            }
        }
        if !renamed.is_empty() {
            self.add_under_file_name(source, title, renamed);
        }
    }

    fn add_under_file_name(&mut self, source: &mut Document, title: &str, fields: Vec<Object>) {
        // A partial field name may not contain a period: it separates the parts of a full name.
        let name = title.replace('.', "_");
        let parent_id = source.new_object_id();
        for field in &fields {
            if let Ok(id) = field.as_reference()
                && let Ok(field) = source.get_dictionary_mut(id)
            {
                field.set("Parent", parent_id);
            }
        }
        source.objects.insert(
            parent_id,
            Object::Dictionary(dictionary! {
                "T" => Object::string_literal(name.clone()),
                "Kids" => fields,
            }),
        );
        self.names.insert(name.into_bytes());
        self.fields.push(Object::Reference(parent_id));
    }

    fn into_dictionary(self) -> Option<Dictionary> {
        if self.fields.is_empty() {
            return None;
        }
        let mut acro_form = dictionary! { "Fields" => self.fields };
        if self.need_appearances {
            acro_form.set("NeedAppearances", true);
        }
        if !self.resources.is_empty() {
            acro_form.set("DR", self.resources);
        }
        if let Some(default_appearance) = self.default_appearance {
            acro_form.set("DA", default_appearance);
        }
        if !self.calculation_order.is_empty() {
            acro_form.set("CO", self.calculation_order);
        }
        Some(acro_form)
    }
}

fn field_name(source: &Document, field: &Object) -> Option<Vec<u8>> {
    let (_, field) = source.dereference(field).ok()?;
    match field.as_dict().ok()?.get_deref(b"T", source).ok()? {
        Object::String(name, _) => Some(name.clone()),
        _ => None,
    }
}

/// Adds each font, colour space or other resource of a form under its name; when two forms use
/// the same name, the first one is kept.
fn merge_resources(merged: &mut Dictionary, source: &Document, resources: &Dictionary) {
    for (category, entries) in resources {
        let Ok((_, Object::Dictionary(entries))) = source.dereference(entries) else {
            continue;
        };
        if !merged.has(category) {
            merged.set(category.clone(), Dictionary::new());
        }
        let Ok(Object::Dictionary(kept)) = merged.get_mut(category) else {
            continue;
        };
        for (name, resource) in entries {
            if !kept.has(name) {
                kept.set(name.clone(), resource.clone());
            }
        }
    }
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
