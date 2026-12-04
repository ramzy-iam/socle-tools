use std::cmp::Ordering;
use std::collections::BTreeMap;

use minisign_verify::{PublicKey, Signature};
use serde::Deserialize;

use crate::error::NetError;

/// The public half of the key that signs the component manifest, compiled into the app. The
/// secret half never enters the repository: `manifest-key` writes it elsewhere (DECISIONS, DL-02).
const PUBLIC_KEY: &str = include_str!("../../../deps/manifest.pub");

/// Where the `yt-dlp-watch` workflow publishes the manifest: an asset of the `components`
/// release, whose address never changes. Its signature is the same address with `.minisig`.
pub(crate) const MANIFEST_URL: &str =
    "https://github.com/ramzy-iam/socle-tools/releases/download/components/manifest.json";

/// The manifest format this app reads; a manifest of another version is ignored.
const SCHEMA_VERSION: u64 = 1;
/// A manifest lists a few components in a few kilobytes; more is not a manifest.
pub(crate) const MAX_MANIFEST_BYTES: u64 = 64 * 1024;
/// A minisign signature is four short lines.
pub(crate) const MAX_SIGNATURE_BYTES: u64 = 4 * 1024;
/// Larger than any component the app downloads, so that a manifest cannot make it fill the disk.
const MAX_COMPONENT_BYTES: u64 = 512 * 1024 * 1024;
const MAX_URLS: usize = 8;

/// The compiled-in public key.
pub(crate) fn public_key() -> Result<PublicKey, NetError> {
    PublicKey::decode(PUBLIC_KEY).map_err(NetError::PublicKey)
}

/// A manifest whose signature has been checked. The text and signature are kept, so the
/// installed state can be checked again at every start.
#[derive(Debug, Clone)]
pub struct Manifest {
    text: String,
    signature: String,
    components: BTreeMap<String, serde_json::Value>,
}

/// Sections other than `components` are ignored, so that a later manifest can carry the app and
/// module updates (ARCHITECTURE §10.3) without breaking this version. Each component is read only
/// when asked for, so a new shape for another component (Deno) cannot break yt-dlp's.
#[derive(Deserialize)]
struct Document {
    schema_version: u64,
    components: BTreeMap<String, serde_json::Value>,
}

/// A component and its targets are read strictly: a field this app does not know means a
/// manifest it must not guess about.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ComponentEntry {
    version: String,
    targets: BTreeMap<String, TargetEntry>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct TargetEntry {
    size: u64,
    sha256: String,
    urls: Vec<String>,
}

/// One version of a component for one target, as the signed manifest describes it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Release {
    pub version: Version,
    pub size: u64,
    pub sha256: String,
    pub urls: Vec<String>,
}

impl Manifest {
    /// Checks the signature against `key` before reading a single field: an unsigned manifest
    /// is never parsed.
    pub(crate) fn verify(
        text: String,
        signature: String,
        key: &PublicKey,
    ) -> Result<Self, NetError> {
        let decoded = Signature::decode(&signature).map_err(NetError::Signature)?;
        key.verify(text.as_bytes(), &decoded, false)
            .map_err(NetError::Signature)?;
        let document: Document = serde_json::from_str(&text).map_err(NetError::Parse)?;
        if document.schema_version != SCHEMA_VERSION {
            return Err(NetError::Invalid {
                reason: "unknown schema version",
            });
        }
        Ok(Self {
            text,
            signature,
            components: document.components,
        })
    }

    pub(crate) fn text(&self) -> &str {
        &self.text
    }

    pub(crate) fn signature(&self) -> &str {
        &self.signature
    }

    /// The release of `component` for `target`, or `None` when the manifest has none.
    pub(crate) fn release(
        &self,
        component: &str,
        target: &str,
    ) -> Result<Option<Release>, NetError> {
        let Some(value) = self.components.get(component) else {
            return Ok(None);
        };
        let entry = ComponentEntry::deserialize(value).map_err(NetError::Parse)?;
        let Some(target) = entry.targets.get(target) else {
            return Ok(None);
        };
        let release = Release {
            version: Version::parse(&entry.version)?,
            size: target.size,
            sha256: target.sha256.to_ascii_lowercase(),
            urls: target.urls.clone(),
        };
        check_release(&release)?;
        Ok(Some(release))
    }
}

fn check_release(release: &Release) -> Result<(), NetError> {
    let invalid = |reason| Err(NetError::Invalid { reason });
    if release.size == 0 || release.size > MAX_COMPONENT_BYTES {
        return invalid("a size is out of bounds");
    }
    let is_hex = release.sha256.bytes().all(|byte| byte.is_ascii_hexdigit());
    if release.sha256.len() != 64 || !is_hex {
        return invalid("a SHA-256 is not 64 hexadecimal digits");
    }
    if release.urls.is_empty() || release.urls.len() > MAX_URLS {
        return invalid("a file has no address or too many");
    }
    Ok(())
}

/// A component's version: one to four numbers separated by dots, as yt-dlp's `2026.11.23` or
/// `2026.11.23.1`. It is also the name of the component's folder, so nothing else is accepted.
#[derive(Debug, Clone)]
pub struct Version {
    text: String,
    numbers: Vec<u64>,
}

impl Version {
    pub fn parse(text: &str) -> Result<Self, NetError> {
        let invalid = || NetError::Invalid {
            reason: "a version is not numbers separated by dots",
        };
        let parts: Vec<&str> = text.split('.').collect();
        if parts.len() > 4 {
            return Err(invalid());
        }
        // At most nine digits each, so that every part fits a u64 and the parse cannot fail.
        let mut numbers = Vec::with_capacity(parts.len());
        for part in parts {
            let digits_only = !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit());
            if !digits_only || part.len() > 9 {
                return Err(invalid());
            }
            numbers.push(part.parse().map_err(|_| invalid())?);
        }
        Ok(Self {
            text: text.to_owned(),
            numbers,
        })
    }

    pub fn as_str(&self) -> &str {
        &self.text
    }
}

/// Compared number by number, so `2026.11.23.1` is newer than `2026.11.23` and `2026.12.01`
/// newer than `2026.11.30`.
impl Ord for Version {
    fn cmp(&self, other: &Self) -> Ordering {
        self.numbers.cmp(&other.numbers)
    }
}

impl PartialOrd for Version {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl PartialEq for Version {
    fn eq(&self, other: &Self) -> bool {
        self.numbers == other.numbers
    }
}

impl Eq for Version {}

impl std::fmt::Display for Version {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.text)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn version(text: &str) -> Version {
        Version::parse(text).unwrap()
    }

    #[test]
    fn versions_compare_number_by_number() {
        assert!(version("2026.12.01") > version("2026.11.30"));
        assert!(version("2026.11.23.1") > version("2026.11.23"));
        assert_eq!(version("2026.01.05"), version("2026.1.5"));
    }

    #[test]
    fn a_version_that_could_name_another_folder_is_refused() {
        for text in [
            "",
            "..",
            "2026..1",
            "2026/11",
            "2026.11.23-1",
            "1.2.3.4.5",
            "a",
            "1234567890",
        ] {
            assert!(Version::parse(text).is_err(), "{text}");
        }
    }

    #[test]
    fn the_compiled_in_key_is_a_minisign_public_key() {
        assert!(public_key().is_ok());
    }
}
