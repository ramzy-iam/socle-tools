// Helpers shared by the media operation tests (convert, compress): they make and read videos with
// the fetched FFmpeg. Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`;
// in tests a panic is the failure report.
#![allow(clippy::unwrap_used)]

use std::f32::consts::TAU;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use image::codecs::jpeg::JpegEncoder;
use image::{ExtendedColorType, ImageEncoder};
use socle_engine::job::{Job, JobState};
use socle_engine::sidecar;
use socle_sidecar::{Pins, Runner};

/// Where `pnpm fetch-deps` places the sidecars.
pub const BINARIES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../app/src-tauri/binaries");

/// Distinct pictures in a clip; they repeat after that, which is enough motion for an encoder.
const DISTINCT_FRAMES: u32 = 30;

const SAMPLE_RATE: u32 = 48_000;

/// The FFmpeg that `pnpm fetch-deps` placed, also used by the tests to make and read videos.
pub fn fetched_ffmpeg() -> PathBuf {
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

pub fn use_fetched_ffmpeg() {
    fetched_ffmpeg();
    sidecar::set_runner(Runner::fetched(
        PathBuf::from(BINARIES),
        Pins::bundled().unwrap(),
    ));
}

/// Runs the fetched FFmpeg directly, for the tests' own files only; returns its standard error.
/// Reading a file without writing one exits with an error, so the status is not checked here.
pub fn ffmpeg(args: &[&str]) -> String {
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
fn frame(index: u32, width: u32, height: u32) -> Vec<u8> {
    let bar = index * width / DISTINCT_FRAMES;
    let mut pixels = Vec::with_capacity((width * height * 3) as usize);
    for y in 0..height {
        for x in 0..width {
            let on_bar = x.abs_diff(bar) < 24;
            let shade = if on_bar {
                255
            } else {
                (y * 200 / height) as u8
            };
            pixels.extend([shade, (x * 255 / width) as u8, 128]);
        }
    }
    let mut jpeg = Vec::new();
    JpegEncoder::new_with_quality(&mut jpeg, 80)
        .write_image(&pixels, width, height, ExtendedColorType::Rgb8)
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
pub fn seed_avi(path: &Path, width: u32, height: u32, fps: u32, seconds: u32) {
    let frames = seconds * fps;
    let samples_per_frame = SAMPLE_RATE / fps;
    let pictures: Vec<Vec<u8>> = (0..DISTINCT_FRAMES)
        .map(|i| frame(i, width, height))
        .collect();

    let avih = [
        le(&[1_000_000 / fps, 0, 0, 0x10, frames, 0, 2, 0, width, height]),
        vec![0; 16],
    ]
    .concat();
    let video_header = [
        b"vidsMJPG".to_vec(),
        le(&[0, 0, 0, 1, fps, 0, frames, 0, u32::MAX, 0]),
        vec![0; 8],
    ]
    .concat();
    let bitmap = [
        le(&[40, width, height]),
        vec![1, 0, 24, 0],
        b"MJPG".to_vec(),
        le(&[width * height * 3, 0, 0, 0, 0]),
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
pub fn phone_mov(folder: &Path, width: u32, height: u32, fps: u32, seconds: u32) -> PathBuf {
    let seed = folder.join(".seed.avi");
    seed_avi(&seed, width, height, fps, seconds);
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
pub struct Probe {
    pub seconds: f64,
    pub height: u32,
    pub video: Vec<String>,
    pub audio: Vec<String>,
}

pub fn probe(path: &Path) -> Probe {
    let stderr = ffmpeg(&["-i", path.to_str().unwrap()]);
    let duration = stderr
        .lines()
        .find_map(|line| line.trim().strip_prefix("Duration: "))
        .and_then(|rest| rest.split(',').next())
        .unwrap_or_else(|| panic!("no duration in {stderr}"));
    let mut video = Vec::new();
    let mut audio = Vec::new();
    let mut resolution = None;
    for line in stderr
        .lines()
        .filter(|line| line.trim_start().starts_with("Stream #"))
    {
        if let Some((_, rest)) = line.split_once(": Video: ") {
            video.push(rest.split([' ', ',']).next().unwrap().to_owned());
            if resolution.is_none() {
                resolution = parse_resolution(rest);
            }
        } else if let Some((_, rest)) = line.split_once(": Audio: ") {
            audio.push(rest.split([' ', ',']).next().unwrap().to_owned());
        }
    }
    let (_, height) = resolution.unwrap_or_else(|| panic!("no video resolution in {stderr}"));
    Probe {
        seconds: seconds(duration),
        height,
        video,
        audio,
    }
}

/// The first `WxH` of a video stream line, e.g. `1920x1080`.
fn parse_resolution(rest: &str) -> Option<(u32, u32)> {
    rest.split(", ").find_map(|token| {
        let dimensions = token.split_whitespace().next()?;
        let (width, height) = dimensions.split_once('x')?;
        Some((width.parse().ok()?, height.parse().ok()?))
    })
}

/// `HH:MM:SS.ss` in seconds.
pub fn seconds(duration: &str) -> f64 {
    duration.split(':').fold(0.0, |total, part| {
        total * 60.0 + part.parse::<f64>().unwrap()
    })
}

pub fn output_path(job: &Job) -> &Path {
    assert_eq!(job.state, JobState::Done, "{:?}", job.items[0].state);
    &job.items[0].outputs[0].path
}

pub fn files_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

/// The folder large cases are generated in, under the target directory (never committed).
const LARGE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/large-fixtures");

/// A video of about 1 GB, generated on demand under the target directory and reused when already
/// there, so a large case is never committed (FND-15). The seed AVI is scaled up from the
/// phone-sized clips the other tests make.
pub fn large_video() -> PathBuf {
    let path = PathBuf::from(LARGE).join("1gb.avi");
    if path.exists() {
        return path;
    }
    fs::create_dir_all(LARGE).unwrap();
    seed_avi(&path, 1920, 1080, 30, 500);
    path
}
