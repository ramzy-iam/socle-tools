use std::path::Path;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use socle_sidecar::{Invocation, Tool};
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::operation::{
    FILE_DAMAGED, Item, OpError, Operation, Resource, RunFuture, parse_options,
};
use crate::sidecar;

const ID: &str = "media_extract_audio";

const ACCEPTS: &[FileKind] = &[FileKind::Mp4, FileKind::Mov, FileKind::Mkv, FileKind::Webm];

/// The first sound only, and no picture. The stream is required: a video with no sound is
/// refused before the encode, with `no-audio-track`, rather than failing as damaged.
const MAP: [&str; 3] = ["-map", "0:a:0", "-vn"];

/// MP3 as variable bitrate, LAME quality 2.
const MP3: [&str; 4] = ["-c:a", "libmp3lame", "-q:a", "2"];

/// AAC for M4A when the source is not already AAC.
const M4A_AAC: [&str; 4] = ["-c:a", "aac", "-b:a", "192k"];

/// 16-bit PCM for WAV when the source is not already pcm_s16le.
const WAV_PCM: [&str; 2] = ["-c:a", "pcm_s16le"];

/// Copied streams keep their bytes, so the sound is not re-encoded.
const COPY: [&str; 2] = ["-c:a", "copy"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum AudioFormat {
    #[default]
    Mp3,
    M4a,
    Wav,
}

impl AudioFormat {
    fn extension(self) -> &'static str {
        match self {
            Self::Mp3 => "mp3",
            Self::M4a => "m4a",
            Self::Wav => "wav",
        }
    }

    /// Given with `-f`: the reserved output ends in `.part`, from which FFmpeg cannot guess.
    fn muxer(self) -> &'static str {
        match self {
            Self::Mp3 => "mp3",
            Self::M4a => "ipod",
            Self::Wav => "wav",
        }
    }

    fn codecs(self) -> &'static [&'static str] {
        match self {
            Self::Mp3 => &MP3,
            Self::M4a => &M4A_AAC,
            Self::Wav => &WAV_PCM,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
// The TypeScript type describes what the interface sends, where every field may be left out.
pub struct ExtractAudioOptions {
    #[ts(optional = nullable)]
    pub format: AudioFormat,
}

pub struct MediaExtractAudio;

impl Operation for MediaExtractAudio {
    fn id(&self) -> &'static str {
        ID
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(ExtractAudioOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        parse_options::<ExtractAudioOptions>(options).map(drop)
    }

    fn resource(&self) -> Resource {
        Resource::Media
    }

    fn run<'a>(
        &'a self,
        item: Item,
        options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        Box::pin(async move {
            let options: ExtractAudioOptions = parse_options(&options)?;
            // One probe reads FFmpeg's description of the input: whether it has a sound, and the
            // codec of the first one, which decides copy versus re-encode.
            let description = sidecar::describe(ID, &item.path, ctx).await?;
            let copy = match input_audio(&description) {
                InputAudio::Codec(codec) => copy_audio(options.format, &codec),
                InputAudio::Missing => return Err(OpError::new(NO_AUDIO_TRACK).named(&item.path)),
                // FFmpeg printed no stream at all; the encode reports the real reason (damaged).
                InputAudio::Unreadable => false,
            };
            let extracted = ctx.reserve_output("audio", options.format.extension())?;
            let invocation = invocation(&item.path, extracted.path(), options.format, copy);
            // FFmpeg does the work in its own process; this task only reads its progress.
            sidecar::run(ID, invocation, ctx)
                .await
                .map_err(|error| match error.code {
                    FILE_DAMAGED => error.named(&item.path),
                    _ => error,
                })?;
            let output = extracted.written()?;
            ctx.report(Progress::Percent(100));
            Ok(vec![output])
        })
    }
}

/// The input and the output are files of the job, checked by the runner's guard; every other
/// argument is fixed here.
fn invocation(input: &Path, output: &Path, format: AudioFormat, copy: bool) -> Invocation {
    let codecs: &'static [&'static str] = if copy { &COPY } else { format.codecs() };
    MAP.iter()
        .chain(codecs)
        .chain(&["-f", format.muxer()])
        .fold(
            Invocation::new(Tool::Ffmpeg).arg("-i").input(input),
            |invocation, arg| invocation.arg(*arg),
        )
        .output(output)
}

/// What FFmpeg's description of the input says about its first sound.
#[derive(Debug, PartialEq, Eq)]
enum InputAudio {
    /// The codec FFmpeg names the first audio stream with (`aac`, `pcm_s16le`…).
    Codec(String),
    /// A readable input with a picture but no sound.
    Missing,
    /// No stream at all: FFmpeg could not read the input as a video.
    Unreadable,
}

/// Reads the `Stream #` lines of FFmpeg's description and reports the first audio stream.
fn input_audio(description: &str) -> InputAudio {
    let streams: Vec<&str> = description
        .lines()
        .filter(|line| line.trim_start().starts_with("Stream #"))
        .collect();
    if streams.is_empty() {
        return InputAudio::Unreadable;
    }
    match streams
        .iter()
        .find_map(|line| line.split_once(": Audio: "))
        .and_then(|(_, rest)| rest.split([' ', ',']).next())
    {
        Some(codec) => InputAudio::Codec(codec.to_owned()),
        None => InputAudio::Missing,
    }
}

/// Whether the first audio stream can be copied as-is into `format`, rather than re-encoded.
fn copy_audio(format: AudioFormat, codec: &str) -> bool {
    match format {
        AudioFormat::Mp3 => false,
        AudioFormat::M4a => codec == "aac",
        AudioFormat::Wav => codec == "pcm_s16le",
    }
}

/// The code a video without a sound gives: the interface translates it.
pub const NO_AUDIO_TRACK: &str = "no-audio-track";

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::operation::OPTIONS_INVALID;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(ExtractAudioOptions).to_value();

        assert_eq!(schema["properties"]["format"]["default"], json!("mp3"));
        assert!(schema.get("required").is_none());
        let options: ExtractAudioOptions =
            serde_json::from_value(json!({ "format": "wav" })).unwrap();
        assert_eq!(options.format, AudioFormat::Wav);
    }

    #[test]
    fn options_refuse_an_unknown_format_or_field() {
        let check = |options| MediaExtractAudio.check_options(&options).err();

        assert_eq!(
            check(json!({ "format": "flac" })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            check(json!({ "bitrate": 192 })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(check(json!({})), None);
    }

    #[test]
    fn the_first_audio_streams_codec_is_read_from_the_description() {
        let description = "\
Input #0, mov, from 'clip.mov':
  Stream #0:0(und): Video: h264 (High), yuv420p, 640x360
  Stream #0:1(und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, mono, fltp, 96 kb/s
";

        assert_eq!(
            input_audio(description),
            InputAudio::Codec("aac".to_owned())
        );
    }

    #[test]
    fn a_readable_video_without_a_sound_is_reported_missing() {
        let description = "\
Input #0, mov, from 'silent.mov':
  Stream #0:0(und): Video: h264 (High), yuv420p, 640x360
";

        assert_eq!(input_audio(description), InputAudio::Missing);
    }

    #[test]
    fn a_description_without_any_stream_is_unreadable() {
        assert_eq!(
            input_audio("silent.mov: Invalid data\n"),
            InputAudio::Unreadable
        );
    }

    #[test]
    fn copy_happens_only_when_the_format_and_codec_match() {
        assert!(copy_audio(AudioFormat::M4a, "aac"));
        assert!(!copy_audio(AudioFormat::M4a, "opus"));
        assert!(copy_audio(AudioFormat::Wav, "pcm_s16le"));
        assert!(!copy_audio(AudioFormat::Wav, "aac"));
        assert!(!copy_audio(AudioFormat::Mp3, "mp3"));
    }
}
