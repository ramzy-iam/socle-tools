// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

use std::fs;
use std::net::TcpListener;
use std::path::{Path, PathBuf};

use minisign::KeyPair;
use serde_json::json;
use sha2::{Digest, Sha256};
use socle_net::{Components, NetError, Version};
use socle_sidecar::{Invocation, Pins, Runner, SidecarError, TARGET, Tool};
use tempfile::TempDir;
use tokio_util::sync::CancellationToken;

mod common;

use common::Server;

const YT_DLP: &str = "yt-dlp";

/// A key pair made for this test only; nothing is kept on disk.
struct TestKey(KeyPair);

impl TestKey {
    fn new() -> Self {
        Self(KeyPair::generate_unencrypted_keypair().unwrap())
    }

    fn public(&self) -> String {
        self.0.pk.to_box().unwrap().to_string()
    }

    fn sign(&self, text: &str) -> String {
        minisign::sign(None, &self.0.sk, text.as_bytes(), None, None)
            .unwrap()
            .to_string()
    }
}

/// A manifest with one yt-dlp release for this system, served with its signature.
fn publish(server: &Server, key: &TestKey, version: &str, binary: &[u8], sha256: &str) {
    let url = server.put(&format!("/yt-dlp-{version}"), binary.to_vec());
    let manifest = json!({
        "schema_version": 1,
        "components": {
            "yt-dlp": {
                "version": version,
                "targets": { TARGET: { "size": binary.len(), "sha256": sha256, "urls": [url] } }
            }
        }
    })
    .to_string();
    server.put("/manifest.json.minisig", key.sign(&manifest));
    server.put("/manifest.json", manifest);
}

fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn components(folder: &Path, server: &Server, key: &TestKey) -> Components {
    let manifest_url = format!("{}/manifest.json", server.address);
    Components::for_tests(folder.to_path_buf(), TARGET, &key.public(), &manifest_url).unwrap()
}

fn version(text: &str) -> Version {
    Version::parse(text).unwrap()
}

/// The version bundled with the app, from `deps/sidecars.json`.
fn bundled_version() -> Version {
    let pins = Pins::bundled().unwrap();
    version(pins.version(Tool::YtDlp).unwrap())
}

fn fetched(binary: &str) -> PathBuf {
    let exe = std::env::consts::EXE_SUFFIX;
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../app/src-tauri/binaries")
        .join(format!("{binary}-{TARGET}{exe}"));
    assert!(
        path.is_file(),
        "{binary} is missing: run `pnpm fetch-deps` first"
    );
    path
}

/// A folder of bundled sidecars holding FFmpeg only, so that a yt-dlp that starts can only be
/// the downloaded one.
fn bundled_without_yt_dlp(folder: &Path) -> Runner {
    let ffmpeg = folder.join(format!("ffmpeg{}", std::env::consts::EXE_SUFFIX));
    if fs::hard_link(fetched("ffmpeg"), &ffmpeg).is_err() {
        fs::copy(fetched("ffmpeg"), &ffmpeg).unwrap();
    }
    Runner::new(folder.to_path_buf(), Pins::bundled().unwrap())
}

/// Starts yt-dlp on an address where nothing answers: it fails, which shows it started.
async fn start_yt_dlp(runner: &Runner) -> Result<(), SidecarError> {
    let closed = TcpListener::bind("127.0.0.1:0").unwrap();
    let link = format!("http://{}/video", closed.local_addr().unwrap());
    drop(closed);
    let invocation = Invocation::new(Tool::YtDlp)
        .arg("--dump-single-json")
        .arg("--")
        .link(link);
    runner
        .run(invocation, &CancellationToken::new(), |_| {})
        .await
}

fn version_folder(components: &Path, version: &str) -> PathBuf {
    components.join(YT_DLP).join(version)
}

#[tokio::test]
async fn a_newer_yt_dlp_in_the_signed_manifest_is_downloaded_checked_and_used_from_the_next_download()
 {
    let server = Server::start();
    let key = TestKey::new();
    let binary = fs::read(fetched("yt-dlp")).unwrap();
    publish(&server, &key, "2099.01.01", &binary, &sha256(&binary));
    let data = TempDir::new().unwrap();
    let components_folder = data.path().join("components");
    let bundled = TempDir::new().unwrap();
    let runner = bundled_without_yt_dlp(bundled.path());
    let components = components(&components_folder, &server, &key);
    let before = start_yt_dlp(&runner).await;

    let mut fetched_once = false;
    let installed = components
        .update(YT_DLP, &bundled_version(), || fetched_once = true)
        .unwrap()
        .unwrap();
    runner.use_downloaded(
        Tool::YtDlp,
        installed.program.clone(),
        installed.sha256.clone(),
    );
    let after = start_yt_dlp(&runner).await;

    assert!(
        matches!(before, Err(SidecarError::Missing { .. })),
        "{before:?}"
    );
    assert!(fetched_once);
    assert_eq!(installed.version, version("2099.01.01"));
    let exe = std::env::consts::EXE_SUFFIX;
    let folder = version_folder(&components_folder, "2099.01.01");
    assert_eq!(installed.program, folder.join(format!("yt-dlp{exe}")));
    assert_eq!(fs::read(&installed.program).unwrap(), binary);
    assert_eq!(
        fs::read_dir(&folder).unwrap().count(),
        1,
        "no partial file is left"
    );
    assert!(
        matches!(
            after,
            Err(SidecarError::Link { .. } | SidecarError::Failed { .. })
        ),
        "the downloaded yt-dlp started: {after:?}"
    );
    assert_eq!(
        components.installed(YT_DLP).unwrap(),
        Some(installed.clone()),
        "the next start finds it"
    );
    let again = components
        .update(YT_DLP, &installed.version, || {})
        .unwrap();
    assert_eq!(
        again, None,
        "a version already in use is not downloaded again"
    );
    assert_eq!(server.requests("/yt-dlp-2099.01.01").len(), 1);
}

#[test]
fn a_manifest_with_an_invalid_signature_is_ignored_and_the_current_yt_dlp_stays() {
    let server = Server::start();
    let key = TestKey::new();
    let data = TempDir::new().unwrap();
    let components = components(data.path(), &server, &key);
    publish(&server, &key, "2099.01.01", b"first", &sha256(b"first"));
    let current = components
        .update(YT_DLP, &version("2026.11.23"), || {})
        .unwrap()
        .unwrap();

    let other_key = TestKey::new();
    publish(
        &server,
        &other_key,
        "2099.02.01",
        b"second",
        &sha256(b"second"),
    );
    let wrong_key = components.update(YT_DLP, &current.version, || {});
    publish(&server, &key, "2099.02.01", b"second", &sha256(b"second"));
    let tampered = server.state.lock().unwrap().files["/manifest.json"].clone();
    let tampered = String::from_utf8(tampered)
        .unwrap()
        .replace("2099.02.01", "2099.03.01");
    server.put("/manifest.json", tampered);
    let altered_text = components.update(YT_DLP, &current.version, || {});

    assert!(
        matches!(wrong_key, Err(NetError::Signature(_))),
        "{wrong_key:?}"
    );
    assert!(
        matches!(altered_text, Err(NetError::Signature(_))),
        "{altered_text:?}"
    );
    assert_eq!(components.installed(YT_DLP).unwrap(), Some(current));
    assert!(
        server.requests("/yt-dlp-2099.02.01").is_empty(),
        "nothing was downloaded"
    );
    assert!(!version_folder(data.path(), "2099.02.01").exists());
    assert!(!version_folder(data.path(), "2099.03.01").exists());
}

#[test]
fn a_yt_dlp_that_does_not_match_its_sha256_is_deleted_and_the_current_one_stays() {
    let server = Server::start();
    let key = TestKey::new();
    let data = TempDir::new().unwrap();
    let components = components(data.path(), &server, &key);
    publish(&server, &key, "2099.01.01", b"first", &sha256(b"first"));
    let current = components
        .update(YT_DLP, &version("2026.11.23"), || {})
        .unwrap()
        .unwrap();

    publish(
        &server,
        &key,
        "2099.02.01",
        b"altered",
        &sha256(b"expected"),
    );
    let result = components.update(YT_DLP, &current.version, || {});

    assert!(
        matches!(result, Err(NetError::HashMismatch { .. })),
        "{result:?}"
    );
    let folder = version_folder(data.path(), "2099.02.01");
    assert_eq!(
        fs::read_dir(&folder).unwrap().count(),
        0,
        "the downloaded file is deleted"
    );
    assert_eq!(components.installed(YT_DLP).unwrap(), Some(current));
}

#[test]
fn a_cut_download_resumes_from_where_it_stopped() {
    let server = Server::start();
    let key = TestKey::new();
    let data = TempDir::new().unwrap();
    let components = components(data.path(), &server, &key);
    let binary: Vec<u8> = (0..100_000_u32)
        .map(|value| value.to_le_bytes()[0])
        .collect();
    publish(&server, &key, "2099.01.01", &binary, &sha256(&binary));
    server.cut_once("/yt-dlp-2099.01.01", 40_000);

    let installed = components
        .update(YT_DLP, &version("2026.11.23"), || {})
        .unwrap()
        .unwrap();

    assert_eq!(fs::read(&installed.program).unwrap(), binary);
    assert_eq!(
        server.requests("/yt-dlp-2099.01.01"),
        [None, Some("bytes=40000-".to_owned())]
    );
}

#[test]
fn older_versions_are_removed_once_a_newer_one_is_in_use() {
    let server = Server::start();
    let key = TestKey::new();
    let data = TempDir::new().unwrap();
    let components = components(data.path(), &server, &key);
    for old in ["2026.10.01", "2026.11.01"] {
        fs::create_dir_all(version_folder(data.path(), old)).unwrap();
    }
    let partial = version_folder(data.path(), "2099.05.01");
    fs::create_dir_all(&partial).unwrap();

    components.remove_older(YT_DLP, &version("2026.11.23"));

    assert!(!version_folder(data.path(), "2026.10.01").exists());
    assert!(!version_folder(data.path(), "2026.11.01").exists());
    assert!(partial.exists(), "a newer download in progress is kept");
}
