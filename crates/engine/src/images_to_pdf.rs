use std::io::{Cursor, Read};
use std::path::Path;

use image::metadata::Orientation;
use image::{ColorType, ImageDecoder, Rgb};
use lopdf::content::{Content, Operation as PdfOperation};
use lopdf::{Document, Object, ObjectId, Stream, dictionary};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::operation::{
    Item, OPTIONS_INVALID, OpError, Operation, Resource, RunFuture, parse_options,
};
use crate::output::{OutputFile, output_error};
use crate::picture::{self, Encoding, Format, IMAGE_FORMAT_UNSUPPORTED, IMAGE_UNREADABLE};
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

/// A4 page size in points (595.28 x 841.89).
const A4: (f64, f64) = (595.28, 841.89);
/// Letter page size in points (612 x 792).
const LETTER: (f64, f64) = (612.0, 792.0);
/// One pixel of a 96-dpi picture in points: 72 / 96.
const POINTS_PER_PIXEL: f64 = 0.75;
/// Points per millimetre: 72 / 25.4.
const POINTS_PER_MM: f64 = 72.0 / 25.4;
const MAX_MARGIN_MM: u8 = 50;
const JPEG_QUALITY: u8 = 90;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum PageSize {
    #[default]
    A4,
    Letter,
    Fit,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
pub struct ImagesToPdfOptions {
    #[ts(optional = nullable)]
    pub page_size: PageSize,
    #[schemars(range(min = 0, max = 50))]
    #[ts(optional = nullable)]
    pub margin_mm: u8,
}

impl Default for ImagesToPdfOptions {
    fn default() -> Self {
        Self {
            page_size: PageSize::default(),
            margin_mm: 10,
        }
    }
}

pub struct ImagesToPdf;

/// The options struct, with the margin checked against its allowed range.
fn parse(options: &serde_json::Value) -> Result<ImagesToPdfOptions, OpError> {
    let options: ImagesToPdfOptions = parse_options(options)?;
    if options.margin_mm > MAX_MARGIN_MM {
        return Err(OpError::new(OPTIONS_INVALID));
    }
    Ok(options)
}

impl Operation for ImagesToPdf {
    fn id(&self) -> &'static str {
        "images_to_pdf"
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(ImagesToPdfOptions)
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
        self.run_combined(vec![item], options, ctx)
    }

    fn combines_inputs(&self) -> bool {
        true
    }

    fn run_combined<'a>(
        &'a self,
        items: Vec<Item>,
        options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        Box::pin(async move {
            let options = parse(&options)?;
            let output = ctx.create_output("document", "pdf")?;
            let ctx = ctx.clone();
            let output = tokio::task::spawn_blocking(move || build(&items, &options, &ctx, output))
                .await
                .map_err(stopped)??;
            Ok(vec![output])
        })
    }
}

fn build(
    items: &[Item],
    options: &ImagesToPdfOptions,
    ctx: &JobContext,
    mut output: OutputFile,
) -> Result<OutputFile, OpError> {
    let mut document = Document::with_version("1.4");
    let pages_id = document.new_object_id();
    let mut kids = Vec::with_capacity(items.len());
    for (index, item) in items.iter().enumerate() {
        ctx.check_cancelled()?;
        let page = page(&mut document, pages_id, item, options)
            .map_err(|error| named(error, &item.path))?;
        kids.push(Object::Reference(page));
        ctx.report(Progress::Percent(percent(index + 1, items.len())));
    }
    ctx.check_cancelled()?;
    document.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => kids,
            "Count" => items.len() as i64,
        }),
    );
    let catalog_id = document.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    document.trailer.set("Root", catalog_id);
    document
        .save_to(&mut output)
        .map_err(|error| output_error(&error))?;
    Ok(output)
}

/// One image, decoded and encoded as a PDF image XObject, with its upright size in pixels.
struct Embedded {
    stream: Stream,
    width: u32,
    height: u32,
}

fn page(
    document: &mut Document,
    pages_id: ObjectId,
    item: &Item,
    options: &ImagesToPdfOptions,
) -> Result<ObjectId, OpError> {
    let embedded = embed(item)?;
    let image_id = document.add_object(embedded.stream);
    let placement = place(embedded.width, embedded.height, options);
    let content = Content {
        operations: vec![
            PdfOperation::new("q", vec![]),
            PdfOperation::new(
                "cm",
                vec![
                    placement.width.into(),
                    0.into(),
                    0.into(),
                    placement.height.into(),
                    placement.x.into(),
                    placement.y.into(),
                ],
            ),
            PdfOperation::new("Do", vec![Object::Name(b"Im0".to_vec())]),
            PdfOperation::new("Q", vec![]),
        ],
    };
    let content_id = document.add_object(Stream::new(
        dictionary! {},
        content.encode().map_err(pdf_error)?,
    ));
    Ok(document.add_object(dictionary! {
        "Type" => "Page",
        "Parent" => pages_id,
        "MediaBox" => vec![
            0.into(),
            0.into(),
            placement.page_width.into(),
            placement.page_height.into(),
        ],
        "Resources" => dictionary! { "XObject" => dictionary! { "Im0" => image_id } },
        "Contents" => content_id,
    }))
}

/// Decodes one image and encodes it for the PDF: an upright JPEG is embedded as its original
/// bytes, a rotated JPEG and the other lossy kinds are re-encoded as JPEG, lossless kinds become
/// Flate-compressed RGB.
fn embed(item: &Item) -> Result<Embedded, OpError> {
    match item.kind {
        FileKind::Jpeg => embed_jpeg(item),
        FileKind::Heic | FileKind::Avif | FileKind::Webp => {
            let picture = picture::decode(&item.path, item.kind)?;
            let (width, height) = (picture.pixels.width(), picture.pixels.height());
            let mut bytes = Vec::new();
            picture::encode(picture, &jpeg_encoding(), &mut bytes)?;
            Ok(Embedded {
                stream: jpeg_stream(width, height, "DeviceRGB", bytes),
                width,
                height,
            })
        }
        FileKind::Png | FileKind::Bmp | FileKind::Tiff | FileKind::Gif => {
            let picture = picture::decode(&item.path, item.kind)?;
            let pixels = picture::flatten(picture.pixels, Rgb([255, 255, 255]));
            let rgb = pixels.into_rgb8();
            let (width, height) = (rgb.width(), rgb.height());
            let mut stream = Stream::new(
                dictionary! {
                    "Type" => "XObject",
                    "Subtype" => "Image",
                    "Width" => width as i64,
                    "Height" => height as i64,
                    "ColorSpace" => "DeviceRGB",
                    "BitsPerComponent" => 8,
                },
                rgb.into_raw(),
            );
            stream.compress().map_err(pdf_error)?;
            Ok(Embedded {
                stream,
                width,
                height,
            })
        }
        _ => Err(OpError::new(IMAGE_FORMAT_UNSUPPORTED)),
    }
}

/// A JPEG is embedded as its own bytes when its stored pixels are already upright, which keeps
/// the original quality and skips a re-encode; otherwise its pixels are decoded (applying the
/// orientation) and re-encoded as JPEG.
fn embed_jpeg(item: &Item) -> Result<Embedded, OpError> {
    let mut file = item.open()?;
    let mut bytes = Vec::new();
    file.read_to_end(&mut bytes).map_err(|error| {
        tracing::debug!(error = %error, "JPEG not read");
        OpError::new(IMAGE_UNREADABLE)
    })?;
    let header = jpeg_header(&bytes)?;
    if header.needs_rotation || !is_gray_or_rgb(&bytes) {
        let picture = picture::decode(&item.path, item.kind)?;
        let (width, height) = (picture.pixels.width(), picture.pixels.height());
        let mut encoded = Vec::new();
        picture::encode(picture, &jpeg_encoding(), &mut encoded)?;
        Ok(Embedded {
            stream: jpeg_stream(width, height, "DeviceRGB", encoded),
            width,
            height,
        })
    } else {
        let color_space = if header.grayscale {
            "DeviceGray"
        } else {
            "DeviceRGB"
        };
        let bytes = picture::without_personal_exif(bytes, Format::Jpg)?;
        Ok(Embedded {
            stream: jpeg_stream(header.width, header.height, color_space, bytes),
            width: header.width,
            height: header.height,
        })
    }
}

/// A CMYK or YCCK JPEG, from print workflows and some scanners, would show wrong colours if
/// embedded as RGB: only one- and three-component JPEGs keep their own bytes. The `image` decoder
/// reports CMYK files as RGB after converting them, so the frame header is read here.
fn is_gray_or_rgb(bytes: &[u8]) -> bool {
    let mut at = 2;
    while let Some(&[0xFF, marker, high, low]) = bytes.get(at..at + 4) {
        let is_frame = matches!(marker, 0xC0..=0xCF) && !matches!(marker, 0xC4 | 0xC8 | 0xCC);
        if is_frame {
            return matches!(bytes.get(at + 9), Some(1 | 3));
        }
        at += 2 + usize::from(u16::from_be_bytes([high, low]));
    }
    false
}

/// The size and colour space of a JPEG from its header, without decoding its pixels, and whether
/// the EXIF orientation needs a rotation.
struct JpegHeader {
    width: u32,
    height: u32,
    grayscale: bool,
    needs_rotation: bool,
}

fn jpeg_header(bytes: &[u8]) -> Result<JpegHeader, OpError> {
    let reader = image::ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|error| unreadable(&error))?;
    let mut decoder = reader.into_decoder().map_err(|error| unreadable(&error))?;
    let (width, height) = decoder.dimensions();
    let grayscale = matches!(decoder.color_type(), ColorType::L8 | ColorType::La8);
    let orientation = decoder.orientation().unwrap_or_else(|error| {
        tracing::debug!(error = %error, "JPEG orientation not read");
        Orientation::NoTransforms
    });
    Ok(JpegHeader {
        width,
        height,
        grayscale,
        needs_rotation: orientation != Orientation::NoTransforms,
    })
}

fn unreadable(error: &dyn std::fmt::Display) -> OpError {
    tracing::debug!(error = %error, "JPEG header not read");
    OpError::new(IMAGE_UNREADABLE)
}

fn jpeg_stream(width: u32, height: u32, color_space: &'static str, bytes: Vec<u8>) -> Stream {
    Stream::new(
        dictionary! {
            "Type" => "XObject",
            "Subtype" => "Image",
            "Width" => width as i64,
            "Height" => height as i64,
            "ColorSpace" => color_space,
            "BitsPerComponent" => 8,
            "Filter" => "DCTDecode",
        },
        bytes,
    )
}

fn jpeg_encoding() -> Encoding {
    Encoding {
        format: Format::Jpg,
        quality: JPEG_QUALITY,
        background: Rgb([255, 255, 255]),
        keep_metadata: false,
    }
}

/// Where the image sits on its page: the page size and the transform that draws the image, all
/// in points.
struct Placement {
    page_width: f64,
    page_height: f64,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

fn place(image_width: u32, image_height: u32, options: &ImagesToPdfOptions) -> Placement {
    if options.page_size == PageSize::Fit {
        let width = f64::from(image_width) * POINTS_PER_PIXEL;
        let height = f64::from(image_height) * POINTS_PER_PIXEL;
        return Placement {
            page_width: width,
            page_height: height,
            x: 0.0,
            y: 0.0,
            width,
            height,
        };
    }
    let (portrait_w, portrait_h) = if options.page_size == PageSize::A4 {
        A4
    } else {
        LETTER
    };
    let landscape = image_width > image_height;
    let (page_width, page_height) = if landscape {
        (portrait_h, portrait_w)
    } else {
        (portrait_w, portrait_h)
    };
    let margin = f64::from(options.margin_mm) * POINTS_PER_MM;
    let available_width = page_width - 2.0 * margin;
    let available_height = page_height - 2.0 * margin;
    let scale =
        (available_width / f64::from(image_width)).min(available_height / f64::from(image_height));
    let width = f64::from(image_width) * scale;
    let height = f64::from(image_height) * scale;
    let x = margin + (available_width - width) / 2.0;
    let y = margin + (available_height - height) / 2.0;
    Placement {
        page_width,
        page_height,
        x,
        y,
        width,
        height,
    }
}

/// Every item of an images-to-PDF job shares its error, so the error names the file at fault.
fn named(mut error: OpError, path: &Path) -> OpError {
    if let Some(name) = path.file_name() {
        error
            .args
            .insert("name", name.to_string_lossy().into_owned());
    }
    error
}

fn percent(processed: usize, total: usize) -> u8 {
    u8::try_from(processed * 100 / total.max(1)).unwrap_or(100)
}

fn stopped(error: tokio::task::JoinError) -> OpError {
    tracing::error!(error = %error, "images-to-PDF work stopped");
    OpError::new(JOB_FAILED)
}

/// A failure while encoding the content stream or compressing an image; both write to memory, so
/// only the wrapped I/O error can occur.
fn pdf_error(error: lopdf::Error) -> OpError {
    match error {
        lopdf::Error::IO(io) => output_error(&io),
        other => {
            tracing::debug!(error = %other, "PDF not built");
            OpError::new(JOB_FAILED)
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(ImagesToPdfOptions).to_value();
        let properties = &schema["properties"];

        assert_eq!(properties["page_size"]["default"], json!("a4"));
        assert_eq!(properties["margin_mm"]["default"], json!(10));
        assert_eq!(properties["margin_mm"]["minimum"], json!(0));
        assert_eq!(properties["margin_mm"]["maximum"], json!(50));
        assert!(schema.get("required").is_none());

        let options: ImagesToPdfOptions =
            serde_json::from_value(json!({ "page_size": "letter" })).unwrap();
        assert_eq!(
            options,
            ImagesToPdfOptions {
                page_size: PageSize::Letter,
                ..ImagesToPdfOptions::default()
            }
        );
    }

    #[test]
    fn only_a_grey_or_rgb_jpeg_keeps_its_own_bytes() {
        let mut jpeg = Vec::new();
        image::codecs::jpeg::JpegEncoder::new(&mut jpeg)
            .encode(&[200; 4 * 4 * 3], 4, 4, image::ExtendedColorType::Rgb8)
            .unwrap();
        assert!(is_gray_or_rgb(&jpeg));

        let frame = jpeg
            .windows(2)
            .position(|pair| pair == [0xFF, 0xC0])
            .unwrap();
        jpeg[frame + 9] = 4;
        assert!(!is_gray_or_rgb(&jpeg), "a CMYK frame is re-encoded");
        assert!(!is_gray_or_rgb(b"not a jpeg"));
    }

    #[test]
    fn options_refuse_a_margin_over_fifty_and_unknown_fields() {
        assert_eq!(
            parse(&json!({ "margin_mm": 60 })).err(),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert!(parse(&json!({ "pages": "1-3" })).is_err());
        assert!(parse(&json!({ "margin_mm": 0 })).is_ok());
        assert!(parse(&json!({ "margin_mm": 50 })).is_ok());
    }
}
