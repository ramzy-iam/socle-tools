use std::fs::{self, File};
use std::io::{self, Read};
use std::ops::ControlFlow;
use std::path::{Path, PathBuf};

use minisign_verify::PublicKey;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::client::Client;
use crate::error::NetError;
use crate::manifest::{
    MANIFEST_URL, MAX_MANIFEST_BYTES, MAX_SIGNATURE_BYTES, Manifest, Release, Version, public_key,
};

/// In each component's folder: the signed manifest that describes the version in use, checked
/// again at every start.
const ACTIVE_FILE: &str = "active.json";

/// Components updated on their own, without an app release (ARCHITECTURE §6.2, §10.3): each
/// version in `components/<name>/<version>/<name>[.exe]` in the data folder.
pub struct Components {
    folder: PathBuf,
    target: String,
    key: PublicKey,
    client: Client,
    manifest_url: String,
}

/// A downloaded component whose manifest entry is signed. Its SHA-256 comes from that entry, so
/// the runner can check the file before every start.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Installed {
    pub version: Version,
    pub program: PathBuf,
    pub sha256: String,
}

/// The manifest and its signature, kept together so that one rename replaces both.
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Active {
    manifest: String,
    signature: String,
}

impl Components {
    /// `folder` is the data folder's `components/`; `target` the system the app was built for.
    /// The manifest comes from the `components` release and must be signed with the key compiled
    /// into the app.
    pub fn new(folder: PathBuf, target: &str) -> Result<Self, NetError> {
        Ok(Self {
            folder,
            target: target.to_owned(),
            key: public_key()?,
            client: Client::new(),
            manifest_url: MANIFEST_URL.to_owned(),
        })
    }

    /// For the tests: a manifest served on `http://127.0.0.1`, signed with a test key.
    #[cfg(feature = "loopback-http")]
    pub fn for_tests(
        folder: PathBuf,
        target: &str,
        public_key: &str,
        manifest_url: &str,
    ) -> Result<Self, NetError> {
        Ok(Self {
            folder,
            target: target.to_owned(),
            key: PublicKey::decode(public_key).map_err(NetError::PublicKey)?,
            client: Client::loopback(),
            manifest_url: manifest_url.to_owned(),
        })
    }

    /// Fetches the manifest; once it has arrived, `on_fetched` is called, so the caller counts
    /// the check as done even if what follows fails. When the signed manifest has a newer
    /// `component` than `in_use` for this system, downloads it, checks its SHA-256 and makes it
    /// the active version. An unsigned manifest, an older version or a file that does not match
    /// changes nothing.
    pub fn update(
        &self,
        component: &str,
        in_use: &Version,
        on_fetched: impl FnOnce(),
    ) -> Result<Option<Installed>, NetError> {
        let text = self.client.text(&self.manifest_url, MAX_MANIFEST_BYTES)?;
        let signature_url = format!("{}.minisig", self.manifest_url);
        let signature = self.client.text(&signature_url, MAX_SIGNATURE_BYTES)?;
        on_fetched();
        let manifest = Manifest::verify(text, signature, &self.key)?;
        let Some(release) = manifest.release(component, &self.target)? else {
            tracing::info!(component, "no version for this system in the manifest");
            return Ok(None);
        };
        // No downgrade: an older signed manifest served again changes nothing.
        if release.version <= *in_use {
            tracing::debug!(component, version = %release.version, "no newer version");
            return Ok(None);
        }
        let installed = self.install(component, &release)?;
        self.activate(component, &manifest)?;
        tracing::info!(component, version = %release.version, "new version ready");
        Ok(Some(installed))
    }

    /// The active version of `component`, when its stored manifest is still correctly signed and
    /// its file is present. Its SHA-256 is checked by the runner before every start.
    pub fn installed(&self, component: &str) -> Result<Option<Installed>, NetError> {
        let path = self.folder.join(component).join(ACTIVE_FILE);
        let Some(text) = read_small(&path)? else {
            return Ok(None);
        };
        let active: Active = serde_json::from_str(&text).map_err(NetError::Parse)?;
        let manifest = Manifest::verify(active.manifest, active.signature, &self.key)?;
        let Some(release) = manifest.release(component, &self.target)? else {
            return Ok(None);
        };
        let program = self.program(component, &release.version);
        if !program.is_file() {
            return Ok(None);
        }
        Ok(Some(Installed {
            version: release.version,
            program,
            sha256: release.sha256,
        }))
    }

    /// Removes the versions of `component` older than `in_use`, once the runner uses it. A newer
    /// folder is kept: it holds a download to resume. A version still running (Windows keeps
    /// its file locked) stays until the next time.
    pub fn remove_older(&self, component: &str, in_use: &Version) {
        remove_older(&self.folder.join(component), component, in_use);
    }

    /// Downloads the release into `<version>/<name>.part`, checks its size and SHA-256, then
    /// renames it into place: a half-written file never looks installed. A file already in
    /// place with the right SHA-256 (an earlier activation that stopped short) is kept.
    fn install(&self, component: &str, release: &Release) -> Result<Installed, NetError> {
        let program = self.program(component, &release.version);
        let installed = Installed {
            version: release.version.clone(),
            program: program.clone(),
            sha256: release.sha256.clone(),
        };
        if matches!(sha256(&program), Ok(actual) if actual == release.sha256) {
            return Ok(installed);
        }
        let folder = program.parent().unwrap_or(&self.folder);
        fs::create_dir_all(folder).map_err(NetError::file("create a component folder"))?;
        let mut part = program.clone().into_os_string();
        part.push(".part");
        let part = PathBuf::from(part);

        self.client
            .download(&release.urls, &part, release.size, &mut |_| {
                ControlFlow::Continue(())
            })?;
        let actual = sha256(&part).map_err(NetError::file("read a downloaded component"))?;
        if actual != release.sha256 {
            fs::remove_file(&part).map_err(NetError::file("remove a damaged download"))?;
            return Err(NetError::HashMismatch {
                component: component.to_owned(),
                version: release.version.to_string(),
            });
        }
        make_executable(&part)?;
        fs::rename(&part, &program).map_err(NetError::file("put a component in place"))?;
        Ok(installed)
    }

    /// Stores the manifest that describes the new version, through a temporary file renamed over
    /// the old one.
    fn activate(&self, component: &str, manifest: &Manifest) -> Result<(), NetError> {
        let active = Active {
            manifest: manifest.text().to_owned(),
            signature: manifest.signature().to_owned(),
        };
        let text = serde_json::to_string(&active).map_err(NetError::Parse)?;
        let path = self.folder.join(component).join(ACTIVE_FILE);
        let partial = path.with_extension("json.partial");
        fs::write(&partial, text).map_err(NetError::file("write the active manifest"))?;
        fs::rename(&partial, &path).map_err(NetError::file("write the active manifest"))
    }

    fn program(&self, component: &str, version: &Version) -> PathBuf {
        self.folder
            .join(component)
            .join(version.as_str())
            .join(format!("{component}{}", std::env::consts::EXE_SUFFIX))
    }
}

/// Removes the version folders in `folder` older than `in_use`; other entries are left alone.
pub(crate) fn remove_older(folder: &Path, component: &str, in_use: &Version) {
    let entries = match fs::read_dir(folder) {
        Ok(entries) => entries,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return,
        Err(error) => {
            tracing::warn!(component, error = %error, "older versions not listed");
            return;
        }
    };
    for entry in entries {
        let entry = match entry {
            Ok(entry) => entry,
            Err(error) => {
                tracing::warn!(component, error = %error, "older versions not listed");
                return;
            }
        };
        let name = entry.file_name();
        let Some(version) = name.to_str().and_then(|name| Version::parse(name).ok()) else {
            continue;
        };
        if version >= *in_use {
            continue;
        }
        match fs::remove_dir_all(entry.path()) {
            Ok(()) => tracing::info!(component, %version, "older version removed"),
            Err(error) => {
                tracing::warn!(component, %version, error = %error, "older version not removed");
            }
        }
    }
}

/// The text of a small file, `None` when it does not exist. A file larger than a manifest and
/// its signature is not one the app wrote.
fn read_small(path: &Path) -> Result<Option<String>, NetError> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(NetError::file("read the active manifest")(error)),
    };
    let limit = 2 * (MAX_MANIFEST_BYTES + MAX_SIGNATURE_BYTES);
    let mut text = String::new();
    file.take(limit + 1)
        .read_to_string(&mut text)
        .map_err(NetError::file("read the active manifest"))?;
    if text.len() as u64 > limit {
        return Err(NetError::Invalid {
            reason: "the active manifest is too large",
        });
    }
    Ok(Some(text))
}

pub(crate) fn sha256(path: &Path) -> io::Result<String> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0; 64 * 1024];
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

/// Our own writes carry no quarantine attribute on macOS, so only the executable bit is needed.
#[cfg(unix)]
pub(crate) fn make_executable(path: &Path) -> Result<(), NetError> {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(0o755))
        .map_err(NetError::file("make a component executable"))
}

#[cfg(not(unix))]
pub(crate) fn make_executable(_path: &Path) -> Result<(), NetError> {
    Ok(())
}
