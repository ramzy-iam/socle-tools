// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

use std::fs;
use std::path::{Path, PathBuf};

use socle_engine::files::{FileError, FileKind, classify};

fn fixture(name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures")
        .join(name)
}

fn code(result: Result<FileKind, FileError>) -> &'static str {
    result.unwrap_err().code()
}

#[test]
fn heic_named_photo_jpg_is_classified_as_heic() {
    let path = fixture("mislabelled/photo.jpg");
    let before = fs::read(&path).unwrap();

    assert_eq!(classify(&path).unwrap(), FileKind::Heic);
    assert_eq!(fs::read(&path).unwrap(), before);
}

#[test]
fn relative_path_is_refused() {
    assert_eq!(
        code(classify(Path::new("fixtures/mislabelled/photo.jpg"))),
        "file-unreadable"
    );
}

#[test]
fn folder_is_not_a_regular_file() {
    let folder = tempfile::tempdir().unwrap();

    assert_eq!(code(classify(folder.path())), "file-not-regular");
}

#[test]
fn missing_file_is_unreadable() {
    let folder = tempfile::tempdir().unwrap();

    assert_eq!(
        code(classify(&folder.path().join("missing.pdf"))),
        "file-unreadable"
    );
}

#[cfg(windows)]
#[test]
fn device_path_is_refused() {
    for path in [
        r"\\.\PhysicalDrive0",
        r"\\.\COM1",
        r"\\?\GLOBALROOT\Device\Null",
    ] {
        assert_eq!(code(classify(Path::new(path))), "path-not-local", "{path}");
    }
}
