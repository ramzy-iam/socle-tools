// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};
use socle_sidecar::{Invocation, Pins, Runner, SidecarError, Tool};
use tempfile::TempDir;
use tokio_util::sync::CancellationToken;

const FAKE_SIDECAR: &str = env!("CARGO_BIN_EXE_fake-sidecar");

/// A sidecar folder holding the fake sidecar under the name of `tool`, pinned to its SHA-256.
struct Sidecars {
    folder: TempDir,
    runner: Runner,
}

impl Sidecars {
    fn install(tool: Tool) -> Self {
        Self::install_all(&[tool])
    }

    /// yt-dlp needs FFmpeg too: the runner checks it before giving it as `--ffmpeg-location`.
    fn install_all(tools: &[Tool]) -> Self {
        let folder = TempDir::new().unwrap();
        let sidecars: Vec<serde_json::Value> = tools
            .iter()
            .map(|tool| {
                let binary = binary_path(folder.path(), *tool);
                fs::copy(FAKE_SIDECAR, &binary).unwrap();
                serde_json::json!({ "binary": tool.binary(), "version": "1", "targets": {
                    "test-target": { "sha256": file_sha256(&binary) }
                } })
            })
            .collect();
        let manifest = serde_json::json!({ "sidecars": sidecars });
        let pins = Pins::from_manifest(&manifest.to_string(), "test-target").unwrap();
        let runner = Runner::new(folder.path().to_path_buf(), pins);
        Self { folder, runner }
    }

    async fn run(&self, invocation: Invocation) -> Result<Vec<u8>, SidecarError> {
        let mut percents = Vec::new();
        let cancellation = CancellationToken::new();
        self.runner
            .run(invocation, &cancellation, |percent| percents.push(percent))
            .await?;
        Ok(percents)
    }
}

fn file_sha256(path: &Path) -> String {
    Sha256::digest(fs::read(path).unwrap())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn binary_path(folder: &Path, tool: Tool) -> PathBuf {
    folder.join(format!("{}{}", tool.binary(), std::env::consts::EXE_SUFFIX))
}

fn fixture(name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures/sidecar")
        .join(name)
        .canonicalize()
        .unwrap()
}

#[tokio::test]
async fn criterion_3_a_file_named_dash_input_mp4_is_read_as_a_file_not_an_option() {
    let sidecars = Sidecars::install(Tool::Ffmpeg);
    let work = TempDir::new().unwrap();
    let input = work.path().join("-input.mp4");
    fs::write(&input, b"video").unwrap();
    let echoed = work.path().join(".socle-echo.part");

    let invocation = Invocation::new(Tool::Ffmpeg)
        .arg("-i")
        .input(&input)
        .arg("echo")
        .output(&echoed);
    sidecars.run(invocation).await.unwrap();

    let args: Vec<String> = serde_json::from_slice(&fs::read(&echoed).unwrap()).unwrap();
    let after_i = args.iter().position(|arg| arg == "-i").unwrap() + 1;
    let received = Path::new(&args[after_i]);
    assert_eq!(received, input, "the path arrives whole, as one argument");
    assert!(received.is_absolute());
    assert!(
        !args[after_i].starts_with('-'),
        "no parser can read it as an option"
    );
    assert!(!args.iter().any(|arg| arg == "-input.mp4"));
    assert_eq!(fs::read(received).unwrap(), b"video");
    assert!(
        args.iter().any(|arg| arg == "-n"),
        "FFmpeg never overwrites"
    );
}

#[tokio::test]
async fn criterion_3_a_relative_path_is_refused_before_start() {
    let sidecars = Sidecars::install(Tool::Ffmpeg);
    let invocation = Invocation::new(Tool::Ffmpeg).arg("-i").input("-input.mp4");
    let result = sidecars.run(invocation).await;
    assert!(matches!(result, Err(SidecarError::UnsafeArguments { .. })));
}

#[tokio::test]
async fn criterion_4_ffmpeg_progress_is_reported_from_0_to_100_percent() {
    let sidecars = Sidecars::install(Tool::Ffmpeg);
    let invocation = Invocation::new(Tool::Ffmpeg)
        .arg("replay")
        .input(fixture("ffmpeg-progress.txt"))
        .input(fixture("ffmpeg-stderr.txt"));

    let percents = sidecars.run(invocation).await.unwrap();

    assert_eq!(percents.first(), Some(&0));
    assert_eq!(percents.last(), Some(&100));
    assert!(percents.len() > 2, "progress in between: {percents:?}");
    assert!(percents.windows(2).all(|pair| pair[0] < pair[1]));
}

#[tokio::test]
async fn cancel_kills_the_sidecar_and_the_processes_it_started() {
    let sidecars = Sidecars::install(Tool::Qpdf);
    let work = TempDir::new().unwrap();
    let heartbeat = work.path().join(".socle-heartbeat.part");
    let invocation = Invocation::new(Tool::Qpdf).arg("tree").output(&heartbeat);
    let cancellation = CancellationToken::new();

    let run = sidecars.runner.run(invocation, &cancellation, |_| {});
    let watch = async {
        while !heartbeat.exists() {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
        cancellation.cancel();
    };
    let (result, ()) =
        tokio::time::timeout(Duration::from_secs(20), async { tokio::join!(run, watch) })
            .await
            .unwrap();

    assert!(matches!(result, Err(SidecarError::Cancelled { .. })));
    let before = fs::read_to_string(&heartbeat).unwrap();
    tokio::time::sleep(Duration::from_millis(300)).await;
    let after = fs::read_to_string(&heartbeat).unwrap();
    assert_eq!(before, after, "the child of the sidecar still runs");
}

#[tokio::test]
async fn a_tampered_binary_is_refused() {
    let sidecars = Sidecars::install(Tool::Ffmpeg);
    let mut binary = OpenOptions::new()
        .append(true)
        .open(binary_path(sidecars.folder.path(), Tool::Ffmpeg))
        .unwrap();
    binary.write_all(b"tampered").unwrap();
    drop(binary);
    let work = TempDir::new().unwrap();
    let echoed = work.path().join(".socle-echo.part");

    let invocation = Invocation::new(Tool::Ffmpeg).arg("echo").output(&echoed);
    let result = sidecars.run(invocation).await;

    assert!(matches!(result, Err(SidecarError::Unverified { .. })));
    assert!(!echoed.exists(), "the tampered binary never ran");
}

#[tokio::test]
async fn a_downloaded_version_is_checked_before_every_start_and_the_bundled_one_takes_over() {
    let sidecars = Sidecars::install(Tool::Qpdf);
    let bundled = binary_path(sidecars.folder.path(), Tool::Qpdf);
    let components = TempDir::new().unwrap();
    let downloaded = binary_path(components.path(), Tool::Qpdf);
    fs::copy(&bundled, &downloaded).unwrap();
    let sha256 = file_sha256(&downloaded);
    // Without the bundled binary, a tool that starts can only be the downloaded one; `fail`
    // makes it exit with an error, which shows it ran.
    fs::remove_file(&bundled).unwrap();
    let run = || sidecars.run(Invocation::new(Tool::Qpdf).arg("fail"));

    // Set on a clone, as the app does once the engine holds its own.
    sidecars
        .runner
        .clone()
        .use_downloaded(Tool::Qpdf, downloaded.clone(), sha256);
    let used = run().await;
    let mut file = OpenOptions::new().append(true).open(&downloaded).unwrap();
    file.write_all(b"tampered").unwrap();
    drop(file);
    let tampered = run().await;
    fs::copy(FAKE_SIDECAR, &bundled).unwrap();
    let bundled_again = run().await;

    assert!(
        matches!(used, Err(SidecarError::Failed { .. })),
        "the downloaded version runs: {used:?}"
    );
    assert!(
        matches!(tampered, Err(SidecarError::Missing { .. })),
        "the altered download is refused, and nothing else is there: {tampered:?}"
    );
    assert!(
        matches!(bundled_again, Err(SidecarError::Failed { .. })),
        "the bundled one takes over: {bundled_again:?}"
    );
}

/// The arguments yt-dlp receives, as the fake prints them.
async fn yt_dlp_arguments(sidecars: &Sidecars) -> Vec<String> {
    let invocation = Invocation::new(Tool::YtDlp)
        .arg("--print")
        .arg("print-args")
        .link("https://www.example.org/watch?v=1");
    let printed = sidecars
        .runner
        .capture(invocation, &CancellationToken::new(), drop)
        .await
        .unwrap();
    serde_json::from_str(printed.trim()).unwrap()
}

/// A stand-in for Deno in a folder of its own, and its SHA-256.
fn stand_in_deno(folder: &Path) -> (PathBuf, String) {
    let deno = folder.join(format!("deno{}", std::env::consts::EXE_SUFFIX));
    fs::write(&deno, b"a stand-in for deno").unwrap();
    let sha256 = file_sha256(&deno);
    (deno, sha256)
}

#[tokio::test]
async fn criterion_1_once_the_runtime_is_installed_yt_dlp_is_given_it() {
    let sidecars = Sidecars::install_all(&[Tool::YtDlp, Tool::Ffmpeg]);
    let components = TempDir::new().unwrap();
    let (deno, sha256) = stand_in_deno(components.path());

    let without = yt_dlp_arguments(&sidecars).await;
    assert!(!sidecars.runner.js_runtime_ready().await);
    // Set on a clone, as the app does once the engine holds its own.
    sidecars.runner.clone().use_js_runtime(deno.clone(), sha256);
    let with = yt_dlp_arguments(&sidecars).await;

    assert!(without.contains(&"--no-js-runtimes".to_owned()));
    assert!(!without.contains(&"--js-runtimes".to_owned()));
    assert!(sidecars.runner.js_runtime_ready().await);
    let option = with.iter().position(|arg| arg == "--js-runtimes").unwrap();
    assert_eq!(with[option + 1], format!("deno:{}", deno.display()));
    let cleared = with
        .iter()
        .position(|arg| arg == "--no-js-runtimes")
        .unwrap();
    assert!(
        cleared < option,
        "the runtimes found on the computer are cleared first"
    );
    assert!(with.contains(&"--no-remote-components".to_owned()));
}

#[tokio::test]
async fn criterion_2_a_runtime_whose_sha256_does_not_match_is_not_given_to_yt_dlp() {
    let sidecars = Sidecars::install_all(&[Tool::YtDlp, Tool::Ffmpeg]);
    let components = TempDir::new().unwrap();
    let (deno, sha256) = stand_in_deno(components.path());
    sidecars.runner.use_js_runtime(deno.clone(), sha256);

    let mut file = OpenOptions::new().append(true).open(&deno).unwrap();
    file.write_all(b"tampered").unwrap();
    drop(file);
    let altered = yt_dlp_arguments(&sidecars).await;
    let altered_ready = sidecars.runner.js_runtime_ready().await;
    fs::remove_file(&deno).unwrap();
    let removed = yt_dlp_arguments(&sidecars).await;
    let removed_ready = sidecars.runner.js_runtime_ready().await;

    for (args, ready) in [(altered, altered_ready), (removed, removed_ready)] {
        assert!(!ready);
        assert!(!args.contains(&"--js-runtimes".to_owned()), "{args:?}");
        assert!(args.contains(&"--no-js-runtimes".to_owned()));
    }
}

#[tokio::test]
async fn a_missing_or_unpinned_binary_is_refused() {
    let sidecars = Sidecars::install(Tool::Ffmpeg);
    fs::remove_file(binary_path(sidecars.folder.path(), Tool::Ffmpeg)).unwrap();
    let missing = sidecars
        .run(Invocation::new(Tool::Ffmpeg).arg("fail"))
        .await;
    let unpinned = sidecars.run(Invocation::new(Tool::Qpdf).arg("fail")).await;
    assert!(matches!(missing, Err(SidecarError::Missing { .. })));
    assert!(matches!(unpinned, Err(SidecarError::NotPinned { .. })));
}

#[tokio::test]
async fn a_failing_sidecar_reports_its_exit_status() {
    let sidecars = Sidecars::install(Tool::Qpdf);
    let result = sidecars.run(Invocation::new(Tool::Qpdf).arg("fail")).await;
    match result {
        Err(SidecarError::Failed { status, .. }) => assert_eq!(status.code(), Some(3)),
        other => panic!("expected a failure, got {other:?}"),
    }
}

#[tokio::test]
async fn an_input_ffmpeg_cannot_read_is_reported_as_unreadable() {
    let sidecars = Sidecars::install(Tool::Ffmpeg);
    let invocation = Invocation::new(Tool::Ffmpeg)
        .arg("refuse")
        .input(fixture("ffmpeg-unreadable-stderr.txt"));

    let result = sidecars.run(invocation).await;

    assert!(
        matches!(result, Err(SidecarError::UnreadableInput { .. })),
        "{result:?}"
    );
}

#[tokio::test]
async fn cancelled_sidecar_stops_within_two_seconds() {
    let sidecars = Sidecars::install(Tool::Qpdf);
    let work = TempDir::new().unwrap();
    let heartbeat = work.path().join(".socle-heartbeat.part");
    let invocation = Invocation::new(Tool::Qpdf).arg("tree").output(&heartbeat);
    let cancellation = CancellationToken::new();

    let run = sidecars.runner.run(invocation, &cancellation, |_| {});
    let watch = async {
        while !heartbeat.exists() {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
        cancellation.cancel();
        Instant::now()
    };
    let (result, cancelled_at) =
        tokio::time::timeout(Duration::from_secs(20), async { tokio::join!(run, watch) })
            .await
            .unwrap();

    assert!(matches!(result, Err(SidecarError::Cancelled { .. })));
    assert!(cancelled_at.elapsed() < Duration::from_secs(2));
}
