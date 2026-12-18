// Each 0.1 operation runs on the reference fixtures of its family, and the originals are hashed
// before and after to prove they are unchanged (FND-15). Helpers outside `#[test]` functions are
// not covered by `allow-unwrap-in-tests`; in tests a panic is the failure report.
#![allow(clippy::unwrap_used)]

#[allow(dead_code)]
mod common;
#[allow(dead_code)]
mod media;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use common::{Recorder, use_fetched_pdfium, use_fetched_qpdf, wait_for_end};
use media::use_fetched_ffmpeg;
use serde_json::json;
use sha2::{Digest, Sha256};
use socle_engine::image_compress::ImageCompress;
use socle_engine::image_convert::ImageConvert;
use socle_engine::image_resize::ImageResize;
use socle_engine::images_to_pdf::ImagesToPdf;
use socle_engine::job::{ItemState, Job, JobOrigin, JobState};
use socle_engine::media_convert::MediaConvert;
use socle_engine::media_extract_audio::MediaExtractAudio;
use socle_engine::operation::{FILE_DAMAGED, Operation};
use socle_engine::pdf::PDF_ENCRYPTED;
use socle_engine::pdf_compress::PdfCompress;
use socle_engine::pdf_merge::PdfMerge;
use socle_engine::pdf_split::PdfSplit;
use socle_engine::pdf_to_images::PdfToImages;
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;
use socle_engine::video_compress::VideoCompress;

const FIXTURES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../fixtures");

fn fixture(relative: &str) -> PathBuf {
    Path::new(FIXTURES).join(relative)
}

/// The SHA-256 of a file, as a hex string, so two reads can be compared for "unchanged".
fn sha256(path: &Path) -> String {
    Sha256::digest(fs::read(path).unwrap())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn hashes(paths: &[&PathBuf]) -> Vec<String> {
    paths.iter().map(|path| sha256(path)).collect()
}

fn queue(operations: Vec<Box<dyn Operation>>, recorder: &Recorder) -> Queue {
    Queue::new(
        Arc::new(Registry::new(operations).unwrap()),
        recorder.sink(),
    )
}

/// Submits one job with the given inputs and waits for it to finish; outputs go to `output`,
/// never next to the fixtures.
async fn run(
    queue: &Queue,
    tool: &str,
    paths: Vec<PathBuf>,
    options: serde_json::Value,
    output: &Path,
) -> Job {
    let job_id = queue
        .submit(
            tool,
            JobOrigin::User,
            paths,
            options,
            Some(output.to_path_buf()),
        )
        .await
        .unwrap();
    wait_for_end(queue, &job_id).await
}

fn assert_done(job: &Job, tool: &str) {
    assert_eq!(job.state, JobState::Done, "{tool}: {job:?}");
    for item in &job.items {
        assert!(
            matches!(item.state, ItemState::Done { .. }),
            "{tool}: {:?}",
            item.state
        );
    }
}

fn assert_failed(job: &Job, tool: &str, code: &str) {
    assert_eq!(job.state, JobState::Failed, "{tool}: {job:?}");
    for item in &job.items {
        let ItemState::Failed { error } = &item.state else {
            panic!("{tool}: item is {:?}", item.state);
        };
        assert_eq!(error.code, code, "{tool}");
    }
}

fn pdf_operations() -> Vec<(&'static str, Box<dyn Operation>, serde_json::Value)> {
    vec![
        ("pdf_merge", Box::new(PdfMerge), json!({})),
        (
            "pdf_compress",
            Box::new(PdfCompress),
            json!({ "level": "recommended" }),
        ),
        (
            "pdf_split",
            Box::new(PdfSplit),
            json!({ "mode": "every-page" }),
        ),
        ("pdf_to_images", Box::new(PdfToImages), json!({ "dpi": 72 })),
    ]
}

#[tokio::test]
async fn pdf_operations_run_on_the_pdf_fixtures_and_leave_them_unchanged() {
    use_fetched_qpdf();
    use_fetched_pdfium();
    let output = tempfile::tempdir().unwrap();
    let normal = fixture("pdf/normal.pdf");
    let scanned = fixture("pdf/scanned.pdf");
    let protected = fixture("pdf/protected.pdf");
    let damaged = fixture("pdf/damaged.pdf");
    let fixtures = [&normal, &scanned, &protected, &damaged];
    let before = hashes(&fixtures);

    let good = vec![normal.clone(), scanned.clone()];
    for (tool, operation, options) in pdf_operations() {
        let queue = queue(vec![operation], &Recorder::default());
        let job = run(&queue, tool, good.clone(), options, output.path()).await;
        assert_done(&job, tool);
    }
    for (tool, operation, options) in pdf_operations() {
        let queue = queue(vec![operation], &Recorder::default());
        let job = run(&queue, tool, vec![damaged.clone()], options, output.path()).await;
        assert_failed(&job, tool, FILE_DAMAGED);
    }
    for (tool, operation, options) in pdf_operations() {
        let queue = queue(vec![operation], &Recorder::default());
        let job = run(
            &queue,
            tool,
            vec![protected.clone()],
            options,
            output.path(),
        )
        .await;
        assert_failed(&job, tool, PDF_ENCRYPTED);
    }

    assert_eq!(hashes(&fixtures), before, "a PDF fixture changed");
}

#[tokio::test]
async fn image_operations_run_on_the_image_fixtures_and_leave_them_unchanged() {
    let output = tempfile::tempdir().unwrap();
    let photo = fixture("images/photo.heic");
    let transparent = fixture("images/transparent.png");
    let rotated = fixture("images/rotated.jpg");
    let fixtures = [&photo, &transparent, &rotated];
    let before = hashes(&fixtures);

    let all = vec![photo.clone(), transparent.clone(), rotated.clone()];
    // image_compress takes JPEG and PNG only; the other image operations read HEIC too.
    let jpeg_and_png = vec![transparent.clone(), rotated.clone()];
    for (tool, operation, options, paths) in [
        (
            "image_convert",
            Box::new(ImageConvert) as Box<dyn Operation>,
            // WEBP: no fixture is one, so none is skipped as already in that format.
            json!({ "format": "webp" }),
            all.clone(),
        ),
        (
            "image_compress",
            Box::new(ImageCompress),
            json!({}),
            jpeg_and_png.clone(),
        ),
        (
            "image_resize",
            Box::new(ImageResize),
            json!({ "mode": "longest-side", "value": 800 }),
            all.clone(),
        ),
        (
            "images_to_pdf",
            Box::new(ImagesToPdf),
            json!({}),
            all.clone(),
        ),
    ] {
        let queue = queue(vec![operation], &Recorder::default());
        let job = run(&queue, tool, paths, options, output.path()).await;
        assert_done(&job, tool);
    }

    assert_eq!(hashes(&fixtures), before, "an image fixture changed");
}

#[tokio::test]
async fn video_operations_run_on_the_video_fixtures_and_leave_them_unchanged() {
    use_fetched_ffmpeg();
    let output = tempfile::tempdir().unwrap();
    let phone = fixture("video/phone-hevc.mov");
    let hd = fixture("video/1080p.mp4");
    let fixtures = [&phone, &hd];
    let before = hashes(&fixtures);

    let both = vec![phone.clone(), hd.clone()];
    for (tool, operation, options) in [
        (
            "media_convert",
            Box::new(MediaConvert) as Box<dyn Operation>,
            // MKV: the H.264 MP4 fixture converted to MP4 would be skipped as the same format.
            json!({ "format": "mkv" }),
        ),
        (
            "media_extract_audio",
            Box::new(MediaExtractAudio),
            json!({ "format": "mp3" }),
        ),
        (
            "video_compress",
            Box::new(VideoCompress),
            json!({ "preset": "lighter" }),
        ),
    ] {
        let queue = queue(vec![operation], &Recorder::default());
        let job = run(&queue, tool, both.clone(), options, output.path()).await;
        assert_done(&job, tool);
    }

    assert_eq!(hashes(&fixtures), before, "a video fixture changed");
}

#[test]
fn fixtures_folder_holds_every_reference_file() {
    for name in [
        "pdf/normal.pdf",
        "pdf/scanned.pdf",
        "pdf/protected.pdf",
        "pdf/damaged.pdf",
        "images/photo.heic",
        "images/transparent.png",
        "images/rotated.jpg",
        "video/phone-hevc.mov",
        "video/1080p.mp4",
    ] {
        let path = fixture(name);
        assert!(path.is_file(), "{name} is missing from fixtures/");
    }
}
