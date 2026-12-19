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
use std::time::Duration;

use common::{Recorder, wait_for_end};
use media::{ffmpeg, files_in, output_path, phone_mov, probe, use_fetched_ffmpeg};
use serde_json::json;
use socle_engine::job::{ItemState, Job, JobEvent, JobOrigin, JobState, Progress};
use socle_engine::media_convert::MediaConvert;
use socle_engine::operation::FILE_DAMAGED;
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;

const WIDTH: u32 = 640;
const HEIGHT: u32 = 360;
const FPS: u32 = 30;

/// When the first picture and the first sound are presented, in seconds, as the demuxer reads
/// them: FFmpeg prints each packet's timestamps with `-debug_ts` while copying the streams.
fn start_times(path: &Path, scratch: &Path) -> (f64, f64) {
    let copy = scratch.join(".start-times.mkv");
    let stderr = ffmpeg(&[
        "-debug_ts",
        "-i",
        path.to_str().unwrap(),
        "-map",
        "0",
        "-c",
        "copy",
        "-f",
        "matroska",
        copy.to_str().unwrap(),
    ]);
    fs::remove_file(copy).unwrap();
    let first = |kind: &str| -> f64 {
        stderr
            .lines()
            .filter(|line| line.contains("demuxer") && line.contains(&format!("type:{kind}")))
            .find_map(|line| {
                line.split_whitespace()
                    .find_map(|field| field.strip_prefix("pkt_pts_time:"))
            })
            .unwrap_or_else(|| panic!("no {kind} packet in {stderr}"))
            .parse()
            .unwrap()
    };
    (first("video"), first("audio"))
}

fn queue(recorder: &Recorder) -> Queue {
    use_fetched_ffmpeg();
    let registry = Registry::new(vec![Box::new(MediaConvert)]).unwrap();
    Queue::new(Arc::new(registry), recorder.sink())
}

async fn submit(queue: &Queue, path: &Path, format: &str) -> String {
    queue
        .submit(
            "media_convert",
            JobOrigin::User,
            vec![path.to_path_buf()],
            json!({ "format": format }),
            None,
        )
        .await
        .unwrap()
}

async fn convert(path: &Path, format: &str) -> Job {
    let queue = queue(&Recorder::default());
    let job_id = submit(&queue, path, format).await;
    wait_for_end(&queue, &job_id).await
}

#[tokio::test]
async fn a_phone_mov_converted_to_mp4_plays_with_sound_in_sync() {
    let folder = tempfile::tempdir().unwrap();
    let mov = phone_mov(folder.path(), WIDTH, HEIGHT, FPS, 3);
    let original = fs::read(&mov).unwrap();
    let source = probe(&mov);

    let job = convert(&mov, "mp4").await;

    let output = output_path(&job);
    assert_eq!(output, folder.path().join("IMG_0001-converted.mp4"));
    let converted = probe(output);
    assert_eq!(converted.video, ["h264"]);
    assert_eq!(converted.audio, ["aac"]);
    assert!(
        (converted.seconds - source.seconds).abs() <= 0.1,
        "{} s for a {} s source",
        converted.seconds,
        source.seconds
    );
    let (video_start, audio_start) = start_times(output, folder.path());
    assert!(
        (video_start - audio_start).abs() <= 0.05,
        "video starts at {video_start} s, audio at {audio_start} s"
    );
    assert_eq!(fs::read(&mov).unwrap(), original);
}

#[tokio::test]
async fn each_target_uses_its_codecs() {
    let folder = tempfile::tempdir().unwrap();
    let mov = phone_mov(folder.path(), WIDTH, HEIGHT, FPS, 1);
    // A second source in another container, so the MOV target is a real conversion: the MOV
    // source would otherwise be refused as already in its format.
    let mp4 = folder.path().join("source.mp4");
    let stderr = ffmpeg(&[
        "-i",
        mov.to_str().unwrap(),
        "-c",
        "copy",
        "-f",
        "mp4",
        mp4.to_str().unwrap(),
    ]);
    assert!(mp4.exists(), "the test source was not made: {stderr}");

    let targets = [
        (&mov, "webm", "vp9", "opus"),
        (&mov, "mp4", "h264", "aac"),
        (&mp4, "mov", "h264", "aac"),
        (&mov, "mkv", "h264", "aac"),
        (&mov, "avi", "mpeg4", "mp3"),
    ];
    for (source, format, video, audio) in targets {
        let job = convert(source, format).await;

        let output = output_path(&job);
        let stem = source.file_stem().unwrap().to_string_lossy();
        assert_eq!(
            output,
            folder.path().join(format!("{stem}-converted.{format}"))
        );
        let converted = probe(output);
        assert_eq!(converted.video, [video], "{format}");
        assert_eq!(converted.audio, [audio], "{format}");
    }
}

// Time left is computed by the interface from these percentages and the job's start (DECISIONS,
// JOB-01): the engine's part is a percentage that grows steadily while the interface stays free.
#[tokio::test]
async fn progress_and_time_left_are_reported_and_cancel_removes_the_partial_file() {
    let folder = tempfile::tempdir().unwrap();
    let mov = phone_mov(folder.path(), WIDTH, HEIGHT, FPS, 20);
    let before = files_in(folder.path());
    let recorder = Recorder::default();
    let queue = queue(&recorder);

    let job_id = submit(&queue, &mov, "webm").await;
    let percents = || -> Vec<u8> {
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
    };
    let started = tokio::time::Instant::now();
    while percents().iter().filter(|percent| **percent > 0).count() < 3 {
        assert!(
            started.elapsed() < Duration::from_secs(120),
            "no progress: {:?}",
            percents()
        );
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    assert!(
        files_in(folder.path()).len() > before.len(),
        "FFmpeg writes its partial file"
    );
    queue.cancel(&job_id).unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    let reported = percents();
    assert!(
        reported.windows(2).all(|pair| pair[0] <= pair[1]),
        "{reported:?}"
    );
    assert!(
        reported.iter().all(|percent| *percent < 100),
        "{reported:?}"
    );
    assert_eq!(job.state, JobState::Cancelled);
    assert_eq!(job.items[0].state, ItemState::Cancelled);
    assert_eq!(files_in(folder.path()), before);
}

#[tokio::test]
async fn a_damaged_video_fails_as_damaged_and_names_the_file() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("broken.mp4");
    // An MP4 header with nothing after it: classified as MP4, unreadable by FFmpeg.
    let mut header = vec![0, 0, 0, 0x18];
    header.extend(b"ftypisom\0\0\x02\0isomiso2");
    header.extend([0; 64]);
    fs::write(&path, &header).unwrap();

    let job = convert(&path, "mp4").await;

    assert_eq!(job.state, JobState::Failed);
    let ItemState::Failed { error } = &job.items[0].state else {
        panic!("item is {:?}", job.items[0].state);
    };
    assert_eq!(error.code, FILE_DAMAGED);
    assert_eq!(error.args["name"], "broken.mp4");
    assert_eq!(files_in(folder.path()), ["broken.mp4"]);
}
