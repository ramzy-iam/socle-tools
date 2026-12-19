use std::path::Path;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use socle_sidecar::{Invocation, Tool};
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::media::presets::{self, VideoPreset};
use crate::media::{FASTSTART, MAP, PIX_FMT};
use crate::operation::{
    FILE_DAMAGED, Item, OPTIONS_INVALID, OpError, Operation, Resource, RunFuture, parse_options,
};
use crate::output::output_error;
use crate::sidecar;

const ID: &str = "video_compress";

/// A video too long to reach its target size at watchable quality: the user should trim it first
/// (MEDIA-05) or choose Lighter, same resolution.
pub const VIDEO_TOO_LONG_FOR_PRESET: &str = "video-too-long-for-preset";

const ACCEPTS: &[FileKind] = &[FileKind::Mp4, FileKind::Mov, FileKind::Mkv, FileKind::Webm];

/// The target size of the `size` preset when the user leaves the field untouched.
const DEFAULT_SIZE_MB: u32 = 10;
/// The largest size a user may type, matching the interface's field.
const MAX_SIZE_MB: u32 = 4_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
// The TypeScript type describes what the interface sends, where every field may be left out.
pub struct VideoCompressOptions {
    #[ts(optional = nullable)]
    pub preset: VideoPreset,
    /// The target size in decimal megabytes, read only by the `size` preset.
    #[schemars(range(min = 1, max = 4000))]
    #[ts(optional = nullable)]
    pub size_mb: u32,
}

impl Default for VideoCompressOptions {
    fn default() -> Self {
        Self {
            preset: VideoPreset::default(),
            size_mb: DEFAULT_SIZE_MB,
        }
    }
}

pub struct VideoCompress;

fn validated(options: &serde_json::Value) -> Result<VideoCompressOptions, OpError> {
    let options: VideoCompressOptions = parse_options(options)?;
    if !(1..=MAX_SIZE_MB).contains(&options.size_mb) {
        return Err(OpError::new(OPTIONS_INVALID));
    }
    Ok(options)
}

impl Operation for VideoCompress {
    fn id(&self) -> &'static str {
        ID
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(VideoCompressOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        validated(options).map(drop)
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
            let options = validated(&options)?;
            let preset = options.preset;

            let bitrate = match preset.target_bytes(options.size_mb) {
                Some(target) => {
                    // A size target needs the duration to spread the bits over, so it is read
                    // before anything is written.
                    let duration = sidecar::duration(ID, &item.path, ctx)
                        .await
                        .map_err(|error| named(error, &item.path))?
                        .ok_or_else(|| named(OpError::new(FILE_DAMAGED), &item.path))?;
                    let bitrate = presets::size_bitrate(preset, target, duration)
                        .ok_or_else(|| OpError::new(VIDEO_TOO_LONG_FOR_PRESET).named(&item.path))?;
                    Some(bitrate)
                }
                None => None,
            };

            let compressed = ctx.reserve_output("compressed", "mp4")?;
            match bitrate {
                Some(bitrate) => {
                    two_passes(preset, bitrate, &item.path, compressed.path(), ctx).await?;
                }
                None => {
                    let invocation =
                        invocation(&item.path, compressed.path(), preset, 0, Pass::Single);
                    sidecar::run(ID, invocation, ctx)
                        .await
                        .map_err(|error| named(error, &item.path))?;
                }
            }

            let output = compressed.written()?;
            ctx.report(Progress::Percent(100));
            Ok(vec![output])
        })
    }
}

/// Names the file an error is about, like every video operation does for a damaged input.
fn named(error: OpError, path: &Path) -> OpError {
    match error.code {
        FILE_DAMAGED => error.named(path),
        _ => error,
    }
}

/// Which run of a preset this invocation is: the one pass of the quality-based presets, or one
/// of the two passes of a size-targeting preset.
enum Pass<'a> {
    Single,
    First(&'a Path),
    Second(&'a Path),
}

/// The arguments of one pass, in order, after the input: mapping, picture, codec, sound and
/// container. The first pass of a two-pass preset writes no sound and its picture next to its
/// statistics, in the folder removed after both passes; the second pass reads those statistics.
/// The null device cannot take that picture: FFmpeg is always run with `-n`, which refuses
/// `/dev/null` because it exists, and this build has no `null` output format.
fn invocation(
    input: &Path,
    output: &Path,
    preset: VideoPreset,
    video_bitrate: u32,
    pass: Pass<'_>,
) -> Invocation {
    let mut invocation = Invocation::new(Tool::Ffmpeg).arg("-i").input(input);
    for argument in MAP {
        invocation = invocation.arg(argument);
    }
    invocation = invocation
        .arg("-vf")
        .arg(preset.filter())
        .arg("-pix_fmt")
        .arg(PIX_FMT);
    for argument in preset.video_arguments(video_bitrate) {
        invocation = invocation.arg(argument);
    }
    match pass {
        Pass::Single => with_sound(invocation, preset)
            .arg("-f")
            .arg("mp4")
            .output(output),
        Pass::First(passlog) => invocation
            .arg("-pass")
            .arg("1")
            .arg("-passlogfile")
            .path_arg(passlog)
            .arg("-an")
            .arg("-f")
            .arg("mp4")
            .output(passlog.with_extension("mp4")),
        Pass::Second(passlog) => with_sound(invocation, preset)
            .arg("-pass")
            .arg("2")
            .arg("-passlogfile")
            .path_arg(passlog)
            .arg("-f")
            .arg("mp4")
            .output(output),
    }
}

/// AAC at the preset's bitrate and the MP4 index at the start, shared by every output that is
/// kept.
fn with_sound(invocation: Invocation, preset: VideoPreset) -> Invocation {
    let mut invocation = invocation;
    for argument in preset.audio_arguments() {
        invocation = invocation.arg(argument);
    }
    for argument in FASTSTART {
        invocation = invocation.arg(argument);
    }
    invocation
}

/// The two passes of a size-targeting preset. The first pass's statistics go in a fresh folder in
/// the destination, removed when it drops at the end, on failure and on cancel.
async fn two_passes(
    preset: VideoPreset,
    video_bitrate: u32,
    input: &Path,
    output: &Path,
    ctx: &JobContext,
) -> Result<(), OpError> {
    let passlog_dir =
        tempfile::tempdir_in(ctx.destination()).map_err(|error| output_error(&error))?;
    let passlog = passlog_dir.path().join("ffmpeg2pass");

    let first = invocation(input, output, preset, video_bitrate, Pass::First(&passlog));
    sidecar::run_half(ID, first, ctx, 0)
        .await
        .map_err(|error| named(error, input))?;
    ctx.report(Progress::Percent(50));

    let second = invocation(input, output, preset, video_bitrate, Pass::Second(&passlog));
    sidecar::run_half(ID, second, ctx, 50)
        .await
        .map_err(|error| named(error, input))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(VideoCompressOptions).to_value();

        assert_eq!(schema["properties"]["preset"]["default"], json!("message"));
        assert_eq!(schema["properties"]["size_mb"]["default"], json!(10));
        assert_eq!(schema["properties"]["size_mb"]["minimum"], json!(1));
        assert_eq!(schema["properties"]["size_mb"]["maximum"], json!(4000));
        assert!(schema.get("required").is_none());
        let options: VideoCompressOptions =
            serde_json::from_value(json!({ "preset": "email" })).unwrap();
        assert_eq!(options.preset, VideoPreset::Email);
        assert_eq!(options.size_mb, 10);
    }

    #[test]
    fn options_refuse_an_unknown_preset_or_field() {
        let check = |options| VideoCompress.check_options(&options).err();

        assert_eq!(
            check(json!({ "preset": "discord" })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            check(json!({ "preset": "youtube" })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            check(json!({ "crf": 18 })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(check(json!({})), None);
    }

    #[test]
    fn options_refuse_a_size_out_of_range() {
        let check = |options| VideoCompress.check_options(&options).err();

        assert_eq!(
            check(json!({ "size_mb": 0 })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            check(json!({ "size_mb": 4001 })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(check(json!({ "size_mb": 25 })), None);
        assert_eq!(check(json!({ "preset": "size", "size_mb": 10 })), None);
    }
}
