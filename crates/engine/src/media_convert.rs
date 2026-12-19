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

const ID: &str = "media_convert";

const ACCEPTS: &[FileKind] = &[FileKind::Mp4, FileKind::Mov, FileKind::Mkv, FileKind::Webm];

/// libx264 refuses odd sizes in 4:2:0, which screen recordings often have: the last row or
/// column is dropped rather than the picture rescaled. 4:2:0 in 8 bits is what every player
/// reads; a phone's 10-bit HDR video would otherwise stay 10-bit.
const PICTURE: [&str; 4] = ["-vf", media::CROP_EVEN, "-pix_fmt", media::PIX_FMT];

/// H.264 at a quality close to the source's for MP4, MOV and MKV, with AAC sound.
const H264_AAC: [&str; 10] = [
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-c:a", "aac", "-b:a", "192k",
];

/// VP9 in constant quality mode (`-b:v 0`). VP9 is slow to encode: `-cpu-used 4` trades a
/// little size for speed and `-row-mt 1` lets it use every core.
const VP9_OPUS: [&str; 16] = [
    "-c:v",
    "libvpx-vp9",
    "-crf",
    "31",
    "-b:v",
    "0",
    "-deadline",
    "good",
    "-cpu-used",
    "4",
    "-row-mt",
    "1",
    "-c:a",
    "libopus",
    "-b:a",
    "128k",
];

/// MPEG-4 Part 2 tagged XVID, which old players and TVs recognise. Constant-bitrate MP3: a
/// variable bitrate in AVI drifts out of sync in some players.
const MPEG4_MP3: [&str; 10] = [
    "-c:v",
    "mpeg4",
    "-q:v",
    "3",
    "-tag:v",
    "XVID",
    "-c:a",
    "libmp3lame",
    "-b:a",
    "192k",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum VideoFormat {
    #[default]
    Mp4,
    Mov,
    Mkv,
    Avi,
    Webm,
}

impl VideoFormat {
    fn extension(self) -> &'static str {
        match self {
            Self::Mp4 => "mp4",
            Self::Mov => "mov",
            Self::Mkv => "mkv",
            Self::Avi => "avi",
            Self::Webm => "webm",
        }
    }

    /// Given with `-f`: the reserved output ends in `.part`, from which FFmpeg cannot guess.
    fn muxer(self) -> &'static str {
        match self {
            Self::Mp4 => "mp4",
            Self::Mov => "mov",
            Self::Mkv => "matroska",
            Self::Avi => "avi",
            Self::Webm => "webm",
        }
    }

    fn codecs(self) -> &'static [&'static str] {
        match self {
            Self::Mp4 | Self::Mov | Self::Mkv => &H264_AAC,
            Self::Avi => &MPEG4_MP3,
            Self::Webm => &VP9_OPUS,
        }
    }

    fn container_flags(self) -> &'static [&'static str] {
        match self {
            Self::Mp4 | Self::Mov => &media::FASTSTART,
            Self::Mkv | Self::Avi | Self::Webm => &[],
        }
    }

    /// The file kind a source already in this container has; AVI has no input kind, so it is never
    /// refused as the same format.
    fn file_kind(self) -> Option<FileKind> {
        match self {
            Self::Mp4 => Some(FileKind::Mp4),
            Self::Mov => Some(FileKind::Mov),
            Self::Mkv => Some(FileKind::Mkv),
            Self::Avi => None,
            Self::Webm => Some(FileKind::Webm),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
// The TypeScript type describes what the interface sends, where every field may be left out.
pub struct MediaConvertOptions {
    #[ts(optional = nullable)]
    pub format: VideoFormat,
}

pub struct MediaConvert;

impl Operation for MediaConvert {
    fn id(&self) -> &'static str {
        ID
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(MediaConvertOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        parse_options::<MediaConvertOptions>(options).map(drop)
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
            let options: MediaConvertOptions = parse_options(&options)?;
            // One probe reads the codecs: a file whose container and codecs already match the
            // target is refused, so a phone's HEVC MOV still converts to a smaller H.264 MOV.
            let description = sidecar::describe(ID, &item.path, ctx).await?;
            if is_same_format(item.kind, options.format, &description) {
                return Err(OpError::new(SAME_FORMAT).named(&item.path));
            }
            let converted = ctx.reserve_output("converted", options.format.extension())?;
            let invocation = invocation(&item.path, converted.path(), options.format);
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

/// The input and the output are files of the job, checked by the runner's guard; every other
/// argument is fixed here. FFmpeg keeps the input's timestamps, so sound stays in sync, and turns
/// the picture as the input's rotation says.
fn invocation(input: &Path, output: &Path, format: VideoFormat) -> Invocation {
    media::MAP
        .iter()
        .chain(&PICTURE)
        .chain(format.codecs())
        .chain(format.container_flags())
        .chain(&["-f", format.muxer()])
        .fold(
            Invocation::new(Tool::Ffmpeg).arg("-i").input(input),
            |invocation, arg| invocation.arg(*arg),
        )
        .output(output)
}

/// Whether the input is already in the target's container with the target's codecs: re-encoding
/// would not change anything useful. Decided from the container (`kind`) and FFmpeg's description,
/// never from the extension alone, so a phone's HEVC MOV is still converted to a smaller H.264 MOV.
fn is_same_format(kind: FileKind, format: VideoFormat, description: &str) -> bool {
    let (video, audio) = match format {
        VideoFormat::Mp4 | VideoFormat::Mov | VideoFormat::Mkv => ("h264", "aac"),
        VideoFormat::Webm => ("vp9", "opus"),
        // There is no AVI input kind, so an AVI target can never be refused here.
        VideoFormat::Avi => return false,
    };
    let streams = media::streams(description);
    format.file_kind() == Some(kind)
        && streams.video.as_deref() == Some(video)
        && streams.audio.as_deref() == Some(audio)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::operation::OPTIONS_INVALID;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(MediaConvertOptions).to_value();

        assert_eq!(schema["properties"]["format"]["default"], json!("mp4"));
        assert!(schema.get("required").is_none());
        let options: MediaConvertOptions =
            serde_json::from_value(json!({ "format": "webm" })).unwrap();
        assert_eq!(options.format, VideoFormat::Webm);
    }

    #[test]
    fn options_refuse_an_unknown_format_or_field() {
        let check = |options| MediaConvert.check_options(&options).err();

        assert_eq!(
            check(json!({ "format": "gif" })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            check(json!({ "crf": 18 })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(check(json!({})), None);
    }

    fn mov_description(video: &str, audio: &str) -> String {
        format!(
            "Input #0, mov, from 'clip.mov':\n  Stream #0:0(und): Video: {video}, yuv420p, 640x360\n  Stream #0:1(und): Audio: {audio} (LC), 48000 Hz, stereo\n"
        )
    }

    #[test]
    fn a_mov_already_in_h264_and_aac_is_the_same_format_but_hevc_is_not() {
        // A MOV already carrying the target's H.264 and AAC is refused.
        assert!(is_same_format(
            FileKind::Mov,
            VideoFormat::Mov,
            &mov_description("h264", "aac")
        ));
        // A phone's HEVC MOV still converts to a smaller H.264 MOV.
        assert!(!is_same_format(
            FileKind::Mov,
            VideoFormat::Mov,
            &mov_description("hevc", "aac")
        ));
        // The same H.264 MOV converted to another container is a real conversion.
        assert!(!is_same_format(
            FileKind::Mov,
            VideoFormat::Mp4,
            &mov_description("h264", "aac")
        ));
    }

    #[test]
    fn a_webm_with_vp9_and_opus_is_the_same_format_only_for_webm() {
        let description = "\
Input #0, matroska,webm, from 'clip.webm':
  Stream #0:0: Video: vp9, yuv420p, 640x360
  Stream #0:1: Audio: opus, 48000 Hz, stereo
";
        assert!(is_same_format(
            FileKind::Webm,
            VideoFormat::Webm,
            description
        ));
        assert!(!is_same_format(
            FileKind::Webm,
            VideoFormat::Mp4,
            description
        ));
    }

    #[test]
    fn an_avi_target_is_never_refused_as_the_same_format() {
        assert!(!is_same_format(
            FileKind::Mp4,
            VideoFormat::Avi,
            &mov_description("h264", "aac")
        ));
    }
}
