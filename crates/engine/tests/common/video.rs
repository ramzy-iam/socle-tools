// Videos the media tests make with the FFmpeg `pnpm fetch-deps` placed. MEDIA-01 and MEDIA-03 keep
// their own copies of these helpers for now (DECISIONS, DL-01).

use std::f32::consts::TAU;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use image::codecs::jpeg::JpegEncoder;
use image::{ExtendedColorType, ImageEncoder};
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

pub fn use_fetched_sidecars() {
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
pub fn frame(index: u32) -> Vec<u8> {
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

/// An MP4 such as a site serves: H.264 and AAC, with its index first so that it plays while it
/// downloads.
pub fn mp4(folder: &Path, name: &str, seconds: u32) -> PathBuf {
    let seed = folder.join(".seed.avi");
    seed_avi(&seed, seconds);
    let mp4 = folder.join(name);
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
        "-movflags",
        "+faststart",
        "-f",
        "mp4",
        mp4.to_str().unwrap(),
    ]);
    assert!(mp4.exists(), "the test video was not made: {stderr}");
    fs::remove_file(seed).unwrap();
    mp4
}
