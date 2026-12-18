// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

#[allow(dead_code)]
mod common;
#[allow(dead_code)]
mod media;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use common::{Recorder, wait_for_end};
use media::{ffmpeg, files_in, output_path, seconds, seed_avi, use_fetched_ffmpeg};
use serde_json::json;
use socle_engine::audio_convert::AudioConvert;
use socle_engine::job::{ItemState, Job, JobOrigin, JobState};
use socle_engine::operation::{FILE_DAMAGED, SAME_FORMAT};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;

/// An audio file made from the test's seed AVI with the fetched FFmpeg, in the given codec and
/// muxer: the sources and the fixtures are never committed.
fn audio(folder: &Path, name: &str, codec: &[&str], muxer: &str, seconds_arg: u32) -> PathBuf {
    let seed = folder.join(".seed.avi");
    seed_avi(&seed, 640, 360, 30, seconds_arg);
    let out = folder.join(name);
    // `-vn`: the seed is a video; an audio source keeps its sound only.
    let mut args = vec!["-i", seed.to_str().unwrap(), "-vn"];
    args.extend_from_slice(codec);
    args.extend_from_slice(&["-f", muxer, out.to_str().unwrap()]);
    let stderr = ffmpeg(&args);
    assert!(out.exists(), "the test audio was not made: {stderr}");
    fs::remove_file(seed).unwrap();
    out
}

/// What FFmpeg says of an audio file when it opens it: its length and the codec of each sound.
struct Probe {
    seconds: f64,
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
    let audio = stderr
        .lines()
        .filter(|line| line.trim_start().starts_with("Stream #"))
        .filter_map(|line| line.split_once(": Audio: "))
        .map(|(_, rest)| AudioStream {
            codec: rest.split([' ', ',']).next().unwrap().to_owned(),
            bitrate_kbps: bitrate_kbps(rest),
        })
        .collect();
    Probe {
        seconds: seconds(duration),
        audio,
    }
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

/// The copy keeps the sound's bits, so the bitrate stays the same to within the ADTS frame
/// headers the container adds or drops (about one kb/s).
fn close_bitrate(left: Option<u64>, right: Option<u64>) {
    let (Some(left), Some(right)) = (left, right) else {
        panic!("missing bitrate: {left:?} vs {right:?}");
    };
    assert!(
        left.abs_diff(right) <= 3,
        "the copied bitrate {left} kb/s differs from the source {right} kb/s"
    );
}

fn queue(recorder: &Recorder) -> Queue {
    use_fetched_ffmpeg();
    let registry = Registry::new(vec![Box::new(AudioConvert)]).unwrap();
    Queue::new(Arc::new(registry), recorder.sink())
}

async fn submit(queue: &Queue, path: &Path, format: &str) -> String {
    queue
        .submit(
            "audio_convert",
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
async fn a_wav_becomes_each_of_the_other_five_targets_with_its_codec_and_length() {
    let folder = tempfile::tempdir().unwrap();
    let wav = audio(folder.path(), "song.wav", &["-c:a", "pcm_s16le"], "wav", 2);
    let source = probe(&wav);
    let original = fs::read(&wav).unwrap();

    let targets: [(&str, &str); 5] = [
        ("mp3", "mp3"),
        ("flac", "flac"),
        ("aac", "aac"),
        ("ogg", "vorbis"),
        ("m4a", "aac"),
    ];
    for (format, codec) in targets {
        let job = convert(&wav, format).await;

        let output = output_path(&job);
        assert_eq!(
            output,
            folder.path().join(format!("song-converted.{format}"))
        );
        let converted = probe(output);
        assert_eq!(converted.audio.len(), 1, "{format}");
        assert_eq!(converted.audio[0].codec, codec, "{format}");
        assert!(
            (converted.seconds - source.seconds).abs() <= 0.1,
            "{format}: {} s for a {} s source",
            converted.seconds,
            source.seconds
        );
    }
    // The original is never opened for writing, so its bytes are unchanged.
    assert_eq!(fs::read(&wav).unwrap(), original);
}

#[tokio::test]
async fn a_lossy_source_becomes_16_bit_pcm_wav() {
    let folder = tempfile::tempdir().unwrap();
    let mp3 = audio(
        folder.path(),
        "song.mp3",
        &["-c:a", "libmp3lame", "-q:a", "2"],
        "mp3",
        2,
    );
    let source = probe(&mp3);

    let job = convert(&mp3, "wav").await;

    let output = output_path(&job);
    assert_eq!(output, folder.path().join("song-converted.wav"));
    let converted = probe(output);
    assert_eq!(converted.audio.len(), 1);
    assert_eq!(converted.audio[0].codec, "pcm_s16le");
    assert!(
        (converted.seconds - source.seconds).abs() <= 0.1,
        "{} s for a {} s source",
        converted.seconds,
        source.seconds
    );
}

#[tokio::test]
async fn an_aac_source_is_copied_into_aac_and_m4a_without_reencoding() {
    let folder = tempfile::tempdir().unwrap();
    // An M4A whose sound is AAC at a known bitrate, and a raw ADTS AAC of the same sound.
    let m4a = audio(
        folder.path(),
        "song.m4a",
        &["-c:a", "aac", "-b:a", "192k"],
        "ipod",
        2,
    );
    let adts = audio(
        folder.path(),
        "song.aac",
        &["-c:a", "aac", "-b:a", "192k"],
        "adts",
        2,
    );

    // AAC source to .aac: the container changes, the sound is copied, so the bitrate stays.
    let to_aac = convert(&m4a, "aac").await;
    let aac_out = probe(output_path(&to_aac));
    assert_eq!(aac_out.audio[0].codec, "aac");
    close_bitrate(
        aac_out.audio[0].bitrate_kbps,
        probe(&m4a).audio[0].bitrate_kbps,
    );

    // AAC source to M4A: same copy, the bitrate stays.
    let to_m4a = convert(&adts, "m4a").await;
    let m4a_out = probe(output_path(&to_m4a));
    assert_eq!(m4a_out.audio[0].codec, "aac");
    close_bitrate(
        m4a_out.audio[0].bitrate_kbps,
        probe(&adts).audio[0].bitrate_kbps,
    );
}

#[tokio::test]
async fn a_file_already_in_the_chosen_format_is_refused() {
    let folder = tempfile::tempdir().unwrap();
    let wav = audio(folder.path(), "song.wav", &["-c:a", "pcm_s16le"], "wav", 1);

    let job = convert(&wav, "wav").await;

    assert_eq!(job.state, JobState::Failed);
    let ItemState::Failed { error } = &job.items[0].state else {
        panic!("item is {:?}", job.items[0].state);
    };
    assert_eq!(error.code, SAME_FORMAT);
    assert_eq!(error.args["name"], "song.wav");
    assert_eq!(files_in(folder.path()), ["song.wav"]);
}

#[tokio::test]
async fn a_damaged_file_gives_file_damaged_and_names_it() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("broken.mp3");
    // An ID3 header with nothing after it: classified as MP3, unreadable by FFmpeg.
    fs::write(&path, b"ID3\x04\0\0\0\0\0\0").unwrap();

    let job = convert(&path, "wav").await;

    assert_eq!(job.state, JobState::Failed);
    let ItemState::Failed { error } = &job.items[0].state else {
        panic!("item is {:?}", job.items[0].state);
    };
    assert_eq!(error.code, FILE_DAMAGED);
    assert_eq!(error.args["name"], "broken.mp3");
    assert_eq!(files_in(folder.path()), ["broken.mp3"]);
}

#[tokio::test]
async fn one_damaged_file_does_not_stop_the_other_files() {
    let folder = tempfile::tempdir().unwrap();
    let good = audio(
        folder.path(),
        "good.mp3",
        &["-c:a", "libmp3lame", "-q:a", "2"],
        "mp3",
        1,
    );
    let broken = folder.path().join("broken.mp3");
    fs::write(&broken, b"ID3\x04\0\0\0\0\0\0").unwrap();

    let queue = queue(&Recorder::default());
    let job_id = queue
        .submit(
            "audio_convert",
            JobOrigin::User,
            vec![good.clone(), broken.clone()],
            json!({ "format": "wav" }),
            None,
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Done);
    assert_eq!(job.skipped, 1);
    assert!(
        matches!(job.items[0].state, ItemState::Done { .. }),
        "{:?}",
        job.items[0].state
    );
    assert_eq!(
        job.items[0].outputs[0].path,
        folder.path().join("good-converted.wav")
    );
    let ItemState::Failed { error } = &job.items[1].state else {
        panic!("item is {:?}", job.items[1].state);
    };
    assert_eq!(error.code, FILE_DAMAGED);
}
