// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

mod common;

use std::fs;
use std::io::Write;
use std::ops::ControlFlow;
use std::path::{Path, PathBuf};

use common::Server;
use serde_json::json;
use sha2::{Digest, Sha256};
use socle_net::{JsRuntime, NetError};
use socle_sidecar::{Pins, Runner, TARGET};
use tempfile::TempDir;
use zip::write::SimpleFileOptions;

const VERSION: &str = "2.9.8";
const ZIP_PATH: &str = "/deno.zip";

fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn member() -> String {
    format!("deno{}", std::env::consts::EXE_SUFFIX)
}

/// A zip laid out as Deno's releases are: the program alone, at the root.
fn zip_of(program: &[u8]) -> Vec<u8> {
    let mut writer = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    writer
        .start_file(member(), SimpleFileOptions::default())
        .unwrap();
    writer.write_all(program).unwrap();
    writer.finish().unwrap().into_inner()
}

/// A pin in the format of `deps/deno.json` for `zip`, served at `url`, whose program must be
/// `program`.
fn pin(url: &str, zip: &[u8], program: &[u8]) -> String {
    json!({
        "name": "Deno",
        "version": VERSION,
        "targets": { TARGET: {
            "url": url,
            "size": zip.len(),
            "sha256": sha256(zip),
            "member": member(),
            "binarySize": program.len(),
            "binarySha256": sha256(program),
        } }
    })
    .to_string()
}

/// A program of a few hundred kilobytes, so that the download reports progress several times.
fn stand_in_program() -> Vec<u8> {
    (0..400_000_u32).flat_map(u32::to_le_bytes).collect()
}

fn no_progress(_: u64) -> ControlFlow<()> {
    ControlFlow::Continue(())
}

/// Everything left in `folder`, relative to it.
fn files_in(folder: &Path) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(folder) else {
        return Vec::new();
    };
    let mut files = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            files.extend(
                files_in(&path)
                    .into_iter()
                    .map(|file| Path::new(&entry.file_name()).join(file)),
            );
        } else {
            files.push(PathBuf::from(entry.file_name()));
        }
    }
    files
}

fn runner() -> Runner {
    Runner::new(PathBuf::new(), Pins::default())
}

#[tokio::test]
async fn a_site_that_needs_the_runtime_is_reported_with_the_size_then_installs_after_agreement() {
    let server = Server::start();
    let program = stand_in_program();
    let zip = zip_of(&program);
    let url = server.put(ZIP_PATH, zip.clone());
    let components = TempDir::new().unwrap();
    let runtime =
        JsRuntime::for_tests(components.path(), &pin(&url, &zip, &program), TARGET).unwrap();

    // The size the interface shows before asking is the zip's.
    assert_eq!(runtime.download_bytes(), zip.len() as u64);
    assert_eq!(runtime.installed(), None);
    assert!(
        server.requests(ZIP_PATH).is_empty(),
        "nothing before the agreement"
    );

    let mut reported = Vec::new();
    let installed = runtime
        .install(&mut |bytes| {
            reported.push(bytes);
            ControlFlow::Continue(())
        })
        .unwrap();

    let expected = components.path().join("deno").join(VERSION).join(member());
    assert_eq!(installed.program, expected);
    assert_eq!(installed.version.as_str(), VERSION);
    assert_eq!(installed.sha256, sha256(&program));
    assert_eq!(fs::read(&expected).unwrap(), program);
    assert_eq!(runtime.installed(), Some(installed.clone()));
    assert_eq!(
        files_in(components.path()),
        [Path::new("deno").join(VERSION).join(member())],
        "the zip is not kept"
    );
    assert!(reported.len() > 1, "{reported:?}");
    assert!(reported.is_sorted());
    assert_eq!(reported.last(), Some(&(zip.len() as u64)));

    // The runner then gives it to yt-dlp (crates/sidecar/tests/runner.rs checks the arguments).
    let runner = runner();
    runner.use_js_runtime(installed.program, installed.sha256);
    assert!(runner.js_runtime_ready().await);

    // Installed once: asking again downloads nothing.
    runtime.install(&mut no_progress).unwrap();
    assert_eq!(server.requests(ZIP_PATH).len(), 1);
}

#[tokio::test]
async fn a_runtime_whose_sha256_does_not_match_is_deleted_and_the_download_is_not_attempted() {
    let server = Server::start();
    let program = stand_in_program();
    let zip = zip_of(&program);
    let components = TempDir::new().unwrap();

    // A zip that is not the pinned one, of the same size.
    let mut damaged_zip = zip.clone();
    let middle = damaged_zip.len() / 2;
    damaged_zip[middle] ^= 0xff;
    let url = server.put("/damaged.zip", damaged_zip);
    let runtime =
        JsRuntime::for_tests(components.path(), &pin(&url, &zip, &program), TARGET).unwrap();
    let zip_mismatch = runtime.install(&mut no_progress);

    // The pinned zip, holding a program that is not the pinned one.
    let mut other_program = program.clone();
    other_program[0] ^= 0xff;
    let url = server.put(ZIP_PATH, zip_of(&other_program));
    let other_zip = zip_of(&other_program);
    let runtime =
        JsRuntime::for_tests(components.path(), &pin(&url, &other_zip, &program), TARGET).unwrap();
    let program_mismatch = runtime.install(&mut no_progress);

    for result in [zip_mismatch, program_mismatch] {
        assert!(
            matches!(result, Err(NetError::HashMismatch { .. })),
            "{result:?}"
        );
    }
    assert_eq!(
        files_in(components.path()),
        Vec::<PathBuf>::new(),
        "nothing is left"
    );
    // Nothing is given to the runner, so yt-dlp starts without a runtime and the analysis offers
    // it again rather than downloading with a damaged one.
    assert_eq!(runtime.installed(), None);
}

#[tokio::test]
async fn the_runtime_is_listed_in_storage_and_can_be_removed_then_downloaded_again() {
    let server = Server::start();
    let program = stand_in_program();
    let zip = zip_of(&program);
    let url = server.put(ZIP_PATH, zip.clone());
    let components = TempDir::new().unwrap();
    let runtime =
        JsRuntime::for_tests(components.path(), &pin(&url, &zip, &program), TARGET).unwrap();
    let installed = runtime.install(&mut no_progress).unwrap();
    let runner = runner();
    runner.use_js_runtime(installed.program.clone(), installed.sha256.clone());

    // Settings → Storage measures and clears the whole `components` folder (storage.rs).
    let on_disk: u64 = files_in(components.path())
        .iter()
        .map(|file| fs::metadata(components.path().join(file)).unwrap().len())
        .sum();
    assert_eq!(on_disk, runtime.installed_bytes());
    fs::remove_dir_all(components.path().join("deno")).unwrap();

    assert_eq!(runtime.installed(), None);
    assert!(!runner.js_runtime_ready().await, "yt-dlp runs without it");

    let again = runtime.install(&mut no_progress).unwrap();
    assert_eq!(again, installed);
    assert!(runner.js_runtime_ready().await);
    assert_eq!(server.requests(ZIP_PATH).len(), 2, "downloaded again");
}

#[tokio::test]
async fn a_cancelled_install_keeps_what_arrived_and_the_next_one_resumes() {
    let server = Server::start();
    let program = stand_in_program();
    let zip = zip_of(&program);
    let url = server.put(ZIP_PATH, zip.clone());
    let components = TempDir::new().unwrap();
    let runtime =
        JsRuntime::for_tests(components.path(), &pin(&url, &zip, &program), TARGET).unwrap();

    let cancelled = runtime.install(&mut |_| ControlFlow::Break(()));
    assert!(
        matches!(cancelled, Err(NetError::Cancelled)),
        "{cancelled:?}"
    );
    assert_eq!(runtime.installed(), None);

    runtime.install(&mut no_progress).unwrap();
    let requests = server.requests(ZIP_PATH);
    assert_eq!(requests.len(), 2);
    assert!(
        requests[1]
            .as_deref()
            .is_some_and(|range| range != "bytes=0-"),
        "resumed: {requests:?}"
    );
}

/// The real pinned release, from GitHub: checks that `deps/deno.json` matches what Deno
/// publishes and that its zip extracts. Installed into `target/test-components`, so it needs the
/// network only the first time; without it, the test says so and checks nothing more.
#[tokio::test]
async fn the_pinned_runtime_installs_from_its_release() {
    let components = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/test-components");
    let runtime = JsRuntime::new(&components, TARGET).unwrap();
    let installed = match runtime.install(&mut no_progress) {
        Ok(installed) => installed,
        Err(
            error @ (NetError::Request { .. }
            | NetError::Status { .. }
            | NetError::Transfer { .. }
            | NetError::Incomplete { .. }),
        ) => {
            // Written straight to the standard error, which the test harness does not capture,
            // so that a skipped check is never silent.
            let message = format!(
                "SKIPPED the_pinned_runtime_installs_from_its_release: no connection to GitHub ({error})\n"
            );
            std::io::stderr().write_all(message.as_bytes()).unwrap();
            return;
        }
        Err(error) => panic!("the pinned Deno does not install: {error:?}"),
    };

    let runner = runner();
    runner.use_js_runtime(installed.program.clone(), installed.sha256);
    assert!(runner.js_runtime_ready().await);
    assert_eq!(
        fs::metadata(&installed.program).unwrap().len(),
        runtime.installed_bytes()
    );
}
