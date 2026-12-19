use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Component, Path, Prefix};

use serde::Serialize;
use ts_rs::TS;

/// Enough for every signature `infer` knows, including the Office files told apart from a ZIP.
const HEAD_LENGTH: u64 = 8 * 1024;

/// More than a person drops or picks at once; it bounds the work one call can ask for.
pub const MAX_PATHS: usize = 1000;
pub const TOO_MANY_PATHS: &str = "too-many-paths";
pub const CLASSIFY_FAILED: &str = "classify-failed";
pub const FILE_UNREADABLE: &str = "file-unreadable";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum FileKind {
    Pdf,
    Jpeg,
    Png,
    Webp,
    Heic,
    Avif,
    Gif,
    Tiff,
    Bmp,
    Mp4,
    Mov,
    Mkv,
    Webm,
    Mp3,
    M4a,
    Wav,
    Flac,
    Aac,
    Ogg,
    Zip,
    Unknown,
}

#[derive(Debug, thiserror::Error)]
pub enum FileError {
    #[error("the path is not absolute")]
    NotAbsolute,
    #[error("the path names a device, not a file in a folder")]
    NotLocal,
    #[error("the path is not a regular file")]
    NotRegular,
    #[error("cannot read the file")]
    Unreadable(#[source] io::Error),
}

impl FileError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::NotAbsolute | Self::Unreadable(_) => FILE_UNREADABLE,
            Self::NotLocal => "path-not-local",
            Self::NotRegular => "file-not-regular",
        }
    }
}

/// Detects the kind of a file from its first bytes, whatever its extension. The original is
/// opened read-only.
pub fn classify(path: &Path) -> Result<FileKind, FileError> {
    if !path.is_absolute() {
        return Err(FileError::NotAbsolute);
    }
    // Refused before any file system call: opening a device can block or touch hardware.
    if is_device(path) {
        return Err(FileError::NotLocal);
    }
    let metadata = fs::metadata(path).map_err(FileError::Unreadable)?;
    // Decided before opening, so that a pipe or a device cannot block the read.
    if !metadata.is_file() {
        return Err(FileError::NotRegular);
    }
    let head = read_head(path).map_err(FileError::Unreadable)?;
    Ok(detect(&head))
}

/// Windows device paths (`\\.\COM1`, `\\?\GLOBALROOT\...`) name a device rather than a file in a
/// folder. Drive letters and network shares (`\\server\share\...`) are not devices.
pub fn is_device(path: &Path) -> bool {
    let Some(Component::Prefix(prefix)) = path.components().next() else {
        return false;
    };
    matches!(prefix.kind(), Prefix::DeviceNS(_) | Prefix::Verbatim(_))
}

fn read_head(path: &Path) -> io::Result<Vec<u8>> {
    let mut head = Vec::new();
    File::open(path)?.take(HEAD_LENGTH).read_to_end(&mut head)?;
    Ok(head)
}

/// Office, OpenDocument and EPUB files are ZIP containers, but they are documents, not archives
/// to extract: `infer` names them first, so they fall to `Unknown`.
pub fn detect(head: &[u8]) -> FileKind {
    // ADTS AAC read from the bytes: `infer` knows only the two headers without a CRC.
    if is_adts_aac(head) {
        return FileKind::Aac;
    }
    let Some(found) = infer::get(head) else {
        return FileKind::Unknown;
    };
    match found.mime_type() {
        "application/pdf" => FileKind::Pdf,
        "image/jpeg" => FileKind::Jpeg,
        "image/png" => FileKind::Png,
        "image/webp" => FileKind::Webp,
        "image/heif" => FileKind::Heic,
        "image/avif" => FileKind::Avif,
        "image/gif" => FileKind::Gif,
        "image/tiff" => FileKind::Tiff,
        "image/bmp" => FileKind::Bmp,
        "video/mp4" | "video/x-m4v" => FileKind::Mp4,
        "video/quicktime" => FileKind::Mov,
        "video/x-matroska" => FileKind::Mkv,
        "video/webm" => FileKind::Webm,
        "audio/mpeg" => FileKind::Mp3,
        "audio/m4a" => FileKind::M4a,
        "audio/x-wav" => FileKind::Wav,
        "audio/x-flac" => FileKind::Flac,
        "audio/ogg" => FileKind::Ogg,
        "application/zip" => FileKind::Zip,
        _ => FileKind::Unknown,
    }
}

/// An AAC file in ADTS form: the twelve sync bits (`0xFFF`) followed by layer bits `00`. MP3
/// frames share the `0xFF` sync, but their layer bits are never `00` (`01`, `10` or `11`), so this
/// cannot catch one. The ID and protection bits are left out, so every valid header is accepted.
fn is_adts_aac(head: &[u8]) -> bool {
    head.len() > 1 && head[0] == 0xFF && (head[1] & 0xF6) == 0xF0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn iso_media(brand: &[u8; 4]) -> Vec<u8> {
        let mut head = vec![0, 0, 0, 0x18];
        head.extend_from_slice(b"ftyp");
        head.extend_from_slice(brand);
        head.extend_from_slice(&[0, 0, 0, 0]);
        head.extend_from_slice(b"mif1");
        head.extend_from_slice(brand);
        head
    }

    fn matroska(doc_type: &[u8]) -> Vec<u8> {
        let mut head = vec![
            0x1a,
            0x45,
            0xdf,
            0xa3,
            0x42,
            0x82,
            0x80 | doc_type.len() as u8,
        ];
        head.extend_from_slice(doc_type);
        head.resize(300, 0);
        head
    }

    fn zip_entry(name: &[u8]) -> Vec<u8> {
        let mut head = b"PK\x03\x04".to_vec();
        head.resize(0x1e, 0);
        head.extend_from_slice(name);
        head
    }

    #[test]
    fn each_kind_is_detected_from_its_first_bytes() {
        let cases: Vec<(Vec<u8>, FileKind)> = vec![
            (b"%PDF-1.7\n".to_vec(), FileKind::Pdf),
            (vec![0xff, 0xd8, 0xff, 0xe0], FileKind::Jpeg),
            (b"\x89PNG\r\n\x1a\n".to_vec(), FileKind::Png),
            (b"RIFF\0\0\0\0WEBPVP8 ".to_vec(), FileKind::Webp),
            (iso_media(b"heic"), FileKind::Heic),
            (iso_media(b"avif"), FileKind::Avif),
            (b"GIF89a".to_vec(), FileKind::Gif),
            (b"II*\0\x08\0\0\0\0\0\0\0".to_vec(), FileKind::Tiff),
            (b"BM\0\0\0\0".to_vec(), FileKind::Bmp),
            (iso_media(b"isom"), FileKind::Mp4),
            (iso_media(b"M4V "), FileKind::Mp4),
            (iso_media(b"qt  "), FileKind::Mov),
            (matroska(b"matroska"), FileKind::Mkv),
            (matroska(b"webm"), FileKind::Webm),
            (b"ID3\x04\0\0\0\0\0\0".to_vec(), FileKind::Mp3),
            (iso_media(b"M4A "), FileKind::M4a),
            (b"RIFF\0\0\0\0WAVEfmt ".to_vec(), FileKind::Wav),
            (b"fLaC\0\0\0\x22".to_vec(), FileKind::Flac),
            (vec![0xFF, 0xF1, 0x50, 0x80, 0x01, 0x7F], FileKind::Aac),
            (b"OggS\0\x02\0\0\0\0\0\0\0\0".to_vec(), FileKind::Ogg),
            (zip_entry(b"photos/a.jpg"), FileKind::Zip),
            (zip_entry(b"word/document.xml"), FileKind::Unknown),
            (b"plain text".to_vec(), FileKind::Unknown),
            (Vec::new(), FileKind::Unknown),
        ];

        for (head, kind) in cases {
            assert_eq!(detect(&head), kind, "first bytes {head:?}");
        }
    }

    #[test]
    fn adts_aac_is_detected_and_mp3_frames_are_not() {
        // Every valid ADTS header: the 0xFFF sync word, ID and protection either way, layer 00.
        for second in [0xF0u8, 0xF1, 0xF8, 0xF9] {
            assert_eq!(
                detect(&[0xFF, second]),
                FileKind::Aac,
                "ADTS 0xFF {second:02X}"
            );
        }
        // An MP3 frame shares the 0xFF sync, but its layer bits are never 00, so it stays out.
        for second in [0xFBu8, 0xF3, 0xF2, 0xFA] {
            let head = [0xFF, second, 0x90, 0x64];
            assert_ne!(detect(&head), FileKind::Aac, "MP3 0xFF {second:02X}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn network_share_path_is_classified() {
        // Reaching a real share in a test needs a server and credentials: the decision that lets
        // a share through to the file checks is tested on its own, without any file system call.
        for path in [
            r"\\server\share\photo.jpg",
            r"\\?\UNC\server\share\photo.jpg",
        ] {
            assert!(!is_device(Path::new(path)), "{path}");
        }
    }
}
