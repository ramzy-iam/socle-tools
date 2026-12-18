use std::fs::File;
use std::io::{self, BufReader, Cursor, Write};
use std::panic::{self, AssertUnwindSafe};
use std::path::Path;

use exif::experimental::Writer;
use exif::{Exif, Field, In, Tag, Value};
use fast_image_resize::{FilterType, ResizeAlg, ResizeOptions, Resizer};
use image::codecs::avif::AvifEncoder;
use image::codecs::bmp::BmpEncoder;
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::PngEncoder;
use image::codecs::tiff::TiffEncoder;
use image::codecs::webp::WebPEncoder;
use image::error::{ImageError, LimitErrorKind};
use image::metadata::Orientation;
use image::{
    DynamicImage, ImageDecoder, ImageEncoder, ImageFormat, ImageReader, Limits, Rgb, RgbImage,
    RgbaImage,
};
use img_parts::{Bytes, ImageEXIF};
use libheif_rs::{ColorSpace, HeifContext, LibHeif, RgbChroma};
use mozjpeg::{ColorSpace as JpegColorSpace, Compress};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::files::FileKind;
use crate::operation::OpError;

pub const IMAGE_FORMAT_UNSUPPORTED: &str = "image-format-unsupported";
pub const IMAGE_TOO_LARGE: &str = "image-too-large";
pub const IMAGE_UNREADABLE: &str = "image-unreadable";
pub const IMAGE_ENCODE_FAILED: &str = "image-encode-failed";

/// The most memory one decoded picture may take: a 100-megapixel photo with alpha is 400 MB.
pub const MAX_DECODED_BYTES: u64 = 1024 * 1024 * 1024;

/// AVIF encoding speed from 1 (slowest, smallest) to 10: 6 keeps a 12-megapixel photo to a few
/// seconds with little loss in size.
const AVIF_SPEED: u8 = 6;

/// The formats a picture can be written in. HEIC is read only: writing it needs an HEVC encoder.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    #[default]
    Jpg,
    Png,
    Webp,
    Avif,
    Tiff,
    Bmp,
}

impl Format {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Jpg => "jpg",
            Self::Png => "png",
            Self::Webp => "webp",
            Self::Avif => "avif",
            Self::Tiff => "tiff",
            Self::Bmp => "bmp",
        }
    }

    /// The file kind a source already in this format has, to be refused before the decode.
    pub fn file_kind(self) -> FileKind {
        match self {
            Self::Jpg => FileKind::Jpeg,
            Self::Png => FileKind::Png,
            Self::Webp => FileKind::Webp,
            Self::Avif => FileKind::Avif,
            Self::Tiff => FileKind::Tiff,
            Self::Bmp => FileKind::Bmp,
        }
    }

    fn has_alpha(self) -> bool {
        !matches!(self, Self::Jpg | Self::Bmp)
    }

    /// Formats whose files can carry EXIF through `img-parts`; the others are written without
    /// metadata, which never leaks the position.
    fn carries_exif(self) -> bool {
        matches!(self, Self::Jpg | Self::Png | Self::Webp)
    }
}

pub struct Picture {
    pub pixels: DynamicImage,
    /// The colour profile, so colours stay right (iPhone photos are Display P3).
    pub icc: Option<Vec<u8>>,
    pub exif: Option<Exif>,
}

pub struct Encoding {
    pub format: Format,
    /// 1 to 100, for JPG and AVIF.
    pub quality: u8,
    pub background: Rgb<u8>,
    /// Every metadata field, the position included; otherwise only the dates are kept.
    pub keep_metadata: bool,
}

/// Decodes the picture with its orientation applied. HEIC and AVIF go through libheif, which
/// applies the HEIF rotation itself; the others through `image`, with the EXIF orientation.
pub fn decode(path: &Path, kind: FileKind) -> Result<Picture, OpError> {
    let exif = read_exif(path);
    match kind {
        FileKind::Heic | FileKind::Avif => decode_heif(path, exif),
        _ => decode_common(path, exif),
    }
}

/// Resizes the pixels to the exact dimensions given, keeping the colour type and therefore the
/// bit depth. The metadata is untouched: the orientation is already applied and the dates and
/// profile are carried to the output by [`encode`].
pub fn resize(mut picture: Picture, width: u32, height: u32) -> Result<Picture, OpError> {
    let mut pixels = DynamicImage::new(width, height, picture.pixels.color());
    let options = ResizeOptions::new().resize_alg(ResizeAlg::Convolution(FilterType::Lanczos3));
    Resizer::new()
        .resize(&picture.pixels, &mut pixels, &options)
        .map_err(|error| {
            tracing::warn!(error = %error, "picture not resized");
            OpError::new(IMAGE_ENCODE_FAILED)
        })?;
    picture.pixels = pixels;
    Ok(picture)
}

fn decode_common(path: &Path, exif: Option<Exif>) -> Result<Picture, OpError> {
    let mut reader = ImageReader::open(path)
        .map_err(|error| unreadable(&error))?
        .with_guessed_format()
        .map_err(|error| unreadable(&error))?;
    let mut limits = Limits::default();
    limits.max_alloc = Some(MAX_DECODED_BYTES);
    reader.limits(limits);
    let mut decoder = reader.into_decoder().map_err(|error| image_error(&error))?;
    // A broken orientation or profile leaves the picture as stored rather than failing it.
    let orientation = decoder.orientation().unwrap_or_else(|error| {
        tracing::debug!(error = %error, "orientation not read");
        Orientation::NoTransforms
    });
    let icc = decoder.icc_profile().unwrap_or_else(|error| {
        tracing::debug!(error = %error, "colour profile not read");
        None
    });
    let mut pixels = DynamicImage::from_decoder(decoder).map_err(|error| image_error(&error))?;
    pixels.apply_orientation(orientation);
    Ok(Picture { pixels, icc, exif })
}

/// Decodes JPEG bytes held in memory, such as an image inside a PDF, as stored: the EXIF
/// orientation does not apply there.
pub fn decode_jpeg(bytes: &[u8]) -> Result<DynamicImage, OpError> {
    let mut reader = ImageReader::with_format(Cursor::new(bytes), ImageFormat::Jpeg);
    let mut limits = Limits::default();
    limits.max_alloc = Some(MAX_DECODED_BYTES);
    reader.limits(limits);
    reader.decode().map_err(|error| image_error(&error))
}

fn decode_heif(path: &Path, exif: Option<Exif>) -> Result<Picture, OpError> {
    let path = path.to_str().ok_or_else(|| {
        tracing::debug!("picture path is not valid Unicode");
        OpError::new(IMAGE_UNREADABLE)
    })?;
    let context = HeifContext::read_from_file(path).map_err(|error| unreadable(&error))?;
    let handle = context
        .primary_image_handle()
        .map_err(|error| unreadable(&error))?;
    let decoded = LibHeif::new()
        .decode(&handle, ColorSpace::Rgb(RgbChroma::Rgba), None)
        .map_err(|error| unreadable(&error))?;
    let plane = decoded.planes().interleaved.ok_or_else(|| {
        tracing::debug!("decoded picture has no interleaved plane");
        OpError::new(IMAGE_UNREADABLE)
    })?;
    let row = plane.width as usize * 4;
    // `chunks` panics on a zero stride.
    if plane.stride < row || row == 0 {
        tracing::debug!("decoded picture has an empty or short row");
        return Err(OpError::new(IMAGE_UNREADABLE));
    }
    let mut rgba = Vec::with_capacity(row * plane.height as usize);
    for line in plane.data.chunks(plane.stride).take(plane.height as usize) {
        rgba.extend_from_slice(
            line.get(..row)
                .ok_or_else(|| OpError::new(IMAGE_UNREADABLE))?,
        );
    }
    let pixels = RgbaImage::from_raw(plane.width, plane.height, rgba)
        .map(DynamicImage::ImageRgba8)
        .ok_or_else(|| OpError::new(IMAGE_UNREADABLE))?;
    let icc = handle.color_profile_raw().map(|profile| profile.data);
    Ok(Picture { pixels, icc, exif })
}

fn read_exif(path: &Path) -> Option<Exif> {
    // An unreadable file fails right after, when its pixels are decoded.
    let file = match File::open(path) {
        Ok(file) => file,
        Err(error) => {
            tracing::debug!(error = %error, "picture not opened for EXIF");
            return None;
        }
    };
    match exif::Reader::new().read_from_container(&mut BufReader::new(file)) {
        Ok(exif) => Some(exif),
        Err(error) => {
            tracing::debug!(error = %error, "no EXIF read");
            None
        }
    }
}

pub fn encode(
    picture: Picture,
    encoding: &Encoding,
    output: &mut impl Write,
) -> Result<(), OpError> {
    let pixels = if encoding.format.has_alpha() {
        picture.pixels
    } else {
        flatten(picture.pixels, encoding.background)
    };
    let mut encoded = Vec::new();
    write_pixels(&pixels, picture.icc, encoding, &mut encoded)?;
    let bytes = add_kept_exif(
        encoded,
        picture.exif.as_ref(),
        encoding.format,
        encoding.keep_metadata,
    )?;
    output
        .write_all(&bytes)
        .map_err(|error| crate::output::output_error(&error))
}

pub(crate) fn flatten(pixels: DynamicImage, background: Rgb<u8>) -> DynamicImage {
    if !pixels.color().has_alpha() {
        return DynamicImage::ImageRgb8(pixels.into_rgb8());
    }
    let rgba = pixels.into_rgba8();
    let flat = RgbImage::from_fn(rgba.width(), rgba.height(), |x, y| {
        let [red, green, blue, alpha] = rgba.get_pixel(x, y).0;
        let mix = |front: u8, back: u8| {
            let alpha = u16::from(alpha);
            let mixed = (u16::from(front) * alpha + u16::from(back) * (255 - alpha) + 127) / 255;
            u8::try_from(mixed).unwrap_or(u8::MAX)
        };
        Rgb([
            mix(red, background[0]),
            mix(green, background[1]),
            mix(blue, background[2]),
        ])
    });
    DynamicImage::ImageRgb8(flat)
}

fn write_pixels(
    pixels: &DynamicImage,
    icc: Option<Vec<u8>>,
    encoding: &Encoding,
    encoded: &mut Vec<u8>,
) -> Result<(), OpError> {
    let pixels = match encoding.format {
        // 8 bits per channel is what every viewer reads; 16-bit PNG and TIFF stay as they are.
        Format::Jpg | Format::Webp | Format::Avif | Format::Bmp => to_eight_bits(pixels),
        Format::Png | Format::Tiff => pixels.clone(),
    };
    let (width, height, color) = (pixels.width(), pixels.height(), pixels.color().into());
    let bytes = pixels.as_bytes();
    let written = match encoding.format {
        Format::Jpg => {
            let mut encoder = JpegEncoder::new_with_quality(&mut *encoded, encoding.quality);
            set_icc(&mut encoder, icc);
            encoder.write_image(bytes, width, height, color)
        }
        Format::Png => {
            let mut encoder = PngEncoder::new(&mut *encoded);
            set_icc(&mut encoder, icc);
            encoder.write_image(bytes, width, height, color)
        }
        Format::Webp => {
            WebPEncoder::new_lossless(&mut *encoded).write_image(bytes, width, height, color)
        }
        Format::Avif => {
            AvifEncoder::new_with_speed_quality(&mut *encoded, AVIF_SPEED, encoding.quality)
                .write_image(bytes, width, height, color)
        }
        Format::Tiff => {
            TiffEncoder::new(Cursor::new(&mut *encoded)).write_image(bytes, width, height, color)
        }
        Format::Bmp => BmpEncoder::new(&mut *encoded).write_image(bytes, width, height, color),
    };
    written.map_err(|error| image_error(&error))
}

/// Encodes the pixels as a JPEG with mozjpeg, in colour or in grey as the pixels are. `quality`
/// goes from 1 to 100.
pub fn mozjpeg(
    pixels: &DynamicImage,
    quality: f32,
    icc: Option<&[u8]>,
) -> Result<Vec<u8>, OpError> {
    let (width, height) = (pixels.width() as usize, pixels.height() as usize);
    let (color_space, bytes) = if pixels.color().has_color() {
        (JpegColorSpace::JCS_RGB, pixels.to_rgb8().into_raw())
    } else {
        (JpegColorSpace::JCS_GRAYSCALE, pixels.to_luma8().into_raw())
    };
    // mozjpeg reports a libjpeg error by unwinding: it is caught here so that it fails this
    // picture with its own code (https://docs.rs/mozjpeg/0.10.13/mozjpeg/#panics).
    let encoded = panic::catch_unwind(AssertUnwindSafe(|| -> io::Result<Vec<u8>> {
        let mut compress = Compress::new(color_space);
        compress.set_size(width, height);
        compress.set_quality(quality);
        let mut started = compress.start_compress(Vec::new())?;
        // libjpeg refuses an empty profile.
        if let Some(icc) = icc.filter(|icc| !icc.is_empty()) {
            started.write_icc_profile(icc);
        }
        started.write_scanlines(&bytes)?;
        started.finish()
    }));
    match encoded {
        Ok(Ok(encoded)) => Ok(encoded),
        Ok(Err(error)) => Err(encode_failed(&error)),
        Err(_) => {
            tracing::warn!("mozjpeg stopped on an error");
            Err(OpError::new(IMAGE_ENCODE_FAILED))
        }
    }
}

fn to_eight_bits(pixels: &DynamicImage) -> DynamicImage {
    if pixels.color().has_alpha() {
        DynamicImage::ImageRgba8(pixels.to_rgba8())
    } else {
        DynamicImage::ImageRgb8(pixels.to_rgb8())
    }
}

/// A profile the encoder refuses is dropped rather than failing the picture: colours shift a
/// little, the result is still usable.
fn set_icc(encoder: &mut impl ImageEncoder, icc: Option<Vec<u8>>) {
    let Some(icc) = icc else { return };
    if let Err(error) = encoder.set_icc_profile(icc) {
        tracing::debug!(error = %error, "colour profile not kept");
    }
}

/// Adds to an encoded picture the EXIF fields the user keeps; a format that cannot carry EXIF is
/// returned as it is.
pub fn add_kept_exif(
    encoded: Vec<u8>,
    exif: Option<&Exif>,
    format: Format,
    keep_metadata: bool,
) -> Result<Vec<u8>, OpError> {
    let kept = exif
        .filter(|_| format.carries_exif())
        .and_then(|exif| kept_exif(exif, keep_metadata));
    match kept {
        Some(exif) => embed_exif(encoded, Some(exif), format),
        None => Ok(encoded),
    }
}

/// The original's own bytes with only its dates and orientation left in the EXIF, for a copy
/// of the original that must not carry the position. The pixels are not re-encoded, so the
/// orientation has to stay with them.
pub fn without_personal_exif(bytes: Vec<u8>, format: Format) -> Result<Vec<u8>, OpError> {
    let Ok(exif) = exif::Reader::new().read_from_container(&mut Cursor::new(&bytes)) else {
        return Ok(bytes);
    };
    let kept = write_exif(&exif, |tag| tag == Tag::Orientation || is_date(tag));
    embed_exif(bytes, kept, format)
}

/// The dates are always kept; everything else only when the user keeps the metadata. The
/// orientation is never copied: the pixels are already upright.
fn kept_exif(exif: &Exif, keep_metadata: bool) -> Option<Vec<u8>> {
    write_exif(exif, |tag| {
        tag != Tag::Orientation && (keep_metadata || is_date(tag))
    })
}

fn write_exif(exif: &Exif, keep: impl Fn(Tag) -> bool) -> Option<Vec<u8>> {
    let mut writer = Writer::new();
    let fields: Vec<&Field> = exif
        .fields()
        .filter(|field| keep(field.tag))
        .filter(|field| field.ifd_num == In::PRIMARY && !matches!(field.value, Value::Unknown(..)))
        .collect();
    if fields.is_empty() {
        return None;
    }
    for field in fields {
        writer.push_field(field);
    }
    let mut block = Cursor::new(Vec::new());
    match writer.write(&mut block, exif.little_endian()) {
        Ok(()) => Some(block.into_inner()),
        Err(error) => {
            tracing::debug!(error = %error, "metadata not written");
            None
        }
    }
}

fn is_date(tag: Tag) -> bool {
    matches!(
        tag,
        Tag::DateTime
            | Tag::DateTimeOriginal
            | Tag::DateTimeDigitized
            | Tag::OffsetTime
            | Tag::OffsetTimeOriginal
            | Tag::OffsetTimeDigitized
            | Tag::SubSecTime
            | Tag::SubSecTimeOriginal
            | Tag::SubSecTimeDigitized
    )
}

/// Replaces the EXIF block of an encoded picture; `None` removes it.
fn embed_exif(encoded: Vec<u8>, exif: Option<Vec<u8>>, format: Format) -> Result<Vec<u8>, OpError> {
    let encoded = Bytes::from(encoded);
    let exif = exif.map(Bytes::from);
    let mut with_exif = Vec::new();
    let written = match format {
        Format::Jpg => img_parts::jpeg::Jpeg::from_bytes(encoded).map(|mut file| {
            file.set_exif(exif);
            file.encoder().write_to(&mut with_exif)
        }),
        Format::Png => img_parts::png::Png::from_bytes(encoded).map(|mut file| {
            file.set_exif(exif);
            file.encoder().write_to(&mut with_exif)
        }),
        Format::Webp => img_parts::webp::WebP::from_bytes(encoded).map(|mut file| {
            file.set_exif(exif);
            file.encoder().write_to(&mut with_exif)
        }),
        Format::Avif | Format::Tiff | Format::Bmp => return Ok(encoded.to_vec()),
    };
    match written {
        Ok(Ok(_)) => Ok(with_exif),
        Ok(Err(error)) => Err(encode_failed(&error)),
        Err(error) => Err(encode_failed(&error)),
    }
}

fn unreadable(error: &dyn std::fmt::Display) -> OpError {
    tracing::debug!(error = %error, "picture not read");
    OpError::new(IMAGE_UNREADABLE)
}

pub fn encode_failed(error: &dyn std::fmt::Display) -> OpError {
    tracing::warn!(error = %error, "picture not encoded");
    OpError::new(IMAGE_ENCODE_FAILED)
}

fn image_error(error: &ImageError) -> OpError {
    match error {
        ImageError::Limits(limit)
            if matches!(
                limit.kind(),
                LimitErrorKind::InsufficientMemory | LimitErrorKind::DimensionError
            ) =>
        {
            tracing::debug!(error = %error, "picture too large");
            OpError::new(IMAGE_TOO_LARGE)
        }
        ImageError::Unsupported(_) => {
            tracing::debug!(error = %error, "picture format not supported");
            OpError::new(IMAGE_FORMAT_UNSUPPORTED)
        }
        ImageError::Encoding(_) | ImageError::Parameter(_) => encode_failed(error),
        _ => unreadable(error),
    }
}
