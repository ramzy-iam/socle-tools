// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

#[allow(dead_code)]
mod common;

use std::f32::consts::TAU;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;
use std::time::Duration;

use common::{Recorder, wait_for_end};
use image::codecs::jpeg::JpegEncoder;
use image::{ExtendedColorType, ImageEncoder};
use serde_json::json;
use socle_engine::job::{ItemState, Job, JobEvent, JobOrigin, JobState, Progress};
use socle_engine::media_convert::MediaConvert;
use socle_engine::operation::FILE_DAMAGED;
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;
use socle_engine::sidecar;
use socle_sidecar::{Pins, Runner};

/// Where `pnpm fetch-deps` places the sidecars.
const BINARIES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../app/src-tauri/binaries");

const WIDTH: u32 = 640;
const HEIGHT: u32 = 360;
const FPS: u32 = 30;
const SAMPLE_RATE: u32 = 48_000;
/// Distinct pictures in a clip; they repeat after that, which is enough motion for an encoder.
const DISTINCT_FRAMES: u32 = 30;

/// The FFmpeg that `pnpm fetch-deps` placed, also used by the tests to make and read videos.
fn fetched_ffmpeg() -> PathBuf {
    let found = fs::read_dir(BINARIES).ok().and_then(|entries| {
        entries
            .filter_map(Result::ok)
            .find(|entry| entry.file_name().to_string_lossy().starts_with("ffmpeg-"))
    });
    let Some(entry) = found else {
        panic!("FFmpeg is not in {BINARIES}: run `pnpm fetch-deps` first");
    };
    entry.path()
}

fn use_fetched_ffmpeg() {
    fetched_ffmpeg();
    sidecar::set_runner(Runner::fetched(
        PathBuf::from(BINARIES),
        Pins::bundled().unwrap(),
    ));
}

/// Runs the fetched FFmpeg directly, for the tests' own files only; returns its standard error.
/// Reading a file without writing one exits with an error, so the status is not checked here.
fn ffmpeg(args: &[&str]) -> String {
    let output = Command::new(fetched_ffmpeg())
        .args(["-hide_banner", "-nostdin", "-n"])
        .args(args)
        .output()
        .unwrap();
    String::from_utf8_lossy(&output.stderr).into_owned()
}

fn riff_chunk(id: &[u8; 4], body: &[u8]) -> Vec<u8> {
    let mut chunk = id.to_vec();
    chunk.extend(u32::try_from(body.len()).unwrap().to_le_bytes());
    chunk.extend(body);
    if body.len() % 2 == 1 {
        chunk.push(0);
    }
    chunk
}

fn riff_list(kind: &[u8; 4], body: &[u8]) -> Vec<u8> {
    riff_chunk(b"LIST", &[kind.as_slice(), body].concat())
}

fn le(values: &[u32]) -> Vec<u8> {
    values
        .iter()
        .flat_map(|value| value.to_le_bytes())
        .collect()
}

/// A bar crossing a gradient, as a JPEG.
fn frame(index: u32) -> Vec<u8> {
    let bar = index * WIDTH / DISTINCT_FRAMES;
    let mut pixels = Vec::with_capacity((WIDTH * HEIGHT * 3) as usize);
    for y in 0..HEIGHT {
        for x in 0..WIDTH {
            let on_bar = x.abs_diff(bar) < 24;
            let shade = if on_bar {
                255
            } else {
                (y * 200 / HEIGHT) as u8
            };
            pixels.extend([shade, (x * 255 / WIDTH) as u8, 128]);
        }
    }
    let mut jpeg = Vec::new();
    JpegEncoder::new_with_quality(&mut jpeg, 80)
        .write_image(&pixels, WIDTH, HEIGHT, ExtendedColorType::Rgb8)
        .unwrap();
    jpeg
}

/// A 440 Hz tone, mono, 16-bit.
fn tone(first_sample: u32, samples: u32) -> Vec<u8> {
    (first_sample..first_sample + samples)
        .flat_map(|sample| {
            let time = sample as f32 / SAMPLE_RATE as f32;
            (((TAU * 440.0 * time).sin() * 0.3 * f32::from(i16::MAX)) as i16).to_le_bytes()
        })
        .collect()
}

/// An AVI of Motion JPEG pictures and PCM sound, the only video our reduced FFmpeg can read that
/// the test can write itself: the build has no test sources (`lavfi`) and no raw video input.
fn seed_avi(path: &Path, seconds: u32) {
    let frames = seconds * FPS;
    let samples_per_frame = SAMPLE_RATE / FPS;
    let pictures: Vec<Vec<u8>> = (0..DISTINCT_FRAMES).map(frame).collect();

    let avih = [
        le(&[1_000_000 / FPS, 0, 0, 0x10, frames, 0, 2, 0, WIDTH, HEIGHT]),
        vec![0; 16],
    ]
    .concat();
    let video_header = [
        b"vidsMJPG".to_vec(),
        le(&[0, 0, 0, 1, FPS, 0, frames, 0, u32::MAX, 0]),
        vec![0; 8],
    ]
    .concat();
    let bitmap = [
        le(&[40, WIDTH, HEIGHT]),
        vec![1, 0, 24, 0],
        b"MJPG".to_vec(),
        le(&[WIDTH * HEIGHT * 3, 0, 0, 0, 0]),
    ]
    .concat();
    let audio_header = [
        b"auds".to_vec(),
        le(&[
            0,
            0,
            0,
            0,
            2,
            SAMPLE_RATE * 2,
            0,
            frames * samples_per_frame,
            0,
        ]),
        le(&[u32::MAX, 2]),
        vec![0; 8],
    ]
    .concat();
    let wave = [
        vec![1, 0, 1, 0],
        le(&[SAMPLE_RATE, SAMPLE_RATE * 2]),
        vec![2, 0, 16, 0],
    ]
    .concat();
    let header = riff_list(
        b"hdrl",
        &[
            riff_chunk(b"avih", &avih),
            riff_list(
                b"strl",
                &[
                    riff_chunk(b"strh", &video_header),
                    riff_chunk(b"strf", &bitmap),
                ]
                .concat(),
            ),
            riff_list(
                b"strl",
                &[
                    riff_chunk(b"strh", &audio_header),
                    riff_chunk(b"strf", &wave),
                ]
                .concat(),
            ),
        ]
        .concat(),
    );

    // Offsets in the index count from the `movi` word.
    let mut movi = b"movi".to_vec();
    let mut index = Vec::new();
    for number in 0..frames {
        let picture = &pictures[(number % DISTINCT_FRAMES) as usize];
        let sound = tone(number * samples_per_frame, samples_per_frame);
        for (id, body) in [(b"00dc", picture), (b"01wb", &sound)] {
            index.extend(id);
            index.extend(le(&[0x10, u32::try_from(movi.len()).unwrap()]));
            index.extend(le(&[u32::try_from(body.len()).unwrap()]));
            movi.extend(riff_chunk(id, body));
        }
    }
    let file = [
        b"AVI ".to_vec(),
        header,
        riff_chunk(b"LIST", &movi),
        riff_chunk(b"idx1", &index),
    ]
    .concat();
    fs::write(path, riff_chunk(b"RIFF", &file)).unwrap();
}

/// A MOV such as a phone records: H.264 and AAC. Our FFmpeg cannot encode HEVC (no x265), so the
/// test source is H.264; the HEVC decoder is in the build and read the same way.
fn phone_mov(folder: &Path, seconds: u32) -> PathBuf {
    let seed = folder.join(".seed.avi");
    seed_avi(&seed, seconds);
    let mov = folder.join("IMG_0001.MOV");
    let stderr = ffmpeg(&[
        "-i",
        seed.to_str().unwrap(),
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-f",
        "mov",
        mov.to_str().unwrap(),
    ]);
    assert!(mov.exists(), "the test video was not made: {stderr}");
    fs::remove_file(seed).unwrap();
    mov
}

/// What FFmpeg says of a file when it opens it.
struct Probe {
    seconds: f64,
    video: Vec<String>,
    audio: Vec<String>,
}

fn probe(path: &Path) -> Probe {
    let stderr = ffmpeg(&["-i", path.to_str().unwrap()]);
    let duration = stderr
        .lines()
        .find_map(|line| line.trim().strip_prefix("Duration: "))
        .and_then(|rest| rest.split(',').next())
        .unwrap_or_else(|| panic!("no duration in {stderr}"));
    let codecs = |kind: &str| -> Vec<String> {
        stderr
            .lines()
            .filter(|line| line.trim_start().starts_with("Stream #"))
            .filter_map(|line| line.split_once(&format!(": {kind}: ")))
            .map(|(_, rest)| rest.split([' ', ',']).next().unwrap().to_owned())
            .collect()
    };
    Probe {
        seconds: seconds(duration),
        video: codecs("Video"),
        audio: codecs("Audio"),
    }
}

/// `HH:MM:SS.ss` in seconds.
fn seconds(duration: &str) -> f64 {
    duration.split(':').fold(0.0, |total, part| {
        total * 60.0 + part.parse::<f64>().unwrap()
    })
}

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

fn output_path(job: &Job) -> &Path {
    assert_eq!(job.state, JobState::Done, "{:?}", job.items[0].state);
    &job.items[0].outputs[0].path
}

fn files_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

#[tokio::test]
async fn a_phone_mov_converted_to_mp4_plays_with_sound_in_sync() {
    let folder = tempfile::tempdir().unwrap();
    let mov = phone_mov(folder.path(), 3);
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
    let mov = phone_mov(folder.path(), 1);

    let targets = [
        ("webm", "vp9", "opus"),
        ("mp4", "h264", "aac"),
        ("mov", "h264", "aac"),
        ("mkv", "h264", "aac"),
        ("avi", "mpeg4", "mp3"),
    ];
    for (format, video, audio) in targets {
        let job = convert(&mov, format).await;

        let output = output_path(&job);
        assert_eq!(
            output,
            folder.path().join(format!("IMG_0001-converted.{format}"))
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
    let mov = phone_mov(folder.path(), 20);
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
                Progress::Unknown => None,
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
