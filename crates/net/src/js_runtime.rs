use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Path, PathBuf};

use serde::Deserialize;

use crate::client::{Client, OnProgress};
use crate::components::{Installed, make_executable, remove_older, sha256};
use crate::error::NetError;
use crate::manifest::Version;

/// The Deno release the app downloads the first time a site needs it (DL-03). Compiled in, so the
/// first install needs no signed manifest; written by `scripts/pin-deno.js`, never by hand.
const PIN: &str = include_str!("../../../deps/deno.json");
/// Deno's name in the data folder: `components/deno/<version>/deno[.exe]`.
const DENO: &str = "deno";

#[derive(Deserialize)]
struct PinFile {
    version: String,
    targets: BTreeMap<String, TargetPin>,
}

/// The zip of one target, and the program inside it.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TargetPin {
    url: String,
    size: u64,
    sha256: String,
    member: String,
    binary_size: u64,
    binary_sha256: String,
}

/// The JavaScript runtime yt-dlp needs for some sites (ARCHITECTURE §6.3): downloaded only when
/// the person agrees, never in the installer, checked as a zip and again as a program.
pub struct JsRuntime {
    folder: PathBuf,
    version: Version,
    pin: TargetPin,
    client: Client,
}

impl JsRuntime {
    /// `components` is the data folder's `components/`; `target` the system the app was built
    /// for. Fails when no release is pinned for it.
    pub fn new(components: &Path, target: &str) -> Result<Self, NetError> {
        Self::from_pin(components, PIN, target, Client::new())
    }

    /// For the tests: a pin in the format of `deps/deno.json` whose zip is served on
    /// `http://127.0.0.1`.
    #[cfg(feature = "loopback-http")]
    pub fn for_tests(components: &Path, pin: &str, target: &str) -> Result<Self, NetError> {
        Self::from_pin(components, pin, target, Client::loopback())
    }

    fn from_pin(
        components: &Path,
        pin: &str,
        target: &str,
        client: Client,
    ) -> Result<Self, NetError> {
        let file: PinFile = serde_json::from_str(pin).map_err(NetError::Parse)?;
        let Some(pin) = file.targets.get(target).cloned() else {
            return Err(NetError::Invalid {
                reason: "no JavaScript runtime is pinned for this system",
            });
        };
        if !is_sha256(&pin.sha256) || !is_sha256(&pin.binary_sha256) {
            return Err(NetError::Invalid {
                reason: "a SHA-256 is not 64 lowercase hexadecimal digits",
            });
        }
        Ok(Self {
            folder: components.join(DENO),
            version: Version::parse(&file.version)?,
            pin,
            client,
        })
    }

    pub fn version(&self) -> &Version {
        &self.version
    }

    /// The size of the zip to download, which the interface shows before asking.
    pub fn download_bytes(&self) -> u64 {
        self.pin.size
    }

    /// The space the installed program takes.
    pub fn installed_bytes(&self) -> u64 {
        self.pin.binary_size
    }

    /// The pinned version when its program is in place. Its SHA-256 is the pin's: the runner
    /// checks the file before every start.
    pub fn installed(&self) -> Option<Installed> {
        let program = self.program();
        program.is_file().then(|| self.installed_at(program))
    }

    /// Downloads the zip into `<version>/deno.zip.part`, resuming an earlier try, checks its
    /// SHA-256, takes the program out of it, checks the program's SHA-256, then renames it into
    /// place, so a half-written program never looks installed. A zip or a program that does not
    /// match is deleted. Older versions are removed afterwards. `on_progress` is told the bytes
    /// downloaded and may stop the download, which keeps what arrived for the next try.
    pub fn install(&self, on_progress: OnProgress<'_>) -> Result<Installed, NetError> {
        let program = self.program();
        if matches!(sha256(&program), Ok(actual) if actual == self.pin.binary_sha256) {
            return Ok(self.installed_at(program));
        }
        let folder = program.parent().unwrap_or(&self.folder);
        fs::create_dir_all(folder).map_err(NetError::file("create a component folder"))?;
        let archive = folder.join(format!("{DENO}.zip.part"));
        self.client.download(
            std::slice::from_ref(&self.pin.url),
            &archive,
            self.pin.size,
            on_progress,
        )?;
        // Right or wrong, the zip is not kept once complete: a damaged one would otherwise be
        // found complete again by the next try.
        let unpacked = self.unpack(&archive, &program);
        fs::remove_file(&archive).map_err(NetError::file("remove a downloaded archive"))?;
        unpacked?;
        remove_older(&self.folder, DENO, &self.version);
        tracing::info!(version = %self.version, "JavaScript runtime installed");
        Ok(self.installed_at(program))
    }

    fn unpack(&self, archive: &Path, program: &Path) -> Result<(), NetError> {
        let actual = sha256(archive).map_err(NetError::file("read a downloaded component"))?;
        if actual != self.pin.sha256 {
            return Err(self.mismatch());
        }
        let mut part = program.to_path_buf().into_os_string();
        part.push(".part");
        let part = PathBuf::from(part);
        let placed = extract_member(archive, &self.pin.member, self.pin.binary_size, &part)
            .and_then(|()| self.check_program(&part))
            .and_then(|()| make_executable(&part))
            .and_then(|()| {
                fs::rename(&part, program).map_err(NetError::file("put a component in place"))
            });
        if placed.is_err()
            && let Err(error) = fs::remove_file(&part)
            && error.kind() != io::ErrorKind::NotFound
        {
            tracing::warn!(error = %error, "partial runtime not removed");
        }
        placed
    }

    fn check_program(&self, part: &Path) -> Result<(), NetError> {
        let actual = sha256(part).map_err(NetError::file("read an extracted component"))?;
        if actual != self.pin.binary_sha256 {
            return Err(self.mismatch());
        }
        Ok(())
    }

    fn mismatch(&self) -> NetError {
        NetError::HashMismatch {
            component: DENO.to_owned(),
            version: self.version.to_string(),
        }
    }

    fn installed_at(&self, program: PathBuf) -> Installed {
        Installed {
            version: self.version.clone(),
            program,
            sha256: self.pin.binary_sha256.clone(),
        }
    }

    fn program(&self) -> PathBuf {
        self.folder
            .join(self.version.as_str())
            .join(format!("{DENO}{}", std::env::consts::EXE_SUFFIX))
    }
}

/// Copies the entry named `member` out of the zip into `destination`. An archive with any entry
/// outside its own folder (an absolute path, a drive, `..`) is refused whole (ARCHITECTURE §12),
/// and the entry must be exactly `size` bytes, so that a lying archive cannot fill the disk.
fn extract_member(
    archive: &Path,
    member: &str,
    size: u64,
    destination: &Path,
) -> Result<(), NetError> {
    let file = File::open(archive).map_err(NetError::file("open a downloaded archive"))?;
    let mut zip = zip::ZipArchive::new(file).map_err(NetError::Archive)?;
    for name in zip.file_names() {
        if !is_inside(&name.map_err(NetError::Archive)?) {
            return Err(NetError::UnexpectedArchive {
                reason: "an entry is outside the archive's folder",
            });
        }
    }
    let entry = zip.by_name(member).map_err(NetError::Archive)?;
    if entry.size() != size {
        return Err(NetError::UnexpectedArchive {
            reason: "the program is not the pinned size",
        });
    }
    let mut output = File::create(destination).map_err(NetError::file("extract a component"))?;
    let copied = io::copy(&mut entry.take(size + 1), &mut output)
        .map_err(NetError::file("extract a component"))?;
    output
        .sync_all()
        .map_err(NetError::file("extract a component"))?;
    if copied != size {
        return Err(NetError::UnexpectedArchive {
            reason: "the program is not the pinned size",
        });
    }
    Ok(())
}

/// A relative name that stays inside the folder it is extracted to.
fn is_inside(name: &str) -> bool {
    let absolute = name.starts_with(['/', '\\']) || name.contains(':');
    let climbs = name.split(['/', '\\']).any(|part| part == "..");
    !name.is_empty() && !absolute && !climbs
}

fn is_sha256(text: &str) -> bool {
    text.len() == 64
        && text
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use zip::write::SimpleFileOptions;

    use super::*;

    fn zip_of(entries: &[(&str, &[u8])]) -> tempfile::NamedTempFile {
        let file = tempfile::NamedTempFile::new().unwrap();
        let mut writer = zip::ZipWriter::new(file.reopen().unwrap());
        for (name, bytes) in entries {
            writer
                .start_file(*name, SimpleFileOptions::default())
                .unwrap();
            writer.write_all(bytes).unwrap();
        }
        writer.finish().unwrap();
        file
    }

    #[test]
    fn archive_extraction_refuses_parent_and_absolute_entries() {
        let folder = tempfile::tempdir().unwrap();
        let destination = folder.path().join("deno.part");
        for name in [
            "../deno",
            "bin/../../deno",
            "/deno",
            "\\deno",
            "C:/deno",
            "..\\deno",
        ] {
            let zip = zip_of(&[("deno", b"runtime"), (name, b"elsewhere")]);
            let extracted = extract_member(zip.path(), "deno", 7, &destination);
            assert!(
                matches!(extracted, Err(NetError::UnexpectedArchive { .. })),
                "{name} was accepted"
            );
            assert!(!destination.exists(), "{name}: nothing is extracted");
        }
    }

    #[test]
    fn only_the_pinned_entry_of_the_pinned_size_is_extracted() {
        let folder = tempfile::tempdir().unwrap();
        let destination = folder.path().join("deno.part");
        let zip = zip_of(&[("README.md", b"read me"), ("deno", b"runtime")]);

        extract_member(zip.path(), "deno", 7, &destination).unwrap();
        assert_eq!(fs::read(&destination).unwrap(), b"runtime");

        assert!(matches!(
            extract_member(zip.path(), "deno", 6, &destination),
            Err(NetError::UnexpectedArchive { .. })
        ));
        assert!(matches!(
            extract_member(zip.path(), "deno.exe", 7, &destination),
            Err(NetError::Archive(_))
        ));
    }

    #[test]
    fn the_compiled_in_pin_has_this_system() {
        let folder = tempfile::tempdir().unwrap();
        let runtime = JsRuntime::new(folder.path(), socle_sidecar::TARGET).unwrap();
        assert!(runtime.download_bytes() > 0);
        assert!(runtime.installed().is_none());
    }
}
