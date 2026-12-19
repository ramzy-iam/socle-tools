use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;

use image::{DynamicImage, GrayImage, RgbImage};
use lopdf::content::Content;
use lopdf::{Dictionary, Document, Object, ObjectId, Stream};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use socle_sidecar::{Invocation, Tool};
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{JobContext, Progress};
use crate::operation::{Item, NOT_SMALLER, OpError, Operation, Resource, RunFuture, parse_options};
use crate::output::output_error;
use crate::pdf;
use crate::picture::{self, MAX_DECODED_BYTES, Picture};
use crate::queue::JOB_FAILED;
use crate::sidecar;

const ACCEPTS: &[FileKind] = &[FileKind::Pdf];

const ID: &str = "pdf_compress";

/// The long side of an A4 page, in inches: the size assumed for an image whose drawn size on
/// the page is unknown (drawn inside a form, or not drawn at all).
const A4_LONG_SIDE_INCHES: f32 = 11.69;

/// Re-encoding images takes most of the time; qpdf's rewrite the rest, without progress.
const IMAGES_SHARE: usize = 90;

/// The most bytes one page's content may take once decompressed, to find where its images are
/// drawn. A page past it keeps its images at the size cap.
const MAX_PAGE_CONTENT: usize = 64 * 1024 * 1024;

/// Nested `q` deeper than this are not followed: a damaged content stream may never close them.
const MAX_GRAPHICS_DEPTH: usize = 256;

/// qpdf rewrites the file with object streams and every stream recompressed at the highest
/// level. A file qpdf repairs gives warnings (exit code 3), which are not a failure here.
const QPDF_ARGS: [&str; 5] = [
    "--object-streams=generate",
    "--compress-streams=y",
    "--recompress-flate",
    "--compression-level=9",
    "--warning-exit-0",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum PdfCompressLevel {
    Light,
    #[default]
    Recommended,
    Strong,
}

impl PdfCompressLevel {
    /// Images drawn at more than this many pixels per inch are scaled down to it. 150 keeps
    /// scanned text sharp at 100 % zoom; 100 stays readable, 200 is close to a print scan.
    fn dpi(self) -> f32 {
        match self {
            Self::Light => 200.0,
            Self::Recommended => 150.0,
            Self::Strong => 100.0,
        }
    }

    /// The mozjpeg quality the scaled-down images are written at.
    fn jpeg_quality(self) -> f32 {
        match self {
            Self::Light => 85.0,
            Self::Recommended => 75.0,
            Self::Strong => 60.0,
        }
    }

    /// The most pixels on the long side of an image whose drawn size is unknown: an A4 page at
    /// the level's resolution.
    fn longest_side(self) -> f32 {
        A4_LONG_SIDE_INCHES * self.dpi()
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
// The TypeScript type describes what the interface sends, where every field may be left out.
pub struct PdfCompressOptions {
    #[ts(optional = nullable)]
    pub level: PdfCompressLevel,
}

pub struct PdfCompress;

impl Operation for PdfCompress {
    fn id(&self) -> &'static str {
        ID
    }

    fn accepts(&self) -> &'static [FileKind] {
        ACCEPTS
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(PdfCompressOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        parse_options::<PdfCompressOptions>(options).map(drop)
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
            let options: PdfCompressOptions = parse_options(&options)?;
            // Both are hidden names in the destination, deleted when dropped: the first holds the
            // file with its images re-encoded, the second what qpdf makes of it.
            let lighter = ctx.reserve_output("compressed", "pdf")?;
            let rewritten = ctx.reserve_output("compressed", "pdf")?;

            let (original, destination, level) =
                (item.clone(), lighter.path().to_path_buf(), options.level);
            let images_ctx = ctx.clone();
            tokio::task::spawn_blocking(move || {
                write_lighter_images(&original, level, &images_ctx, &destination)
            })
            .await
            .map_err(stopped)??;
            ctx.check_cancelled()?;

            let invocation = QPDF_ARGS
                .into_iter()
                .fold(Invocation::new(Tool::Qpdf), Invocation::arg)
                .input(lighter.path())
                .output(rewritten.path());
            sidecar::run(ID, invocation, ctx).await?;
            drop(lighter);

            let size = fs::metadata(rewritten.path())
                .map_err(|error| output_error(&error))?
                .len();
            if size >= item.size {
                return Err(OpError::new(NOT_SMALLER).named(&item.path));
            }
            let output = rewritten.written()?;
            ctx.report(Progress::Percent(100));
            Ok(vec![output])
        })
    }
}

/// Step 1: loads the original, re-encodes its oversized images and saves the result to
/// `destination`, a fresh path. Checks cancellation between images.
fn write_lighter_images(
    item: &Item,
    level: PdfCompressLevel,
    ctx: &JobContext,
    destination: &Path,
) -> Result<(), OpError> {
    let mut document = pdf::load(item)?;
    pdf::pages_in(&document)?;
    let drawn = drawn_sizes(&document);
    let images = images(&document);
    for (done, id) in images.iter().enumerate() {
        ctx.check_cancelled()?;
        let size = drawn.get(id).copied();
        let lighter = match document.get_object(*id) {
            Ok(Object::Stream(stream)) => lighter_image(&document, stream, level, size),
            _ => None,
        };
        if let Some(lighter) = lighter {
            document.objects.insert(*id, Object::Stream(lighter));
        }
        let percent = (done + 1) * IMAGES_SHARE / images.len();
        ctx.report(Progress::Percent(u8::try_from(percent).unwrap_or(100)));
    }
    ctx.check_cancelled()?;
    save(&mut document, destination)
}

fn save(document: &mut Document, destination: &Path) -> Result<(), OpError> {
    let file = File::create_new(destination).map_err(|error| output_error(&error))?;
    let mut writer = BufWriter::new(file);
    document
        .save_to(&mut writer)
        .map_err(|error| output_error(&error))?;
    writer.flush().map_err(|error| output_error(&error))
}

/// Every image object, except those used as another image's mask: a mask must keep the size
/// its image expects.
fn images(document: &Document) -> Vec<ObjectId> {
    let masks: BTreeSet<ObjectId> = document
        .objects
        .values()
        .filter_map(|object| object.as_stream().ok())
        .flat_map(|stream| [b"SMask".as_slice(), b"Mask"].map(|key| stream.dict.get(key)))
        .filter_map(|mask| mask.and_then(Object::as_reference).ok())
        .collect();
    document
        .objects
        .iter()
        .filter(|(id, object)| !masks.contains(id) && is_image(object))
        .map(|(id, _)| *id)
        .collect()
}

fn is_image(object: &Object) -> bool {
    object.as_stream().is_ok_and(|stream| {
        stream
            .dict
            .get(b"Subtype")
            .and_then(Object::as_name)
            .is_ok_and(|subtype| subtype == b"Image")
    })
}

/// The largest size, in inches, each image is drawn at directly on a page, along the image's
/// own width and height.
fn drawn_sizes(document: &Document) -> BTreeMap<ObjectId, (f32, f32)> {
    let mut sizes = BTreeMap::new();
    for page_id in document.get_pages().into_values() {
        let xobjects = page_xobjects(document, page_id);
        if xobjects.is_empty() {
            continue;
        }
        let Some(content) = page_content(document, page_id) else {
            continue;
        };
        for (name, (width, height)) in drawn_names(&content) {
            let Some(id) = xobjects.get(&name) else {
                continue;
            };
            let size = sizes.entry(*id).or_insert((0.0_f32, 0.0_f32));
            size.0 = size.0.max(width / 72.0);
            size.1 = size.1.max(height / 72.0);
        }
    }
    sizes
}

fn page_content(document: &Document, page_id: ObjectId) -> Option<Content> {
    let bytes = document
        .get_page_content_with_limit(page_id, MAX_PAGE_CONTENT)
        .map_err(|error| tracing::debug!(error = %error, "page content not read"))
        .ok()?;
    Content::decode(&bytes)
        .map_err(|error| tracing::debug!(error = %error, "page content not parsed"))
        .ok()
}

/// The page's XObjects by resource name, its own or inherited from the page tree.
fn page_xobjects(document: &Document, page_id: ObjectId) -> BTreeMap<Vec<u8>, ObjectId> {
    let Some(resources) = pdf::inherited(document, page_id, b"Resources") else {
        return BTreeMap::new();
    };
    let xobjects = resolved_dict(document, &resources)
        .and_then(|resources| resources.get(b"XObject").ok())
        .and_then(|xobjects| resolved_dict(document, xobjects));
    let Some(xobjects) = xobjects else {
        return BTreeMap::new();
    };
    xobjects
        .iter()
        .filter_map(|(name, object)| Some((name.clone(), object.as_reference().ok()?)))
        .collect()
}

fn resolved_dict<'a>(document: &'a Document, object: &'a Object) -> Option<&'a Dictionary> {
    document
        .dereference(object)
        .ok()
        .and_then(|(_, object)| object.as_dict().ok())
}

/// Each XObject drawn by the content, with the size in points the current transformation gives
/// its unit square, along its width and its height.
fn drawn_names(content: &Content) -> Vec<(Vec<u8>, (f32, f32))> {
    let mut drawn = Vec::new();
    let mut matrix = IDENTITY;
    let mut saved = Vec::new();
    for operation in &content.operations {
        match operation.operator.as_str() {
            "q" if saved.len() < MAX_GRAPHICS_DEPTH => saved.push(matrix),
            "Q" => matrix = saved.pop().unwrap_or(IDENTITY),
            "cm" => {
                if let Some(change) = linear_part(&operation.operands) {
                    matrix = multiply(change, matrix);
                }
            }
            "Do" => {
                if let Some(Ok(name)) = operation.operands.first().map(Object::as_name) {
                    let [a, b, c, d] = matrix;
                    drawn.push((name.to_vec(), (a.hypot(b), c.hypot(d))));
                }
            }
            _ => {}
        }
    }
    drawn
}

/// `[a b c d]` of a PDF matrix; the translation does not change sizes.
type Linear = [f32; 4];

const IDENTITY: Linear = [1.0, 0.0, 0.0, 1.0];

fn linear_part(operands: &[Object]) -> Option<Linear> {
    let numbers: Vec<f32> = operands
        .iter()
        .map(Object::as_float)
        .collect::<Result<_, _>>()
        .ok()?;
    match numbers.as_slice() {
        [a, b, c, d, _, _] => Some([*a, *b, *c, *d]),
        _ => None,
    }
}

/// `cm` sets the matrix to `change × current`.
fn multiply(change: Linear, current: Linear) -> Linear {
    let [a, b, c, d] = change;
    let [e, f, g, h] = current;
    [a * e + b * g, a * f + b * h, c * e + d * g, c * f + d * h]
}

/// An image the engine can decode and re-encode faithfully: 8 bits per component, grey or RGB,
/// stored as JPEG or Flate, with no mask. Others (masks, CMYK, JBIG2, JPEG 2000, indexed
/// colours) are left as they are.
struct Source<'a> {
    stream: &'a Stream,
    width: u32,
    height: u32,
    components: u8,
    jpeg: bool,
}

impl<'a> Source<'a> {
    fn read(document: &Document, stream: &'a Stream) -> Option<Self> {
        let dict = &stream.dict;
        let image_mask = dict
            .get(b"ImageMask")
            .and_then(Object::as_bool)
            .unwrap_or(false);
        if image_mask || dict.has(b"SMask") || dict.has(b"Mask") {
            return None;
        }
        if dict
            .get(b"BitsPerComponent")
            .and_then(Object::as_i64)
            .ok()?
            != 8
        {
            return None;
        }
        let side = |key: &[u8]| {
            let value = dict.get(key).and_then(Object::as_i64).ok()?;
            u32::try_from(value).ok().filter(|value| *value > 0)
        };
        let (width, height) = (side(b"Width")?, side(b"Height")?);
        let components = components(document, dict.get(b"ColorSpace").ok()?)?;
        let jpeg = match stream.filters().ok()?.as_slice() {
            [b"DCTDecode"] => true,
            [b"FlateDecode"] => false,
            _ => return None,
        };
        Some(Self {
            stream,
            width,
            height,
            components,
            jpeg,
        })
    }

    fn decoded_bytes(&self) -> u64 {
        u64::from(self.width) * u64::from(self.height) * u64::from(self.components)
    }

    fn decode(&self) -> Option<DynamicImage> {
        let pixels = if self.jpeg {
            picture::decode_jpeg(&self.stream.content)
                .map_err(|error| tracing::debug!(code = error.code, "PDF image not decoded"))
                .ok()?
        } else {
            self.inflate()?
        };
        let components = if pixels.color().has_color() { 3 } else { 1 };
        let matches = pixels.width() == self.width
            && pixels.height() == self.height
            && components == self.components;
        matches.then_some(pixels)
    }

    fn inflate(&self) -> Option<DynamicImage> {
        let expected = usize::try_from(self.decoded_bytes()).ok()?;
        let samples = self
            .stream
            .decompressed_content_with_limit(expected)
            .map_err(|error| tracing::debug!(error = %error, "PDF image not inflated"))
            .ok()?;
        if samples.len() != expected {
            return None;
        }
        match self.components {
            1 => GrayImage::from_raw(self.width, self.height, samples).map(DynamicImage::from),
            _ => RgbImage::from_raw(self.width, self.height, samples).map(DynamicImage::from),
        }
    }
}

/// 1 for grey, 3 for RGB, directly or through an ICC profile; `None` for any other colour space.
fn components(document: &Document, color_space: &Object) -> Option<u8> {
    let (_, color_space) = document.dereference(color_space).ok()?;
    if let Ok(name) = color_space.as_name() {
        return match name {
            b"DeviceGray" => Some(1),
            b"DeviceRGB" => Some(3),
            _ => None,
        };
    }
    let [family, profile] = color_space.as_array().ok()?.as_slice() else {
        return None;
    };
    if family.as_name().ok()? != b"ICCBased" {
        return None;
    }
    let (_, profile) = document.dereference(profile).ok()?;
    let components = profile
        .as_stream()
        .ok()?
        .dict
        .get(b"N")
        .and_then(Object::as_i64);
    u8::try_from(components.ok()?)
        .ok()
        .filter(|components| matches!(components, 1 | 3))
}

/// The image scaled down to the level's resolution and written as a JPEG, when it is larger
/// than that resolution and the new stream is smaller; otherwise `None`, and it stays as it is.
/// A picture that cannot be read is left untouched too: viewers may still show it.
fn lighter_image(
    document: &Document,
    stream: &Stream,
    level: PdfCompressLevel,
    drawn: Option<(f32, f32)>,
) -> Option<Stream> {
    let source = Source::read(document, stream)?;
    let (width, height) = target_size(&source, level, drawn)?;
    if source.decoded_bytes() > MAX_DECODED_BYTES {
        return None;
    }
    let pixels = source.decode()?;
    let resized = picture::resize(
        Picture {
            pixels,
            icc: None,
            exif: None,
        },
        width,
        height,
    )
    .ok()?;
    // The colour space stays in the PDF dictionary, so the JPEG carries no profile of its own.
    let encoded = picture::mozjpeg(&resized.pixels, level.jpeg_quality(), None).ok()?;
    if encoded.len() >= stream.content.len() {
        return None;
    }
    let mut lighter = stream.clone();
    lighter.dict.set("Width", i64::from(width));
    lighter.dict.set("Height", i64::from(height));
    lighter.dict.set("Filter", "DCTDecode");
    lighter.dict.remove(b"DecodeParms");
    lighter.set_content(encoded);
    Some(lighter)
}

/// The size the image needs at the level's resolution, or `None` when it is not larger.
fn target_size(
    source: &Source,
    level: PdfCompressLevel,
    drawn: Option<(f32, f32)>,
) -> Option<(u32, u32)> {
    let (width, height) = (source.width as f32, source.height as f32);
    let scale = match drawn {
        Some((drawn_width, drawn_height)) => {
            let needed_width = drawn_width * level.dpi() / width;
            let needed_height = drawn_height * level.dpi() / height;
            needed_width.max(needed_height)
        }
        None => level.longest_side() / width.max(height),
    };
    if !(scale > 0.0 && scale < 1.0) {
        return None;
    }
    let side = |pixels: f32| ((pixels * scale).round() as u32).max(1);
    Some((side(width), side(height)))
}

fn stopped(error: tokio::task::JoinError) -> OpError {
    tracing::error!(error = %error, "PDF compression stopped");
    OpError::new(JOB_FAILED)
}

#[cfg(test)]
mod tests {
    use lopdf::content::Operation as ContentOperation;
    use lopdf::dictionary;
    use serde_json::json;

    use super::*;
    use crate::operation::OPTIONS_INVALID;

    // The TypeScript half is the test of the same name in `app/src-tauri/src/bindings.rs`.
    #[test]
    fn options_with_defaults_give_one_schema_for_mcp_and_typescript() {
        let schema = schemars::schema_for!(PdfCompressOptions).to_value();

        assert_eq!(
            schema["properties"]["level"]["default"],
            json!("recommended")
        );
        assert!(schema.get("required").is_none());
        let options: PdfCompressOptions =
            serde_json::from_value(json!({ "level": "light" })).unwrap();
        assert_eq!(options.level, PdfCompressLevel::Light);
    }

    #[test]
    fn options_refuse_an_unknown_level_or_field() {
        let check = |options| PdfCompress.check_options(&options).err();

        assert_eq!(
            check(json!({ "level": "extreme" })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            check(json!({ "quality": 50 })),
            Some(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(check(json!({})), None);
    }

    #[test]
    fn a_drawn_size_at_twice_the_level_halves_the_image() {
        let stream = Stream::new(
            dictionary! {
                "Subtype" => "Image",
                "Width" => 3000,
                "Height" => 4000,
                "BitsPerComponent" => 8,
                "ColorSpace" => "DeviceRGB",
                "Filter" => "DCTDecode",
            },
            Vec::new(),
        );
        let source = Source::read(&Document::new(), &stream).unwrap();
        // 3000 x 4000 pixels drawn on 10 x 13.33 inches is 300 dpi.
        let drawn = Some((10.0, 4000.0 / 300.0));

        assert_eq!(
            target_size(&source, PdfCompressLevel::Recommended, drawn),
            Some((1500, 2000))
        );
        assert_eq!(
            target_size(&source, PdfCompressLevel::Recommended, Some((30.0, 40.0))),
            None
        );
        let capped = target_size(&source, PdfCompressLevel::Strong, None).unwrap();
        assert_eq!(capped.1, 1169);
    }

    #[test]
    fn rotated_and_scaled_drawings_give_the_size_along_the_image() {
        let content = Content {
            operations: vec![
                ContentOperation::new("q", vec![]),
                ContentOperation::new(
                    "cm",
                    vec![
                        0.into(),
                        200.into(),
                        (-100).into(),
                        0.into(),
                        0.into(),
                        0.into(),
                    ],
                ),
                ContentOperation::new(
                    "cm",
                    vec![2.into(), 0.into(), 0.into(), 2.into(), 0.into(), 0.into()],
                ),
                ContentOperation::new("Do", vec![Object::Name(b"Im0".to_vec())]),
                ContentOperation::new("Q", vec![]),
                ContentOperation::new("Do", vec![Object::Name(b"Im1".to_vec())]),
            ],
        };

        assert_eq!(
            drawn_names(&content),
            vec![
                (b"Im0".to_vec(), (400.0, 200.0)),
                (b"Im1".to_vec(), (1.0, 1.0))
            ]
        );
    }
}
