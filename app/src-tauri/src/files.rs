use std::path::{Path, PathBuf};

use serde::Serialize;
use socle_engine::files::{self, CLASSIFY_FAILED, FileKind, MAX_PATHS, TOO_MANY_PATHS};
use socle_engine::pdf;
use tauri::State;
use ts_rs::TS;

use crate::allowed::{AllowedPaths, PATH_NOT_ALLOWED};

/// One entry per path: its kind, or the error code that explains why it was not classified.
#[derive(Debug, Serialize, TS)]
pub struct ClassifiedFile {
    path: PathBuf,
    kind: Option<FileKind>,
    error: Option<&'static str>,
}

/// A path the user did not give is refused with `path-not-allowed` before anything is read.
#[tauri::command]
pub async fn classify_files(
    allowed: State<'_, AllowedPaths>,
    paths: Vec<PathBuf>,
) -> Result<Vec<ClassifiedFile>, String> {
    classify_given(&allowed, paths).await
}

async fn classify_given(
    allowed: &AllowedPaths,
    paths: Vec<PathBuf>,
) -> Result<Vec<ClassifiedFile>, String> {
    if paths.len() > MAX_PATHS {
        tracing::warn!(count = paths.len(), "too many paths to classify");
        return Err(TOO_MANY_PATHS.to_owned());
    }
    // Reading the first bytes of each file blocks: it runs off the async runtime.
    let given: Vec<(PathBuf, bool)> = paths
        .into_iter()
        .map(|path| {
            let is_given = allowed.is_file_allowed(&path);
            (path, is_given)
        })
        .collect();
    tauri::async_runtime::spawn_blocking(move || {
        given
            .into_iter()
            .map(|(path, is_given)| {
                if is_given {
                    classify(path)
                } else {
                    not_given(path)
                }
            })
            .collect()
    })
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "files not classified");
        CLASSIFY_FAILED.to_owned()
    })
}

fn not_given(path: PathBuf) -> ClassifiedFile {
    tracing::warn!("classify refused: a file the user did not give");
    ClassifiedFile {
        path,
        kind: None,
        error: Some(PATH_NOT_ALLOWED),
    }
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

/// The page count of a PDF the split screen asks for on demand. A path the user did not give is
/// refused with `path-not-allowed` before anything is read.
#[tauri::command]
pub async fn count_pdf_pages(
    allowed: State<'_, AllowedPaths>,
    path: PathBuf,
) -> Result<u32, String> {
    count_given(&allowed, &path).await
}

async fn count_given(allowed: &AllowedPaths, path: &Path) -> Result<u32, String> {
    if !allowed.is_file_allowed(path) {
        tracing::warn!("count refused: a file the user did not give");
        return Err(PATH_NOT_ALLOWED.to_owned());
    }
    // Reading the PDF blocks: it runs off the async runtime.
    let path = path.to_path_buf();
    tauri::async_runtime::spawn_blocking(move || pdf::page_count(&path))
        .await
        .map_err(|error| {
            tracing::error!(error = %error, "pages not counted");
            CLASSIFY_FAILED.to_owned()
        })?
        .map_err(|error| error.code.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Records the paths as given by the user, as a drop or the file dialog would.
    fn given(paths: &[PathBuf]) -> AllowedPaths {
        let allowed = AllowedPaths::default();
        allowed.add_files(paths.iter().cloned());
        allowed
    }

    #[test]
    fn path_never_given_is_refused_with_path_not_allowed_before_anything_is_read() {
        let (_folder, paths) =
            dropped_files(&[("scan.pdf", b"%PDF-1.7\n"), ("secret.pdf", b"%PDF-1.7\n")]);
        let allowed = given(&paths[..1]);

        let classified = tauri::async_runtime::block_on(classify_given(&allowed, paths)).unwrap();

        assert_eq!(classified[0].kind, Some(FileKind::Pdf));
        assert_eq!(classified[1].kind, None);
        assert_eq!(classified[1].error, Some("path-not-allowed"));
    }

    #[test]
    fn count_pdf_pages_refuses_a_path_the_user_did_not_give() {
        let (_folder, paths) = dropped_files(&[("secret.pdf", b"%PDF-1.7\n")]);

        let refused =
            tauri::async_runtime::block_on(count_given(&AllowedPaths::default(), &paths[0]));

        assert_eq!(refused.unwrap_err(), "path-not-allowed");
    }

    #[cfg(windows)]
    #[test]
    fn device_path_is_refused_even_when_dropped() {
        let device = vec![PathBuf::from(r"\\.\COM1")];

        let classified =
            tauri::async_runtime::block_on(classify_given(&given(&device), device)).unwrap();

        assert_eq!(classified[0].error, Some("path-not-local"));
    }

    #[test]
    fn more_paths_than_the_limit_are_refused() {
        let paths = vec![PathBuf::from("photo.jpg"); MAX_PATHS + 1];

        let refused = tauri::async_runtime::block_on(classify_given(&given(&paths), paths));

        assert_eq!(refused.unwrap_err(), TOO_MANY_PATHS);
    }

    #[test]
    fn each_path_gets_one_entry_in_order() {
        let folder = tempfile::tempdir().unwrap();
        let missing = folder.path().join("missing.pdf");
        let paths = vec![folder.path().to_path_buf(), missing.clone()];

        let classified =
            tauri::async_runtime::block_on(classify_given(&given(&paths), paths)).unwrap();

        let errors: Vec<_> = classified.iter().map(|file| file.error).collect();
        assert_eq!(errors, [Some("file-not-regular"), Some("file-unreadable")]);
        assert_eq!(classified[1].path, missing);
    }

    /// Writes one file per name with the given first bytes, as a drop would hand them over.
    fn dropped_files(files: &[(&str, &[u8])]) -> (tempfile::TempDir, Vec<PathBuf>) {
        let folder = tempfile::tempdir().unwrap();
        let paths = files
            .iter()
            .map(|(name, head)| {
                let path = folder.path().join(name);
                std::fs::write(&path, head).unwrap();
                path
            })
            .collect();
        (folder, paths)
    }

    fn kinds(paths: Vec<PathBuf>) -> Vec<Option<FileKind>> {
        tauri::async_runtime::block_on(classify_given(&given(&paths), paths))
            .unwrap()
            .iter()
            .map(|file| file.kind)
            .collect()
    }

    fn iso_media(brand: &[u8; 4]) -> Vec<u8> {
        let mut head = vec![0, 0, 0, 0x18];
        head.extend_from_slice(b"ftyp");
        head.extend_from_slice(brand);
        head.extend_from_slice(&[0, 0, 0, 0]);
        head.extend_from_slice(b"mif1");
        head.extend_from_slice(brand);
        head
    }

    #[test]
    fn three_pdfs_dropped_are_classified_as_pdfs() {
        let (_folder, paths) = dropped_files(&[
            ("scan.pdf", b"%PDF-1.7\n"),
            ("report.pdf", b"%PDF-1.4\n"),
            ("invoice.pdf", b"%PDF-2.0\n"),
        ]);

        assert_eq!(kinds(paths), [Some(FileKind::Pdf); 3]);
    }

    #[test]
    fn mix_of_images_and_videos_dropped_is_classified_by_kind() {
        let heic = iso_media(b"heic");
        let mp4 = iso_media(b"isom");
        let mov = iso_media(b"qt  ");
        let (_folder, paths) = dropped_files(&[
            ("sea.jpg", &[0xff, 0xd8, 0xff, 0xe0]),
            ("logo.png", b"\x89PNG\r\n\x1a\n"),
            ("phone.heic", &heic),
            ("clip.mp4", &mp4),
            ("holiday.mov", &mov),
        ]);

        assert_eq!(
            kinds(paths),
            [
                Some(FileKind::Jpeg),
                Some(FileKind::Png),
                Some(FileKind::Heic),
                Some(FileKind::Mp4),
                Some(FileKind::Mov),
            ]
        );
    }

    #[test]
    fn file_no_tool_supports_is_classified_as_unknown_without_error() {
        let (_folder, paths) = dropped_files(&[("notes.txt", b"plain text")]);

        let classified =
            tauri::async_runtime::block_on(classify_given(&given(&paths), paths)).unwrap();

        assert_eq!(classified[0].kind, Some(FileKind::Unknown));
        assert_eq!(classified[0].error, None);
    }

    #[test]
    fn as_many_paths_as_the_limit_are_classified() {
        let (_folder, paths) = dropped_files(&[("scan.pdf", b"%PDF-1.7\n")]);
        let paths = vec![paths[0].clone(); MAX_PATHS];

        assert_eq!(kinds(paths).len(), MAX_PATHS);
    }
}
