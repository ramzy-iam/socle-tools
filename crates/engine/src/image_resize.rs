use image::Rgb;
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::operation::{
    Item, OPTIONS_INVALID, OpError, Operation, Resource, RunFuture, parse_options,
};
use crate::picture::{self, Encoding, Format};
use crate::queue::JOB_FAILED;

const ACCEPTS: &[FileKind] = &[
    FileKind::Jpeg,
    FileKind::Png,
    FileKind::Webp,
    FileKind::Heic,
    FileKind::Avif,
    FileKind::Gif,
    FileKind::Tiff,
    FileKind::Bmp,
];

const MAX_PIXELS: u32 = 30_000;
const MAX_PERCENT: u32 = 1_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "kebab-case")]
pub enum Mode {
    LongestSide,
    Width,
    Height,
    Percentage,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
// The TypeScript type describes what the interface sends, where every field may be left out.
// `optional = nullable` marks a field optional without wrapping a non-`Option` type in `| null`.
pub struct ResizeOptions {
    #[ts(optional = nullable)]
    pub mode: Mode,
    /// Pixels for the side modes, a percentage for `percentage`.
    #[schemars(range(min = 1, max = 30000))]
    #[ts(optional = nullable)]
    pub value: u32,
    #[ts(optional = nullable)]
    pub do_not_enlarge: bool,
    /// `null` writes the original format; HEIC and GIF are read only and become JPG.
    #[ts(optional = nullable)]
    pub format: Option<Format>,
    #[schemars(range(min = 1, max = 100))]
    #[ts(optional = nullable)]
    pub quality: u8,
}

impl Default for ResizeOptions {
    fn default() -> Self {
        Self {
            mode: Mode::LongestSide,
            value: 1920,
            do_not_enlarge: true,
            format: None,
            quality: 85,
        }
    }
}

pub struct ImageResize;

fn validated(options: &serde_json::Value) -> Result<ResizeOptions, OpError> {
    let options: ResizeOptions = parse_options(options)?;
    if !(1..=100).contains(&options.quality) {
        return Err(OpError::new(OPTIONS_INVALID));
    }
    let max = match options.mode {
        Mode::Percentage => MAX_PERCENT,
        Mode::LongestSide | Mode::Width | Mode::Height => MAX_PIXELS,
    };
    if !(1..=max).contains(&options.value) {
        return Err(OpError::new(OPTIONS_INVALID));
    }
    Ok(options)
}

/// The target size, with the proportions kept. With `do_not_enlarge` on, an image smaller than
/// the target is left at its own size; `width` and `height` of a decoded picture are never zero.
fn target_dimensions((width, height): (u32, u32), options: &ResizeOptions) -> (u32, u32) {
    let scale = match options.mode {
        Mode::LongestSide => f64::from(options.value) / f64::from(width.max(height)),
        Mode::Width => f64::from(options.value) / f64::from(width),
        Mode::Height => f64::from(options.value) / f64::from(height),
        Mode::Percentage => f64::from(options.value) / 100.0,
    };
    if options.do_not_enlarge && scale > 1.0 {
        return (width, height);
    }
    (
        (f64::from(width) * scale).round().max(1.0) as u32,
        (f64::from(height) * scale).round().max(1.0) as u32,
    )
}

fn output_format(kind: FileKind, chosen: Option<Format>) -> Format {
    chosen.unwrap_or(match kind {
        FileKind::Jpeg => Format::Jpg,
        FileKind::Png => Format::Png,
        FileKind::Webp => Format::Webp,
        FileKind::Avif => Format::Avif,
        FileKind::Tiff => Format::Tiff,
        FileKind::Bmp => Format::Bmp,
        // HEIC and GIF have no write format, so they become JPG.
        _ => Format::Jpg,
    })
}

impl Operation for ImageResize {
    fn id(&self) -> &'static str {
        "image_resize"
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(ResizeOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        validated(options).map(drop)
    }

    fn resource(&self) -> Resource {
        Resource::Cpu
    }

    fn run<'a>(
        &'a self,
        item: Item,
        options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        Box::pin(async move {
            let options = validated(&options)?;
            let format = output_format(item.kind, options.format);
            let mut output = ctx.create_output("resized", format.extension())?;
            ctx.check_cancelled()?;
            let decoded =
                tokio::task::spawn_blocking(move || picture::decode(&item.path, item.kind))
                    .await
                    .map_err(stopped)??;
            let (width, height) =
                target_dimensions((decoded.pixels.width(), decoded.pixels.height()), &options);
            ctx.report(Progress::Percent(33));
            ctx.check_cancelled()?;
            let decoded =
                tokio::task::spawn_blocking(move || picture::resize(decoded, width, height))
                    .await
                    .map_err(stopped)??;
            ctx.report(Progress::Percent(66));
            ctx.check_cancelled()?;
            let encoding = Encoding {
                format,
                quality: options.quality,
                background: Rgb([255, 255, 255]),
                keep_metadata: false,
            };
            let output = tokio::task::spawn_blocking(move || {
                picture::encode(decoded, &encoding, &mut output).map(|()| output)
            })
            .await
            .map_err(stopped)??;
            ctx.report(Progress::Percent(100));
            Ok(vec![output])
        })
    }
}

fn stopped(error: tokio::task::JoinError) -> OpError {
    tracing::error!(error = %error, "picture work stopped");
    OpError::new(JOB_FAILED)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(ResizeOptions).to_value();
        let properties = &schema["properties"];

        assert_eq!(properties["mode"]["default"], json!("longest-side"));
        assert_eq!(properties["value"]["default"], json!(1920));
        assert_eq!(properties["value"]["minimum"], json!(1));
        assert_eq!(properties["value"]["maximum"], json!(30000));
        assert_eq!(properties["do_not_enlarge"]["default"], json!(true));
        assert_eq!(properties["format"]["default"], json!(null));
        assert_eq!(properties["quality"]["default"], json!(85));
        assert_eq!(properties["quality"]["minimum"], json!(1));
        assert_eq!(properties["quality"]["maximum"], json!(100));
        assert!(schema.get("required").is_none());

        let options: ResizeOptions =
            serde_json::from_value(json!({ "mode": "percentage", "value": 50 })).unwrap();
        assert_eq!(
            options,
            ResizeOptions {
                mode: Mode::Percentage,
                value: 50,
                ..ResizeOptions::default()
            }
        );
    }

    #[test]
    fn options_refuse_a_value_or_a_quality_out_of_range() {
        assert_eq!(
            validated(&json!({ "value": 0 })).err(),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            validated(&json!({ "quality": 0 })).err(),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            validated(&json!({ "mode": "percentage", "value": 1001 })).err(),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            validated(&json!({ "mode": "width", "value": 30001 })).err(),
            Some(OpError::new(OPTIONS_INVALID))
        );
    }
}
