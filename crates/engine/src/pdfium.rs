use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

use pdfium_render::prelude::Pdfium;

use crate::lock;
use crate::operation::OpError;

/// The code the app already gives for a part of itself that is missing.
pub const TOOL_MISSING: &str = "tool-missing";

static LIBRARY_FOLDER: OnceLock<PathBuf> = OnceLock::new();

/// PDFium is not thread-safe and can be bound only once per process: one binding, used by one
/// document at a time. Bound on first use, so the app starts even when the library is missing.
static PDFIUM: Mutex<Option<Pdfium>> = Mutex::new(None);

/// Tells the engine the folder that holds the PDFium library (`pdfium.dll`, `libpdfium.so`,
/// `libpdfium.dylib`). The app calls it once at start; a later call is ignored, since the first
/// folder may already be bound.
pub fn set_library_folder(folder: PathBuf) {
    if LIBRARY_FOLDER.set(folder).is_err() {
        tracing::debug!("PDFium library folder already set");
    }
}

/// Runs `work` with PDFium, binding the library first if needed. The lock is held for the whole
/// of `work`, so the documents it opens are never touched by another thread.
pub(crate) fn with_pdfium<T>(
    work: impl FnOnce(&Pdfium) -> Result<T, OpError>,
) -> Result<T, OpError> {
    let mut binding = lock(&PDFIUM);
    let pdfium = match binding.take() {
        Some(pdfium) => pdfium,
        None => bind()?,
    };
    work(binding.insert(pdfium))
}

fn bind() -> Result<Pdfium, OpError> {
    let Some(folder) = LIBRARY_FOLDER.get() else {
        tracing::error!("PDFium library folder not set");
        return Err(OpError::new(TOOL_MISSING));
    };
    let path = Pdfium::pdfium_platform_library_name_at_path(folder);
    let bindings = Pdfium::bind_to_library(&path).map_err(|error| {
        tracing::error!(error = %error, path = %path.display(), "PDFium not loaded");
        OpError::new(TOOL_MISSING)
    })?;
    Ok(Pdfium::new(bindings))
}

#[cfg(test)]
mod tests {
    use super::*;

    // The only unit test that binds PDFium: the folder is set once per process.
    #[test]
    fn missing_pdfium_gives_the_tool_missing_code() {
        let empty = tempfile::tempdir().unwrap();
        set_library_folder(empty.path().to_path_buf());

        let error = with_pdfium(|_| Ok(())).unwrap_err();

        assert_eq!(error.code, TOOL_MISSING);
    }
}
