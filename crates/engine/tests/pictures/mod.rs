// Pictures written the way cameras and phones write them, shared by the image tests.

use std::fs;
use std::io::Cursor;
use std::path::Path;

use exif::experimental::Writer;
use exif::{Field, In, Rational, Tag, Value};
use image::codecs::jpeg::JpegEncoder;
use image::{ImageEncoder, Rgb, RgbImage};
use img_parts::{Bytes, ImageEXIF};

/// A photo as a camera writes it: pixels stored sideways with an EXIF orientation, a date taken
/// and a GPS position.
pub fn camera_jpeg(path: &Path, width: u32, height: u32, orientation: u32) {
    let pixels = RgbImage::from_fn(width, height, |x, y| {
        Rgb([(x * 7) as u8, (y * 5) as u8, 90])
    });
    let mut encoded = Vec::new();
    JpegEncoder::new_with_quality(&mut encoded, 95)
        .write_image(
            pixels.as_raw(),
            width,
            height,
            image::ExtendedColorType::Rgb8,
        )
        .unwrap();
    let mut jpeg = img_parts::jpeg::Jpeg::from_bytes(Bytes::from(encoded)).unwrap();
    jpeg.set_exif(Some(Bytes::from(camera_exif(orientation))));
    let mut file = fs::File::create(path).unwrap();
    jpeg.encoder().write_to(&mut file).unwrap();
}

/// The EXIF a camera writes: an orientation, a date taken and a GPS position.
pub fn camera_exif(orientation: u32) -> Vec<u8> {
    let fields = [
        Field {
            tag: Tag::Orientation,
            ifd_num: In::PRIMARY,
            value: Value::Short(vec![orientation as u16]),
        },
        Field {
            tag: Tag::DateTimeOriginal,
            ifd_num: In::PRIMARY,
            value: Value::Ascii(vec![b"2026:03:12 14:32:00".to_vec()]),
        },
        Field {
            tag: Tag::GPSLatitudeRef,
            ifd_num: In::PRIMARY,
            value: Value::Ascii(vec![b"N".to_vec()]),
        },
        Field {
            tag: Tag::GPSLatitude,
            ifd_num: In::PRIMARY,
            value: Value::Rational(vec![
                Rational { num: 38, denom: 1 },
                Rational { num: 43, denom: 1 },
                Rational { num: 20, denom: 1 },
            ]),
        },
    ];
    let mut writer = Writer::new();
    for field in &fields {
        writer.push_field(field);
    }
    let mut exif = Cursor::new(Vec::new());
    writer.write(&mut exif, false).unwrap();
    exif.into_inner()
}

pub fn exif_tags(path: &Path) -> Vec<Tag> {
    let file = fs::File::open(path).unwrap();
    match exif::Reader::new().read_from_container(&mut std::io::BufReader::new(file)) {
        Ok(exif) => exif.fields().map(|field| field.tag).collect(),
        Err(_) => Vec::new(),
    }
}
