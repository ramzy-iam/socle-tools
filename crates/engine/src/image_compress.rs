use std::io::{self, Read, Write};
use std::panic::{self, AssertUnwindSafe};

use image::Rgb;
use imagequant::RGBA;
use mozjpeg::{ColorSpace, Compress};
use oxipng::{BitDepth, ColorType, RawImage};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::operation::{Item, OpError, Operation, Resource, RunFuture, parse_options};
use crate::output::{OutputFile, output_error};
use crate::picture::{
    self, Encoding, Format, IMAGE_ENCODE_FAILED, IMAGE_FORMAT_UNSUPPORTED, Picture,
};
use crate::queue::JOB_FAILED;

const ACCEPTS: &[FileKind] = &[FileKind::Jpeg, FileKind::Png];

/// oxipng's own default; the slower presets spend much more time for a few percent.
const OXIPNG_PRESET: u8 = 2;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum CompressLevel {
    #[default]
    Recommended,
    Strong,
}

impl CompressLevel {
    /// mozjpeg at 80 looks like the original at normal size; 65 shows slight softening on close
    /// inspection, for when size matters more.
    fn jpeg_quality(self) -> f32 {
        match self {
            Self::Recommended => 80.0,
            Self::Strong => 65.0,
        }
    }

    /// The (minimum, target) quality of a lossy PNG palette, from 0 to 100. Below the minimum
    /// the palette would show banding, and the PNG is optimised losslessly instead.
    fn palette_quality(self) -> (u8, u8) {
        match self {
            Self::Recommended => (70, 95),
            Self::Strong => (45, 80),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
// The TypeScript type describes what the interface sends, where every field may be left out.
// `optional = nullable` marks a field optional without wrapping a non-`Option` type in `| null`.
pub struct CompressOptions {
    #[ts(optional = nullable)]
    pub level: CompressLevel,
    /// Lets PNG files lose a few colours (a palette of up to 256) to become much lighter.
    #[ts(optional = nullable)]
    pub lossy_png: bool,
    #[ts(optional = nullable)]
    pub keep_metadata: bool,
}

pub struct ImageCompress;

impl Operation for ImageCompress {
    fn id(&self) -> &'static str {
        "image_compress"
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(CompressOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        parse_options::<CompressOptions>(options).map(drop)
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
            let options: CompressOptions = parse_options(&options)?;
            let format = format_of(item.kind)?;
            let keep_metadata = options.keep_metadata;
            let output = ctx.create_output("compressed", format.extension())?;
            ctx.check_cancelled()?;
            let (path, kind) = (item.path.clone(), item.kind);
            let decoded = tokio::task::spawn_blocking(move || picture::decode(&path, kind))
                .await
                .map_err(stopped)??;
            ctx.report(Progress::Percent(40));
            ctx.check_cancelled()?;
            let compressed =
                tokio::task::spawn_blocking(move || compress(decoded, format, &options))
                    .await
                    .map_err(stopped)??;
            ctx.report(Progress::Percent(90));
            ctx.check_cancelled()?;
            let output = tokio::task::spawn_blocking(move || {
                write_smaller(compressed, &item, output, format, keep_metadata)
            })
            .await
            .map_err(stopped)??;
            ctx.report(Progress::Percent(100));
            Ok(vec![output])
        })
    }
}

fn format_of(kind: FileKind) -> Result<Format, OpError> {
    match kind {
        FileKind::Jpeg => Ok(Format::Jpg),
        FileKind::Png => Ok(Format::Png),
        _ => Err(OpError::new(IMAGE_FORMAT_UNSUPPORTED)),
    }
}

fn compress(
    picture: Picture,
    format: Format,
    options: &CompressOptions,
) -> Result<Vec<u8>, OpError> {
    match format {
        Format::Jpg => jpeg(picture, options),
        Format::Png if options.lossy_png => lossy_png(picture, options),
        Format::Png => lossless_png(picture, options.keep_metadata),
        Format::Webp | Format::Avif | Format::Tiff | Format::Bmp => {
            Err(OpError::new(IMAGE_FORMAT_UNSUPPORTED))
        }
    }
}

/// The decoded pixels are re-encoded, so the orientation is already applied, as in a conversion.
fn jpeg(picture: Picture, options: &CompressOptions) -> Result<Vec<u8>, OpError> {
    let Picture { pixels, icc, exif } = picture;
    let (width, height) = (pixels.width() as usize, pixels.height() as usize);
    let (color_space, bytes) = if pixels.color().has_color() {
        (ColorSpace::JCS_RGB, pixels.to_rgb8().into_raw())
    } else {
        (ColorSpace::JCS_GRAYSCALE, pixels.to_luma8().into_raw())
    };
    let quality = options.level.jpeg_quality();
    // mozjpeg reports a libjpeg error by unwinding: it is caught here so that it fails this
    // picture with its own code (https://docs.rs/mozjpeg/0.10.13/mozjpeg/#panics).
    let encoded = panic::catch_unwind(AssertUnwindSafe(|| -> io::Result<Vec<u8>> {
        let mut compress = Compress::new(color_space);
        compress.set_size(width, height);
        compress.set_quality(quality);
        let mut started = compress.start_compress(Vec::new())?;
        // libjpeg refuses an empty profile.
        if let Some(icc) = icc.as_deref().filter(|icc| !icc.is_empty()) {
            started.write_icc_profile(icc);
        }
        started.write_scanlines(&bytes)?;
        started.finish()
    }));
    let encoded = match encoded {
        Ok(Ok(encoded)) => encoded,
        Ok(Err(error)) => return Err(picture::encode_failed(&error)),
        Err(_) => {
            tracing::warn!("mozjpeg stopped on an error");
            return Err(OpError::new(IMAGE_ENCODE_FAILED));
        }
    };
    picture::add_kept_exif(encoded, exif.as_ref(), Format::Jpg, options.keep_metadata)
}

fn lossless_png(picture: Picture, keep_metadata: bool) -> Result<Vec<u8>, OpError> {
    let encoding = Encoding {
        format: Format::Png,
        // Quality and background do not apply to PNG.
        quality: 100,
        background: Rgb([255, 255, 255]),
        keep_metadata,
    };
    let mut encoded = Vec::new();
    picture::encode(picture, &encoding, &mut encoded)?;
    oxipng::optimize_from_memory(&encoded, &oxipng::Options::from_preset(OXIPNG_PRESET))
        .map_err(|error| picture::encode_failed(&error))
}

fn lossy_png(picture: Picture, options: &CompressOptions) -> Result<Vec<u8>, OpError> {
    let rgba = picture.pixels.to_rgba8();
    let (width, height) = rgba.dimensions();
    let pixels: Vec<RGBA> = rgba
        .pixels()
        .map(|pixel| {
            let [red, green, blue, alpha] = pixel.0;
            RGBA::new(red, green, blue, alpha)
        })
        .collect();
    let mut quantizer = imagequant::new();
    let (minimum, target) = options.level.palette_quality();
    quantizer
        .set_quality(minimum, target)
        .map_err(|error| picture::encode_failed(&error))?;
    let mut image = quantizer
        .new_image(pixels, width as usize, height as usize, 0.0)
        .map_err(|error| picture::encode_failed(&error))?;
    let mut quantized = match quantizer.quantize(&mut image) {
        Ok(quantized) => quantized,
        Err(imagequant::Error::QualityTooLow) => {
            return lossless_png(picture, options.keep_metadata);
        }
        Err(error) => return Err(picture::encode_failed(&error)),
    };
    let (palette, indices) = quantized
        .remapped(&mut image)
        .map_err(|error| picture::encode_failed(&error))?;
    let mut raw = RawImage::new(
        width,
        height,
        ColorType::Indexed { palette },
        BitDepth::Eight,
        indices,
    )
    .map_err(|error| picture::encode_failed(&error))?;
    if let Some(icc) = &picture.icc {
        raw.add_icc_profile(icc);
    }
    let encoded = raw
        .create_optimized_png(&oxipng::Options::from_preset(OXIPNG_PRESET))
        .map_err(|error| picture::encode_failed(&error))?;
    picture::add_kept_exif(
        encoded,
        picture.exif.as_ref(),
        Format::Png,
        options.keep_metadata,
    )
}

/// Writes the compressed picture, or a copy of the original when compressing did not make it
/// smaller. The original is only read; its copy loses the position like any result.
fn write_smaller(
    compressed: Vec<u8>,
    item: &Item,
    mut output: OutputFile,
    format: Format,
    keep_metadata: bool,
) -> Result<OutputFile, OpError> {
    if (compressed.len() as u64) < item.size {
        output
            .write_all(&compressed)
            .map_err(|error| output_error(&error))?;
        return Ok(output);
    }
    let mut original = Vec::new();
    item.open()?
        .read_to_end(&mut original)
        .map_err(|error| output_error(&error))?;
    let copy = if keep_metadata {
        original
    } else {
        picture::without_personal_exif(original, format)?
    };
    output
        .write_all(&copy)
        .map_err(|error| output_error(&error))?;
    output.mark_kept_original();
    Ok(output)
}

fn stopped(error: tokio::task::JoinError) -> OpError {
    tracing::error!(error = %error, "picture work stopped");
    OpError::new(JOB_FAILED)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::operation::OPTIONS_INVALID;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(CompressOptions).to_value();
        let properties = &schema["properties"];

        assert_eq!(properties["level"]["default"], json!("recommended"));
        assert_eq!(properties["lossy_png"]["default"], json!(false));
        assert_eq!(properties["keep_metadata"]["default"], json!(false));
        assert!(schema.get("required").is_none());

        let options: CompressOptions =
            serde_json::from_value(json!({ "level": "strong", "lossy_png": true })).unwrap();
        assert_eq!(
            options,
            CompressOptions {
                level: CompressLevel::Strong,
                lossy_png: true,
                keep_metadata: false,
            }
        );
    }

    #[test]
    fn options_refuse_an_unknown_level_or_field() {
        let check = |options| ImageCompress.check_options(&options).err();

        assert_eq!(
            check(json!({ "level": "extreme" })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            check(json!({ "quality": 50 })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            check(json!({ "lossy_png": "yes" })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(check(json!({})), None);
    }
}
