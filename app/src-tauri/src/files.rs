use std::path::PathBuf;

use serde::Serialize;
use socle_engine::files::{self, FileKind};
use ts_rs::TS;

/// More than a person drops or picks at once; it bounds the work one call can ask for.
const MAX_PATHS: usize = 1000;
pub const TOO_MANY_PATHS: &str = "too-many-paths";
pub const CLASSIFY_FAILED: &str = "classify-failed";

/// One entry per path: its kind, or the error code that explains why it was not classified.
#[derive(Debug, Serialize, TS)]
pub struct ClassifiedFile {
    path: PathBuf,
    kind: Option<FileKind>,
    error: Option<&'static str>,
}

#[tauri::command]
pub async fn classify_files(paths: Vec<PathBuf>) -> Result<Vec<ClassifiedFile>, String> {
    if paths.len() > MAX_PATHS {
        tracing::warn!(count = paths.len(), "too many paths to classify");
        return Err(TOO_MANY_PATHS.to_owned());
    }
    // Reading the first bytes of each file blocks: it runs off the async runtime.
    tauri::async_runtime::spawn_blocking(move || paths.into_iter().map(classify).collect())
        .await
        .map_err(|error| {
            tracing::error!(error = %error, "files not classified");
            CLASSIFY_FAILED.to_owned()
        })
}

fn classify(path: PathBuf) -> ClassifiedFile {
    match files::classify(&path) {
        Ok(kind) => ClassifiedFile {
            path,
            kind: Some(kind),
            error: None,
        },
        Err(error) => {
            tracing::debug!(path = ?path, error = ?error, "file not classified");
            ClassifiedFile {
                path,
                kind: None,
                error: Some(error.code()),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn more_paths_than_the_limit_are_refused() {
        let paths = vec![PathBuf::from("photo.jpg"); MAX_PATHS + 1];

        let refused = tauri::async_runtime::block_on(classify_files(paths));

        assert_eq!(refused.unwrap_err(), TOO_MANY_PATHS);
    }

    #[test]
    fn each_path_gets_one_entry_in_order() {
        let folder = tempfile::tempdir().unwrap();
        let missing = folder.path().join("missing.pdf");
        let paths = vec![folder.path().to_path_buf(), missing.clone()];

        let classified = tauri::async_runtime::block_on(classify_files(paths)).unwrap();

        let errors: Vec<_> = classified.iter().map(|file| file.error).collect();
        assert_eq!(errors, [Some("file-not-regular"), Some("file-unreadable")]);
        assert_eq!(classified[1].path, missing);
    }
}
