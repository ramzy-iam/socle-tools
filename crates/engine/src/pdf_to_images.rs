use image::{DynamicImage, Rgb, RgbaImage};
use pdfium_render::prelude::{
    PdfColor, PdfPage, PdfPages, PdfRenderConfig, PdfiumError, PdfiumInternalError,
};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::files::{FILE_UNREADABLE, FileKind};
use crate::job::{JobContext, Progress};
use crate::operation::{
    Item, OPTIONS_INVALID, OpError, Operation, Resource, RunFuture, parse_options,
};
use crate::output::OutputFile;
use crate::pdf::{self, FILE_DAMAGED, PDF_ENCRYPTED};
use crate::pdfium::with_pdfium;
use crate::picture::{
    self, Encoding, Format, IMAGE_ENCODE_FAILED, IMAGE_TOO_LARGE, MAX_DECODED_BYTES, Picture,
};
use crate::queue::JOB_FAILED;

const ACCEPTS: &[FileKind] = &[FileKind::Pdf];
const POINTS_PER_INCH: f32 = 72.0;
const MIN_DPI: u16 = 72;
const MAX_DPI: u16 = 300;
/// PDFium renders four bytes per pixel.
const BYTES_PER_PIXEL: f64 = 4.0;
const WHITE: Rgb<u8> = Rgb([255, 255, 255]);

/// The formats a page can be written in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum PageImageFormat {
    #[default]
    Png,
    Jpg,
    Webp,
}

impl PageImageFormat {
    fn format(self) -> Format {
        match self {
            Self::Png => Format::Png,
            Self::Jpg => Format::Jpg,
            Self::Webp => Format::Webp,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
pub struct PdfToImagesOptions {
    #[ts(optional = nullable)]
    pub format: PageImageFormat,
    /// Pixels per inch of the page.
    #[schemars(range(min = 72, max = 300))]
    #[ts(optional = nullable)]
    pub dpi: u16,
    /// For JPG only: PNG and WEBP are written without loss.
    #[schemars(range(min = 1, max = 100))]
    #[ts(optional = nullable)]
    pub quality: u8,
}

impl Default for PdfToImagesOptions {
    fn default() -> Self {
        Self {
            format: PageImageFormat::default(),
            dpi: 150,
            quality: 85,
        }
    }
}

pub struct PdfToImages;

/// The options struct, with the resolution and quality checked against their ranges.
fn parse(options: &serde_json::Value) -> Result<PdfToImagesOptions, OpError> {
    let options: PdfToImagesOptions = parse_options(options)?;
    if !(MIN_DPI..=MAX_DPI).contains(&options.dpi) || !(1..=100).contains(&options.quality) {
        return Err(OpError::new(OPTIONS_INVALID));
    }
    Ok(options)
}

impl Operation for PdfToImages {
    fn id(&self) -> &'static str {
        "pdf_to_images"
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(PdfToImagesOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        parse(options).map(drop)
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
            let options = parse(&options)?;
            let ctx = ctx.clone();
            tokio::task::spawn_blocking(move || {
                with_pdfium(|pdfium| {
                    let file = item.open()?;
                    let document = pdfium
                        .load_pdf_from_reader(file, None)
                        .map_err(load_error)?;
                    render_pages(&item, document.pages(), &options, &ctx)
                })
            })
            .await
            .map_err(stopped)?
        })
    }
}

/// Writes one picture per page into a new folder named after the file. The folder and every
/// picture in it are removed if a page fails or the job is cancelled.
fn render_pages(
    item: &Item,
    pages: &PdfPages,
    options: &PdfToImagesOptions,
    ctx: &JobContext,
) -> Result<Vec<OutputFile>, OpError> {
    let count = pages.len();
    let Some(width) = u32::try_from(count)
        .ok()
        .filter(|&count| count > 0)
        .map(pdf::digits)
    else {
        tracing::debug!("PDF without pages");
        return Err(OpError::new(FILE_DAMAGED));
    };
    let scale = f32::from(options.dpi) / POINTS_PER_INCH;
    let config = PdfRenderConfig::new()
        .scale_page_by_factor(scale)
        .set_clear_color(PdfColor::WHITE)
        .render_form_data(true)
        .render_annotations(true);
    let encoding = Encoding {
        format: options.format.format(),
        quality: options.quality,
        background: WHITE,
        keep_metadata: false,
    };
    let mut folder = ctx.create_output_folder(&pdf::title(&item.path))?;
    let mut outputs = Vec::new();
    // By index rather than `pages.iter()`, which ends early, without an error, at a page it
    // cannot load.
    for index in 0..count {
        ctx.check_cancelled()?;
        let page = pages.get(index).map_err(|error| {
            tracing::debug!(error = %error, "page not loaded");
            OpError::new(FILE_DAMAGED)
        })?;
        let pixels = render(&page, scale, &config)?;
        let number = index + 1;
        let action = format!("p{number:0width$}");
        let mut output = folder.create_file(&action, encoding.format.extension())?;
        let picture = Picture {
            pixels,
            icc: None,
            exif: None,
        };
        picture::encode(picture, &encoding, &mut output)?;
        outputs.push(output);
        ctx.report(Progress::of(number as usize, count as usize));
    }
    folder.disarm();
    Ok(outputs)
}

/// The page's pixels on white. A page whose picture would take more memory than a decoded
/// picture may is refused before PDFium allocates it.
fn render(page: &PdfPage, scale: f32, config: &PdfRenderConfig) -> Result<DynamicImage, OpError> {
    check_pixel_size(page, scale)?;
    let bitmap = page.render_with_config(config).map_err(|error| {
        tracing::warn!(error = %error, "page not rendered");
        OpError::new(FILE_DAMAGED)
    })?;
    let (width, height) = (bitmap.width(), bitmap.height());
    let rgba = u32::try_from(width)
        .ok()
        .zip(u32::try_from(height).ok())
        .and_then(|(width, height)| RgbaImage::from_raw(width, height, bitmap.as_rgba_bytes()))
        .ok_or_else(|| {
            tracing::warn!(width, height, "rendered page does not match its size");
            OpError::new(IMAGE_ENCODE_FAILED)
        })?;
    Ok(picture::flatten(DynamicImage::ImageRgba8(rgba), WHITE))
}

/// The size is computed as PDFium's renderer does: the page's size in points times the scale,
/// rounded.
fn check_pixel_size(page: &PdfPage, scale: f32) -> Result<(), OpError> {
    let width = (page.width().value * scale).round();
    let height = (page.height().value * scale).round();
    // Also refuses a size that is not a number.
    if !(width >= 1.0 && height >= 1.0) {
        tracing::debug!("page without a usable size");
        return Err(OpError::new(FILE_DAMAGED));
    }
    let bytes = f64::from(width) * f64::from(height) * BYTES_PER_PIXEL;
    if bytes > MAX_DECODED_BYTES as f64 {
        tracing::debug!(width, height, "page too large to render");
        return Err(OpError::new(IMAGE_TOO_LARGE));
    }
    Ok(())
}

/// Logs only the code: PDFium's messages may describe the file's content.
fn load_error(error: PdfiumError) -> OpError {
    let code = match error {
        PdfiumError::PdfiumLibraryInternalError(
            PdfiumInternalError::PasswordError | PdfiumInternalError::SecurityError,
        ) => PDF_ENCRYPTED,
        PdfiumError::PdfiumLibraryInternalError(PdfiumInternalError::FileError) => FILE_UNREADABLE,
        _ => FILE_DAMAGED,
    };
    tracing::debug!(code, "PDF not opened");
    OpError::new(code)
}

fn stopped(error: tokio::task::JoinError) -> OpError {
    tracing::error!(error = %error, "pages to images stopped");
    OpError::new(JOB_FAILED)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(PdfToImagesOptions).to_value();
        let properties = &schema["properties"];

        assert_eq!(properties["format"]["default"], json!("png"));
        assert_eq!(properties["dpi"]["default"], json!(150));
        assert_eq!(properties["dpi"]["minimum"], json!(72));
        assert_eq!(properties["dpi"]["maximum"], json!(300));
        assert_eq!(properties["quality"]["default"], json!(85));
        assert_eq!(properties["quality"]["minimum"], json!(1));
        assert_eq!(properties["quality"]["maximum"], json!(100));
        assert!(schema.get("required").is_none());

        assert_eq!(parse(&json!({})).unwrap(), PdfToImagesOptions::default());
        let jpg = parse(&json!({ "format": "jpg", "dpi": 300, "quality": 40 })).unwrap();
        assert_eq!(
            jpg,
            PdfToImagesOptions {
                format: PageImageFormat::Jpg,
                dpi: 300,
                quality: 40,
            }
        );
    }

    #[test]
    fn options_refuse_a_resolution_or_quality_out_of_range_and_other_formats() {
        for options in [
            json!({ "dpi": 71 }),
            json!({ "dpi": 301 }),
            json!({ "quality": 0 }),
            json!({ "quality": 101 }),
            json!({ "format": "avif" }),
            json!({ "pages": [1] }),
        ] {
            assert_eq!(
                parse(&options).err(),
                Some(OpError::new(OPTIONS_INVALID)),
                "{options}"
            );
        }
    }
}
