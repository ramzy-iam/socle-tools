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

const ID: &str = "media_convert";

const ACCEPTS: &[FileKind] = &[FileKind::Mp4, FileKind::Mov, FileKind::Mkv, FileKind::Webm];

/// The first picture and the first sound, if any. Subtitles, data tracks (GPS, timecode) and
/// attachments are left out: most target containers refuse them.
const MAP: [&str; 4] = ["-map", "0:v:0", "-map", "0:a:0?"];

/// libx264 refuses odd sizes in 4:2:0, which screen recordings often have: the last row or
/// column is dropped rather than the picture rescaled. 4:2:0 in 8 bits is what every player
/// reads; a phone's 10-bit HDR video would otherwise stay 10-bit.
const PICTURE: [&str; 4] = [
    "-vf",
    "crop=trunc(iw/2)*2:trunc(ih/2)*2",
    "-pix_fmt",
    "yuv420p",
];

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

/// Writes the index at the start of MP4 and MOV, so that a player can start before the end of
/// the file has arrived.
const FASTSTART: [&str; 2] = ["-movflags", "+faststart"];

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
            Self::Mp4 | Self::Mov => &FASTSTART,
            Self::Mkv | Self::Avi | Self::Webm => &[],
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
    MAP.iter()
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
}
