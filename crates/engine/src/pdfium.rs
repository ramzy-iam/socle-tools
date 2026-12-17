use std::collections::BTreeMap;
use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use pdfium_render::prelude::Pdfium;
use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::lock;
use crate::operation::{OpError, TOOL_MISSING};

/// The libraries the app ships (`deps/libraries.json`), embedded at build time so a PDFium
/// library replaced on disk is refused.
const LIBRARIES_MANIFEST: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../deps/libraries.json"
));

#[derive(Deserialize)]
struct Libraries {
    libraries: Vec<Library>,
}

#[derive(Deserialize)]
struct Library {
    name: String,
    #[serde(default)]
    targets: BTreeMap<String, Target>,
}

#[derive(Deserialize)]
struct Target {
    #[serde(rename = "librarySha256")]
    library_sha256: String,
}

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
    let path = verified_library(folder, &pinned_library_sha256()?)?;
    let bindings = Pdfium::bind_to_library(&path).map_err(|error| {
        tracing::error!(error = %error, path = %path.display(), "PDFium not loaded");
        OpError::new(TOOL_MISSING)
    })?;
    Ok(Pdfium::new(bindings))
}

/// The SHA-256 of the PDFium library pinned for the target the app was built for, read from the
/// embedded manifest. A malformed manifest, a missing PDFium entry or a target without a pin
/// fails with `tool-missing`.
fn pinned_library_sha256() -> Result<String, OpError> {
    let manifest: Libraries = serde_json::from_str(LIBRARIES_MANIFEST).map_err(|error| {
        tracing::error!(
            build_target = socle_sidecar::TARGET,
            error = %error,
            "libraries manifest not parsed"
        );
        OpError::new(TOOL_MISSING)
    })?;
    let Some(library) = manifest
        .libraries
        .iter()
        .find(|library| library.name == "PDFium")
    else {
        tracing::error!(
            build_target = socle_sidecar::TARGET,
            "PDFium not in the libraries manifest"
        );
        return Err(OpError::new(TOOL_MISSING));
    };
    let Some(target) = library.targets.get(socle_sidecar::TARGET) else {
        tracing::error!(
            build_target = socle_sidecar::TARGET,
            "no PDFium library pinned for this target"
        );
        return Err(OpError::new(TOOL_MISSING));
    };
    Ok(target.library_sha256.to_ascii_lowercase())
}

/// Hashes the PDFium library in `folder` and returns its path only when it matches `expected`
/// (lowercase hex). A missing, unreadable or replaced file fails with `tool-missing`, so a
/// refused library is never loaded.
fn verified_library(folder: &Path, expected: &str) -> Result<PathBuf, OpError> {
    let path = Pdfium::pdfium_platform_library_name_at_path(folder);
    let found = match sha256(&path) {
        Ok(found) => found,
        Err(error) => {
            tracing::error!(
                error = %error,
                path = %path.display(),
                expected_sha256 = expected,
                "PDFium library not readable"
            );
            return Err(OpError::new(TOOL_MISSING));
        }
    };
    if found != expected {
        tracing::error!(
            path = %path.display(),
            expected_sha256 = expected,
            found_sha256 = %found,
            "PDFium library does not match its pinned SHA-256"
        );
        return Err(OpError::new(TOOL_MISSING));
    }
    Ok(path)
}

/// The SHA-256 of a file, as lowercase hex, read in chunks.
fn sha256(path: &Path) -> std::io::Result<String> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 64 * 1024];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hex_of(bytes: &[u8]) -> String {
        Sha256::digest(bytes)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect()
    }

    #[test]
    fn a_matching_sha256_loads_the_library() {
        let folder = tempfile::tempdir().unwrap();
        let bytes = b"a PDFium library";
        let path = Pdfium::pdfium_platform_library_name_at_path(folder.path());
        std::fs::write(&path, bytes).unwrap();

        let verified = verified_library(folder.path(), &hex_of(bytes)).unwrap();

        assert_eq!(verified, path);
    }

    #[test]
    fn a_replaced_or_missing_library_is_refused_with_tool_missing() {
        let folder = tempfile::tempdir().unwrap();
        let bytes = b"a PDFium library";
        let path = Pdfium::pdfium_platform_library_name_at_path(folder.path());
        std::fs::write(&path, bytes).unwrap();

        let replaced = verified_library(folder.path(), &hex_of(b"something else"));

        assert_eq!(replaced.unwrap_err().code, TOOL_MISSING);

        let empty = tempfile::tempdir().unwrap();
        let missing = verified_library(empty.path(), &hex_of(bytes));

        assert_eq!(missing.unwrap_err().code, TOOL_MISSING);
    }

    #[test]
    fn the_pinned_pdfium_sha256_is_read_for_this_target() {
        let sha256 = pinned_library_sha256().unwrap();

        assert_eq!(sha256.len(), 64);
        assert!(sha256.chars().all(|c| matches!(c, '0'..='9' | 'a'..='f')));
    }
}
