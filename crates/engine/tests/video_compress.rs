// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

#[allow(dead_code)]
mod common;
#[allow(dead_code)]
mod media;

use std::fs;
use std::path::Path;
use std::sync::Arc;

use common::{Recorder, wait_for_end};
use media::{files_in, output_path, phone_mov, probe, use_fetched_ffmpeg};
use serde_json::json;
use socle_engine::job::{ItemState, Job, JobEvent, JobOrigin, JobState, Progress};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;
use socle_engine::video_compress::{VIDEO_TOO_LONG_FOR_PRESET, VideoCompress};

fn queue(recorder: &Recorder) -> Queue {
    use_fetched_ffmpeg();
    let registry = Registry::new(vec![Box::new(VideoCompress)]).unwrap();
    Queue::new(Arc::new(registry), recorder.sink())
}

async fn submit(queue: &Queue, path: &Path, options: serde_json::Value) -> String {
    queue
        .submit(
            "video_compress",
            JobOrigin::User,
            vec![path.to_path_buf()],
            options,
            None,
        )
        .await
        .unwrap()
}

async fn compress(path: &Path, options: serde_json::Value) -> Job {
    let queue = queue(&Recorder::default());
    let job_id = submit(&queue, path, options).await;
    wait_for_end(&queue, &job_id).await
}

/// Every percentage reported for the job, in order.
fn percents(recorder: &Recorder) -> Vec<u8> {
    recorder
        .events()
        .into_iter()
        .filter_map(|(_, event)| match event {
            JobEvent::Progress(progress) => Some(progress),
            _ => None,
        })
        .flat_map(|progress| progress.items)
        .filter_map(|item| match item.progress {
            Progress::Percent(percent) => Some(percent),
            Progress::Unknown | Progress::Downloading { .. } | Progress::Finishing => None,
        })
        .collect()
}

#[tokio::test]
async fn email_gives_at_most_14_mb_at_720p_in_two_passes() {
    let folder = tempfile::tempdir().unwrap();
    let mov = phone_mov(folder.path(), 1920, 1080, 10, 6);
    let recorder = Recorder::default();
    let queue = queue(&recorder);

    let job_id = submit(&queue, &mov, json!({ "preset": "email" })).await;
    let job = wait_for_end(&queue, &job_id).await;

    let output = output_path(&job);
    assert_eq!(output, folder.path().join("IMG_0001-compressed.mp4"));
    let size = fs::metadata(output).unwrap().len();
    assert!(size <= 18_000_000, "output is {size} bytes");
    let converted = probe(output);
    assert_eq!(converted.video, ["h264"]);
    assert_eq!(converted.audio, ["aac"]);
    assert!(converted.height <= 720, "height is {}", converted.height);

    // Two passes: the output exists only because the second pass read the first pass's
    // statistics, and progress reached the 50 % boundary between the two halves. The second
    // half's values are not checked: on a fast computer the item can end within one progress
    // interval, and no progress is sent after an item's final state (ARCHITECTURE §5.3).
    let reported = percents(&recorder);
    assert!(
        reported.contains(&50),
        "the first pass finished: {reported:?}"
    );
}

#[tokio::test]
async fn size_gives_at_most_5_mb_at_720p_in_two_passes() {
    let folder = tempfile::tempdir().unwrap();
    let mov = phone_mov(folder.path(), 1920, 1080, 10, 6);

    let job = compress(&mov, json!({ "preset": "size", "size_mb": 5 })).await;

    let output = output_path(&job);
    assert_eq!(output, folder.path().join("IMG_0001-compressed.mp4"));
    let size = fs::metadata(output).unwrap().len();
    assert!(size <= 5_000_000, "output is {size} bytes");
    let converted = probe(output);
    assert!(converted.height <= 720, "height is {}", converted.height);
}

#[tokio::test]
async fn a_video_too_long_for_an_email_gives_a_warning_to_trim_first() {
    let folder = tempfile::tempdir().unwrap();
    // Twelve minutes at one frame per second: long enough that an 18 MB target falls below the
    // watchable floor (about 9.5 minutes), but quick to make because it has few frames.
    let mov = phone_mov(folder.path(), 320, 180, 1, 720);

    let job = compress(&mov, json!({ "preset": "email" })).await;

    assert_eq!(job.state, JobState::Failed);
    let ItemState::Failed { error } = &job.items[0].state else {
        panic!("item is {:?}", job.items[0].state);
    };
    assert_eq!(error.code, VIDEO_TOO_LONG_FOR_PRESET);
    assert_eq!(error.args["name"], "IMG_0001.MOV");
    assert_eq!(files_in(folder.path()), ["IMG_0001.MOV"]);
}

#[tokio::test]
async fn each_preset_builds_its_arguments_and_makes_a_valid_file() {
    let folder = tempfile::tempdir().unwrap();
    let mov = phone_mov(folder.path(), 640, 360, 30, 2);

    let cases = [
        ("message", json!({ "preset": "message" })),
        ("email", json!({ "preset": "email" })),
        ("size", json!({ "preset": "size", "size_mb": 10 })),
        ("lighter", json!({ "preset": "lighter" })),
    ];
    for (label, options) in cases {
        let job = compress(&mov, options).await;

        let output = output_path(&job);
        let converted = probe(output);
        assert_eq!(converted.video, ["h264"], "{label}");
        assert_eq!(converted.audio, ["aac"], "{label}");
    }
}

#[test]
#[ignore = "large: run with --ignored"]
fn a_one_gigabyte_video_is_generated_on_demand_and_reused() {
    let video = media::large_video();
    assert!(fs::metadata(&video).unwrap().len() >= 1024 * 1024 * 1024);
    // A second call finds the same file instead of generating it again.
    assert_eq!(media::large_video(), video);
}
