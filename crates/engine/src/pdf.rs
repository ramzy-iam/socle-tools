use std::fs::File;
use std::path::Path;

use lopdf::{Dictionary, Document, Object, ObjectId};

use crate::files::FILE_UNREADABLE;
use crate::operation::{Item, OpError, open_read_only};

pub const PDF_ENCRYPTED: &str = "pdf-encrypted";
pub const FILE_DAMAGED: &str = "file-damaged";

/// What a page may take from the page tree above it. The originals' trees are replaced by one
/// new tree, so each page first gets its own copy.
const INHERITED: [&[u8]; 4] = [b"MediaBox", b"CropBox", b"Resources", b"Rotate"];

/// A page or name tree deeper than this is not followed further: a damaged file may loop.
pub const MAX_TREE_DEPTH: usize = 64;

pub fn load(item: &Item) -> Result<Document, OpError> {
    load_file(item.open()?)
}

pub fn page_count(path: &Path) -> Result<u32, OpError> {
    pages_in(&load_file(open_read_only(path)?)?)
}

/// A file with no pages is refused as damaged.
pub fn pages_in(document: &Document) -> Result<u32, OpError> {
    let count = document.get_pages().len() as u32;
    if count == 0 {
        tracing::debug!("PDF without pages");
        return Err(OpError::new(FILE_DAMAGED));
    }
    Ok(count)
}

/// Loads a PDF from an opened file. lopdf decrypts a file protected by an owner password only
/// with the empty user password; a file that needs a password to open stays encrypted.
fn load_file(file: File) -> Result<Document, OpError> {
    let document = Document::load_from(file).map_err(load_error)?;
    if document.is_encrypted() {
        return Err(OpError::new(PDF_ENCRYPTED));
    }
    Ok(document)
}

/// Logs only the code: lopdf's messages may quote the file's content.
pub fn load_error(error: lopdf::Error) -> OpError {
    let code = match error {
        lopdf::Error::Decryption(_) | lopdf::Error::InvalidPassword => PDF_ENCRYPTED,
        lopdf::Error::IO(_) => FILE_UNREADABLE,
        _ => FILE_DAMAGED,
    };
    tracing::debug!(code, "PDF not read");
    OpError::new(code)
}

pub fn carry_inherited(source: &mut Document, page_id: ObjectId) -> Result<(), OpError> {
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

pub fn inherited(source: &Document, page_id: ObjectId, key: &[u8]) -> Option<Object> {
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

pub fn page(source: &mut Document, page_id: ObjectId) -> Result<&mut Dictionary, OpError> {
    source.get_dictionary_mut(page_id).map_err(|_| {
        tracing::debug!("page is not a dictionary");
        OpError::new(FILE_DAMAGED)
    })
}

/// How many digits `count` has, so that page numbers in file names sort in order: 5 pages give
/// one digit, 20 give two.
pub fn digits(count: u32) -> usize {
    count.to_string().len()
}

pub fn title(path: &Path) -> String {
    path.file_stem()
        .map(|stem| stem.to_string_lossy().into_owned())
        .unwrap_or_default()
}
