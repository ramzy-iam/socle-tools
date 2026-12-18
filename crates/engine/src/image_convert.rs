use image::Rgb;
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::operation::{
    Item, OPTIONS_INVALID, OpError, Operation, Resource, RunFuture, SAME_FORMAT, parse_options,
};
pub use crate::picture::Format;
use crate::picture::{self, Encoding};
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

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
// The TypeScript type describes what the interface sends, where every field may be left out.
// `optional = nullable` marks a field optional without wrapping a non-`Option` type in `| null`.
pub struct ConvertOptions {
    #[ts(optional = nullable)]
    pub format: Format,
    #[schemars(range(min = 1, max = 100))]
    #[ts(optional = nullable)]
    pub quality: u8,
    /// What transparent areas become in a JPG or BMP, as `#rrggbb`.
    #[ts(optional = nullable)]
    pub background: String,
    #[ts(optional = nullable)]
    pub keep_metadata: bool,
}

impl Default for ConvertOptions {
    fn default() -> Self {
        Self {
            format: Format::default(),
            quality: 85,
            background: "#ffffff".to_owned(),
            keep_metadata: false,
        }
    }
}

pub struct ImageConvert;

fn encoding(options: &serde_json::Value) -> Result<Encoding, OpError> {
    let options: ConvertOptions = parse_options(options)?;
    if !(1..=100).contains(&options.quality) {
        return Err(OpError::new(OPTIONS_INVALID));
    }
    let background =
        parse_colour(&options.background).ok_or_else(|| OpError::new(OPTIONS_INVALID))?;
    Ok(Encoding {
        format: options.format,
        quality: options.quality,
        background,
        keep_metadata: options.keep_metadata,
    })
}

fn parse_colour(text: &str) -> Option<Rgb<u8>> {
    let hex = text.strip_prefix('#').filter(|hex| hex.len() == 6)?;
    let channel = |at: usize| u8::from_str_radix(hex.get(at..at + 2)?, 16).ok();
    Some(Rgb([channel(0)?, channel(2)?, channel(4)?]))
}

impl Operation for ImageConvert {
    fn id(&self) -> &'static str {
        "image_convert"
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(ConvertOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        encoding(options).map(drop)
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
            let encoding = encoding(&options)?;
            // A source already in the chosen format has nothing to gain: refused before the decode.
            if item.kind == encoding.format.file_kind() {
                return Err(OpError::new(SAME_FORMAT).named(&item.path));
            }
            let mut output = ctx.create_output("converted", encoding.format.extension())?;
            ctx.check_cancelled()?;
            let decoded =
                tokio::task::spawn_blocking(move || picture::decode(&item.path, item.kind))
                    .await
                    .map_err(stopped)??;
            ctx.report(Progress::Percent(50));
            ctx.check_cancelled()?;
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
        let schema = schemars::schema_for!(ConvertOptions).to_value();
        let properties = &schema["properties"];

        assert_eq!(properties["quality"]["default"], json!(85));
        assert_eq!(properties["quality"]["minimum"], json!(1));
        assert_eq!(properties["quality"]["maximum"], json!(100));
        assert_eq!(properties["keep_metadata"]["default"], json!(false));
        assert_eq!(properties["format"]["default"], json!("jpg"));
        assert_eq!(properties["background"]["default"], json!("#ffffff"));
        assert!(schema.get("required").is_none());

        let options: ConvertOptions = serde_json::from_value(json!({ "format": "png" })).unwrap();
        assert_eq!(
            options,
            ConvertOptions {
                format: Format::Png,
                ..ConvertOptions::default()
            }
        );
    }

    #[test]
    fn options_refuse_a_quality_or_a_colour_out_of_range() {
        assert_eq!(
            encoding(&json!({ "quality": 0 })).err(),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            encoding(&json!({ "background": "white" })).err(),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(parse_colour("#ff8000"), Some(Rgb([255, 128, 0])));
    }

    #[test]
    fn each_target_maps_to_the_file_kind_it_refuses_as_the_same_format() {
        let cases = [
            (Format::Jpg, FileKind::Jpeg),
            (Format::Png, FileKind::Png),
            (Format::Webp, FileKind::Webp),
            (Format::Avif, FileKind::Avif),
            (Format::Tiff, FileKind::Tiff),
            (Format::Bmp, FileKind::Bmp),
        ];

        for (format, kind) in cases {
            assert_eq!(format.file_kind(), kind, "{format:?}");
        }
    }
}
