use std::path::PathBuf;

use serde::Serialize;
use socle_engine::files::{self, CLASSIFY_FAILED, FileKind, MAX_PATHS, TOO_MANY_PATHS};
use ts_rs::TS;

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
        tauri::async_runtime::block_on(classify_files(paths))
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

        let classified = tauri::async_runtime::block_on(classify_files(paths)).unwrap();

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
