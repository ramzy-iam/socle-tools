use std::collections::BTreeMap;

use serde::Deserialize;

use crate::error::SidecarError;
use crate::tool::Tool;

const MANIFEST: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../deps/sidecars.json"
));

/// The SHA-256 each sidecar must have to be started, for one target, and its version.
#[derive(Debug, Clone, Default)]
pub struct Pins(BTreeMap<Tool, Pin>);

#[derive(Debug, Clone)]
struct Pin {
    sha256: String,
    version: String,
}

#[derive(Deserialize)]
struct Manifest {
    sidecars: Vec<Sidecar>,
}

#[derive(Deserialize)]
struct Sidecar {
    binary: String,
    version: String,
    targets: BTreeMap<String, Target>,
}

#[derive(Deserialize)]
struct Target {
    sha256: String,
}

impl Pins {
    /// The pins of `deps/sidecars.json` for the target the app was built for, embedded at build
    /// time so that a sidecar replaced on disk is refused.
    pub fn bundled() -> Result<Self, SidecarError> {
        Self::from_manifest(MANIFEST, env!("SOCLE_SIDECAR_TARGET"))
    }

    /// Reads a manifest in the format of `deps/sidecars.json`; binaries the runner does not know
    /// are ignored.
    pub fn from_manifest(json: &str, target: &str) -> Result<Self, SidecarError> {
        let manifest: Manifest = serde_json::from_str(json).map_err(SidecarError::Manifest)?;
        let pins = manifest
            .sidecars
            .into_iter()
            .filter_map(|sidecar| {
                let tool = Tool::from_binary(&sidecar.binary)?;
                let sha256 = sidecar.targets.get(target)?.sha256.to_ascii_lowercase();
                let version = sidecar.version;
                Some((tool, Pin { sha256, version }))
            })
            .collect();
        Ok(Self(pins))
    }

    pub(crate) fn sha256(&self, tool: Tool) -> Option<&str> {
        self.0.get(&tool).map(|pin| pin.sha256.as_str())
    }

    /// The version shipped with the app, which a downloaded one must be newer than to be used.
    pub fn version(&self, tool: Tool) -> Option<&str> {
        self.0.get(&tool).map(|pin| pin.version.as_str())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_embedded_manifest_is_valid() {
        assert!(Pins::bundled().is_ok());
    }

    #[test]
    fn pins_are_read_for_the_target_only() {
        let json = r#"{ "sidecars": [
            { "binary": "ffmpeg", "version": "8.1", "targets": {
                "x86_64-pc-windows-msvc": { "url": "https://example.org/a", "sha256": "AB12" },
                "aarch64-apple-darwin": { "url": "https://example.org/b", "sha256": "cd34" }
            } },
            { "binary": "qpdf", "version": "12.4", "targets": {} },
            { "binary": "unknown", "version": "1", "targets": { "x86_64-pc-windows-msvc": { "sha256": "ef" } } }
        ] }"#;
        let pins = Pins::from_manifest(json, "x86_64-pc-windows-msvc").unwrap();
        assert_eq!(pins.sha256(Tool::Ffmpeg), Some("ab12"));
        assert_eq!(pins.version(Tool::Ffmpeg), Some("8.1"));
        assert_eq!(pins.sha256(Tool::Qpdf), None);
    }

    #[test]
    fn an_invalid_manifest_is_an_error() {
        assert!(matches!(
            Pins::from_manifest("{}", "x86_64-pc-windows-msvc"),
            Err(SidecarError::Manifest(_))
        ));
    }
}
