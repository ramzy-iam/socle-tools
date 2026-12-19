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

use common::{Recorder, wait_for_end};
use image::codecs::jpeg::JpegEncoder;
use image::{ExtendedColorType, ImageEncoder};
use serde_json::json;
use socle_engine::job::{ItemState, Job, JobOrigin, JobState};
use socle_engine::media_extract_audio::{MediaExtractAudio, NO_AUDIO_TRACK};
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

/// Turns the seed into a MOV named `name`, with the given audio codec; `-an` makes one with no
/// sound at all. Each source gets its own name, so two of them can share a folder.
fn mov(folder: &Path, name: &str, seconds: u32, audio: &[&str]) -> PathBuf {
    let seed = folder.join(".seed.avi");
    seed_avi(&seed, seconds);
    let mov = folder.join(name);
    let mut args = vec![
        "-i",
        seed.to_str().unwrap(),
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
    ];
    args.extend_from_slice(audio);
    args.extend_from_slice(&["-f", "mov", mov.to_str().unwrap()]);
    let stderr = ffmpeg(&args);
    assert!(mov.exists(), "the test video was not made: {stderr}");
    fs::remove_file(seed).unwrap();
    mov
}

/// A MOV such as a phone records: H.264 and AAC at a known bitrate.
fn aac_mov(folder: &Path, seconds: u32) -> PathBuf {
    mov(
        folder,
        "IMG_0001.MOV",
        seconds,
        &["-c:a", "aac", "-b:a", "96k"],
    )
}

/// A MOV whose sound is already PCM s16le, which WAV can copy.
fn pcm_mov(folder: &Path, seconds: u32) -> PathBuf {
    mov(folder, "IMG_0002.MOV", seconds, &["-c:a", "pcm_s16le"])
}

/// A MOV with a picture but no sound.
fn silent_mov(folder: &Path, seconds: u32) -> PathBuf {
    mov(folder, "IMG_0003.MOV", seconds, &["-an"])
}

/// What FFmpeg says of a file when it opens it.
struct Probe {
    seconds: f64,
    video: Vec<String>,
    audio: Vec<AudioStream>,
}

struct AudioStream {
    codec: String,
    bitrate_kbps: Option<u64>,
}

fn probe(path: &Path) -> Probe {
    let stderr = ffmpeg(&["-i", path.to_str().unwrap()]);
    let duration = stderr
        .lines()
        .find_map(|line| line.trim().strip_prefix("Duration: "))
        .and_then(|rest| rest.split(',').next())
        .unwrap_or_else(|| panic!("no duration in {stderr}"));
    let streams: Vec<&str> = stderr
        .lines()
        .filter(|line| line.trim_start().starts_with("Stream #"))
        .collect();
    let codecs = |kind: &str| -> Vec<String> {
        streams
            .iter()
            .filter_map(|line| line.split_once(&format!(": {kind}: ")))
            .map(|(_, rest)| rest.split([' ', ',']).next().unwrap().to_owned())
            .collect()
    };
    Probe {
        seconds: seconds(duration),
        video: codecs("Video"),
        audio: streams
            .iter()
            .filter_map(|line| line.split_once(": Audio: "))
            .map(|(_, rest)| AudioStream {
                codec: rest.split([' ', ',']).next().unwrap().to_owned(),
                bitrate_kbps: bitrate_kbps(rest),
            })
            .collect(),
    }
}

/// `HH:MM:SS.ss` in seconds.
fn seconds(duration: &str) -> f64 {
    duration.split(':').fold(0.0, |total, part| {
        total * 60.0 + part.parse::<f64>().unwrap()
    })
}

/// The `, 128 kb/s` FFmpeg appends to a stream's description, when it reports one.
fn bitrate_kbps(rest: &str) -> Option<u64> {
    rest.split(" kb/s")
        .next()?
        .rsplit([' ', ','])
        .next()?
        .parse()
        .ok()
}

fn queue(recorder: &Recorder) -> Queue {
    use_fetched_ffmpeg();
    let registry = Registry::new(vec![Box::new(MediaExtractAudio)]).unwrap();
    Queue::new(Arc::new(registry), recorder.sink())
}

async fn submit(queue: &Queue, path: &Path, format: &str) -> String {
    queue
        .submit(
            "media_extract_audio",
            JobOrigin::User,
            vec![path.to_path_buf()],
            json!({ "format": format }),
            None,
        )
        .await
        .unwrap()
}

async fn extract(path: &Path, format: &str) -> Job {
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
async fn a_video_becomes_an_mp3_of_the_full_soundtrack() {
    let folder = tempfile::tempdir().unwrap();
    let mov = aac_mov(folder.path(), 3);
    let source = probe(&mov);

    let job = extract(&mov, "mp3").await;

    let output = output_path(&job);
    assert_eq!(output, folder.path().join("IMG_0001-audio.mp3"));
    let converted = probe(output);
    assert_eq!(converted.audio.len(), 1);
    assert_eq!(converted.audio[0].codec, "mp3");
    assert!(
        (converted.seconds - source.seconds).abs() <= 0.1,
        "{} s for a {} s source",
        converted.seconds,
        source.seconds
    );
}

#[tokio::test]
async fn m4a_and_wav_copy_the_audio_when_the_source_allows_it() {
    let folder = tempfile::tempdir().unwrap();
    let aac = aac_mov(folder.path(), 2);
    let pcm = pcm_mov(folder.path(), 2);
    let aac_source = probe(&aac);
    let pcm_source = probe(&pcm);

    // M4A from AAC keeps the same bitstream: the codec and the bitrate are unchanged.
    let m4a_job = extract(&aac, "m4a").await;
    let m4a = probe(output_path(&m4a_job));
    assert_eq!(m4a.audio.len(), 1);
    assert_eq!(m4a.audio[0].codec, "aac");
    assert_eq!(m4a.audio[0].bitrate_kbps, aac_source.audio[0].bitrate_kbps);

    // WAV from PCM copies the stream: the codec stays pcm_s16le.
    let wav_job = extract(&pcm, "wav").await;
    let wav = probe(output_path(&wav_job));
    assert_eq!(wav.audio[0].codec, "pcm_s16le");
    assert_eq!(wav.audio[0].bitrate_kbps, pcm_source.audio[0].bitrate_kbps);

    // WAV from AAC is encoded to pcm_s16le: the codec changes.
    let wav_from_aac_job = extract(&aac, "wav").await;
    let wav_from_aac = probe(output_path(&wav_from_aac_job));
    assert_eq!(wav_from_aac.audio[0].codec, "pcm_s16le");
}

#[tokio::test]
async fn a_video_without_a_sound_gives_the_no_audio_track_error() {
    let folder = tempfile::tempdir().unwrap();
    let silent = silent_mov(folder.path(), 1);
    let source = probe(&silent);
    assert_eq!(source.video.len(), 1, "the source is a video");
    assert!(source.audio.is_empty());

    let job = extract(&silent, "mp3").await;

    assert_eq!(job.state, JobState::Failed);
    let ItemState::Failed { error } = &job.items[0].state else {
        panic!("item is {:?}", job.items[0].state);
    };
    assert_eq!(error.code, NO_AUDIO_TRACK);
    assert_eq!(error.args["name"], "IMG_0003.MOV");
    assert_eq!(files_in(folder.path()), ["IMG_0003.MOV"]);
}
