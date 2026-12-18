use std::path::Path;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use socle_sidecar::{Invocation, Tool};
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::media;
use crate::operation::{
    FILE_DAMAGED, Item, OpError, Operation, Resource, RunFuture, SAME_FORMAT, parse_options,
};
use crate::sidecar;

const ID: &str = "audio_convert";

const ACCEPTS: &[FileKind] = &[
    FileKind::Mp3,
    FileKind::Wav,
    FileKind::Flac,
    FileKind::Aac,
    FileKind::Ogg,
    FileKind::M4a,
];

/// The first sound only, no picture, and the file's own metadata carried over where the target
/// can hold it.
const MAP: [&str; 5] = ["-map", "0:a:0", "-vn", "-map_metadata", "0"];

/// MP3 as variable bitrate, LAME quality 2.
const MP3: [&str; 4] = ["-c:a", "libmp3lame", "-q:a", "2"];

/// AAC at 192 kb/s for both `.aac` (ADTS) and M4A.
const AAC: [&str; 4] = ["-c:a", "aac", "-b:a", "192k"];

/// Vorbis quality 5 for OGG.
const OGG: [&str; 4] = ["-c:a", "libvorbis", "-q:a", "5"];

/// Lossless FLAC.
const FLAC: [&str; 2] = ["-c:a", "flac"];

/// 16-bit PCM for WAV.
const WAV: [&str; 2] = ["-c:a", "pcm_s16le"];

/// Copied streams keep their bytes, so the sound is not re-encoded.
const COPY: [&str; 2] = ["-c:a", "copy"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum AudioTarget {
    #[default]
    Mp3,
    Wav,
    Flac,
    Aac,
    Ogg,
    M4a,
}

impl AudioTarget {
    fn extension(self) -> &'static str {
        match self {
            Self::Mp3 => "mp3",
            Self::Wav => "wav",
            Self::Flac => "flac",
            Self::Aac => "aac",
            Self::Ogg => "ogg",
            Self::M4a => "m4a",
        }
    }

    /// Given with `-f`: the reserved output ends in `.part`, from which FFmpeg cannot guess.
    fn muxer(self) -> &'static str {
        match self {
            Self::Mp3 => "mp3",
            Self::Wav => "wav",
            Self::Flac => "flac",
            Self::Aac => "adts",
            Self::Ogg => "ogg",
            Self::M4a => "ipod",
        }
    }

    fn codecs(self) -> &'static [&'static str] {
        match self {
            Self::Mp3 => &MP3,
            Self::Wav => &WAV,
            Self::Flac => &FLAC,
            Self::Aac | Self::M4a => &AAC,
            Self::Ogg => &OGG,
        }
    }

    /// The file kind a source already in this format has, to be refused before the encode.
    fn file_kind(self) -> FileKind {
        match self {
            Self::Mp3 => FileKind::Mp3,
            Self::Wav => FileKind::Wav,
            Self::Flac => FileKind::Flac,
            Self::Aac => FileKind::Aac,
            Self::Ogg => FileKind::Ogg,
            Self::M4a => FileKind::M4a,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
// The TypeScript type describes what the interface sends, where every field may be left out.
pub struct AudioConvertOptions {
    #[ts(optional = nullable)]
    pub format: AudioTarget,
}

pub struct AudioConvert;

impl Operation for AudioConvert {
    fn id(&self) -> &'static str {
        ID
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(AudioConvertOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        parse_options::<AudioConvertOptions>(options).map(drop)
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
            let options: AudioConvertOptions = parse_options(&options)?;
            // A source already in the target format has nothing to gain: refused before any encode.
            if item.kind == options.format.file_kind() {
                return Err(OpError::new(SAME_FORMAT).named(&item.path));
            }
            // One probe reads FFmpeg's description of the input: the codec of the first sound
            // decides copy versus re-encode.
            let description = sidecar::describe(ID, &item.path, ctx).await?;
            let copy = media::streams(&description)
                .audio
                .map(|codec| copy_audio(options.format, &codec))
                .unwrap_or(false);
            let converted = ctx.reserve_output("converted", options.format.extension())?;
            let invocation = invocation(&item.path, converted.path(), options.format, copy);
            // FFmpeg does the work in its own process; this task only reads its progress.
            sidecar::run(ID, invocation, ctx)
                .await
                .map_err(|error| match error.code {
                    FILE_DAMAGED => error.named(&item.path),
                    _ => error,
                })?;
            let output = converted.written()?;
            ctx.report(Progress::Percent(100));
            Ok(vec![output])
        })
    }
}

/// The fixed arguments between the input and the output, in order: the stream map, the codec,
/// and the muxer named with `-f` (the reserved output ends in `.part`).
fn arguments(format: AudioTarget, copy: bool) -> Vec<&'static str> {
    let codecs: &'static [&'static str] = if copy { &COPY } else { format.codecs() };
    MAP.iter()
        .chain(codecs)
        .chain(&["-f", format.muxer()])
        .copied()
        .collect()
}

/// The input and the output are files of the job, checked by the runner's guard; every other
/// argument is fixed here.
fn invocation(input: &Path, output: &Path, format: AudioTarget, copy: bool) -> Invocation {
    arguments(format, copy)
        .into_iter()
        .fold(
            Invocation::new(Tool::Ffmpeg).arg("-i").input(input),
            |invocation, arg| invocation.arg(arg),
        )
        .output(output)
}

/// Whether the first audio stream can be copied as-is into `format`, rather than re-encoded.
/// Only AAC has a source container that differs from its target: an AAC source becomes AAC or
/// M4A without touching its bytes. Every other match is the same format, refused earlier.
fn copy_audio(format: AudioTarget, codec: &str) -> bool {
    codec == "aac" && matches!(format, AudioTarget::Aac | AudioTarget::M4a)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::operation::OPTIONS_INVALID;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(AudioConvertOptions).to_value();

        assert_eq!(schema["properties"]["format"]["default"], json!("mp3"));
        assert!(schema.get("required").is_none());
        let options: AudioConvertOptions =
            serde_json::from_value(json!({ "format": "flac" })).unwrap();
        assert_eq!(options.format, AudioTarget::Flac);
    }

    #[test]
    fn options_refuse_an_unknown_format_or_field() {
        let check = |options| AudioConvert.check_options(&options).err();

        assert_eq!(
            check(json!({ "format": "aiff" })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            check(json!({ "bitrate": 192 })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(check(json!({})), None);
    }

    #[test]
    fn every_target_maps_its_codec_muxer_and_extension() {
        let cases: [(AudioTarget, &[&str], &str, &str); 6] = [
            (AudioTarget::Mp3, &MP3, "mp3", "mp3"),
            (AudioTarget::Wav, &WAV, "wav", "wav"),
            (AudioTarget::Flac, &FLAC, "flac", "flac"),
            (AudioTarget::Aac, &AAC, "adts", "aac"),
            (AudioTarget::Ogg, &OGG, "ogg", "ogg"),
            (AudioTarget::M4a, &AAC, "ipod", "m4a"),
        ];

        for (format, codecs, muxer, extension) in cases {
            assert_eq!(format.codecs(), codecs, "{format:?}");
            assert_eq!(format.muxer(), muxer, "{format:?}");
            assert_eq!(format.extension(), extension, "{format:?}");
        }
    }

    #[test]
    fn the_invocation_carries_the_map_the_codecs_and_the_muxer() {
        assert_eq!(
            arguments(AudioTarget::Mp3, false),
            [
                "-map",
                "0:a:0",
                "-vn",
                "-map_metadata",
                "0",
                "-c:a",
                "libmp3lame",
                "-q:a",
                "2",
                "-f",
                "mp3",
            ]
        );
        assert_eq!(
            arguments(AudioTarget::Aac, false),
            [
                "-map",
                "0:a:0",
                "-vn",
                "-map_metadata",
                "0",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-f",
                "adts"
            ]
        );
        assert_eq!(
            arguments(AudioTarget::Ogg, false),
            [
                "-map",
                "0:a:0",
                "-vn",
                "-map_metadata",
                "0",
                "-c:a",
                "libvorbis",
                "-q:a",
                "5",
                "-f",
                "ogg"
            ]
        );
        assert_eq!(
            arguments(AudioTarget::Flac, false),
            [
                "-map",
                "0:a:0",
                "-vn",
                "-map_metadata",
                "0",
                "-c:a",
                "flac",
                "-f",
                "flac"
            ]
        );
        assert_eq!(
            arguments(AudioTarget::Wav, false),
            [
                "-map",
                "0:a:0",
                "-vn",
                "-map_metadata",
                "0",
                "-c:a",
                "pcm_s16le",
                "-f",
                "wav"
            ]
        );
        assert_eq!(
            arguments(AudioTarget::M4a, false),
            [
                "-map",
                "0:a:0",
                "-vn",
                "-map_metadata",
                "0",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-f",
                "ipod"
            ]
        );
        // A copy replaces the codec only; the muxer stays.
        assert_eq!(
            arguments(AudioTarget::M4a, true),
            [
                "-map",
                "0:a:0",
                "-vn",
                "-map_metadata",
                "0",
                "-c:a",
                "copy",
                "-f",
                "ipod"
            ]
        );
    }

    #[test]
    fn copy_happens_only_when_an_aac_source_becomes_aac_or_m4a() {
        assert!(copy_audio(AudioTarget::Aac, "aac"));
        assert!(copy_audio(AudioTarget::M4a, "aac"));
        assert!(!copy_audio(AudioTarget::Mp3, "aac"));
        assert!(!copy_audio(AudioTarget::Ogg, "aac"));
        assert!(!copy_audio(AudioTarget::Aac, "opus"));
        assert!(!copy_audio(AudioTarget::M4a, "mp3"));
    }
}
