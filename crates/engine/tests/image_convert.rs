// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

// Only the queue helpers are used here; the probes serve the other test files.
#[allow(dead_code)]
mod common;

use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use common::{Recorder, wait_for_end};
use exif::experimental::Writer;
use exif::{Field, In, Rational, Tag, Value};
use image::codecs::avif::AvifEncoder;
use image::codecs::jpeg::JpegEncoder;
use image::{ImageEncoder, ImageFormat, Rgb, RgbImage, Rgba, RgbaImage};
use img_parts::{Bytes, ImageEXIF};
use serde_json::json;
use socle_engine::image_convert::ImageConvert;
use socle_engine::job::{ItemState, Job, JobOrigin};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;

const HEIC: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../fixtures/mislabelled/photo.jpg"
);

fn queue() -> Queue {
    let registry = Registry::new(vec![Box::new(ImageConvert)]).unwrap();
    Queue::new(Arc::new(registry), Recorder::default().sink())
}

async fn convert(paths: Vec<PathBuf>, options: serde_json::Value) -> Job {
    let queue = queue();
    let job_id = queue
        .submit("image_convert", JobOrigin::User, paths, options, None)
        .await
        .unwrap();
    wait_for_end(&queue, &job_id).await
}

fn output(job: &Job, index: usize) -> PathBuf {
    assert_eq!(
        job.items[index].state,
        ItemState::Done,
        "{:?}",
        job.items[index]
    );
    job.items[index].outputs[0].path.clone()
}

/// A photo as a camera writes it: pixels stored sideways with an EXIF orientation, a date taken
/// and a GPS position.
fn camera_jpeg(path: &Path, width: u32, height: u32, orientation: u32) {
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
    let mut jpeg = img_parts::jpeg::Jpeg::from_bytes(Bytes::from(encoded)).unwrap();
    jpeg.set_exif(Some(Bytes::from(exif.into_inner())));
    let mut file = fs::File::create(path).unwrap();
    jpeg.encoder().write_to(&mut file).unwrap();
}

fn exif_tags(path: &Path) -> Vec<Tag> {
    let file = fs::File::open(path).unwrap();
    match exif::Reader::new().read_from_container(&mut std::io::BufReader::new(file)) {
        Ok(exif) => exif.fields().map(|field| field.tag).collect(),
        Err(_) => Vec::new(),
    }
}

/// Random-looking pixels, so that the quality changes the size a lot.
fn noisy_png(path: &Path) {
    let mut seed: u32 = 12345;
    let pixels = RgbImage::from_fn(128, 128, |_, _| {
        seed = seed.wrapping_mul(1_103_515_245).wrapping_add(12345);
        let [red, green, blue, _] = seed.to_le_bytes();
        Rgb([red, green, blue])
    });
    pixels.save_with_format(path, ImageFormat::Png).unwrap();
}

#[tokio::test]
async fn thirty_heic_photos_become_thirty_upright_jpgs_with_the_chosen_quality() {
    let folder = tempfile::tempdir().unwrap();
    let photos: Vec<PathBuf> = (0..30)
        .map(|index| {
            let path = folder.path().join(format!("IMG_{index:04}.heic"));
            fs::copy(HEIC, &path).unwrap();
            path
        })
        .collect();

    let job = convert(photos.clone(), json!({ "format": "jpg", "quality": 90 })).await;

    for (index, photo) in photos.iter().enumerate() {
        let jpg = output(&job, index);
        assert_eq!(jpg.extension().unwrap(), "jpg");
        let picture = image::open(&jpg).unwrap();
        assert_eq!((picture.width(), picture.height()), (16, 16));
        assert_eq!(
            fs::read(photo).unwrap(),
            fs::read(HEIC).unwrap(),
            "original untouched"
        );
    }

    // Stored sideways (orientation 6, 90 degrees clockwise): written upright.
    let sideways = folder.path().join("sideways.jpg");
    camera_jpeg(&sideways, 64, 32, 6);
    let job = convert(vec![sideways], json!({ "format": "png" })).await;
    let upright = image::open(output(&job, 0)).unwrap();
    assert_eq!((upright.width(), upright.height()), (32, 64));

    // The quality chosen is the one used.
    let noisy = folder.path().join("noisy.png");
    noisy_png(&noisy);
    let low = convert(
        vec![noisy.clone()],
        json!({ "format": "jpg", "quality": 30 }),
    )
    .await;
    let high = convert(vec![noisy], json!({ "format": "jpg", "quality": 95 })).await;
    let size = |job: &Job| job.items[0].outputs[0].size;
    assert!(
        size(&low) * 2 < size(&high),
        "{} vs {}",
        size(&low),
        size(&high)
    );
}

#[tokio::test]
async fn png_with_transparency_becomes_white_or_the_chosen_colour_in_jpg() {
    let folder = tempfile::tempdir().unwrap();
    let logo = folder.path().join("logo.png");
    RgbaImage::from_pixel(8, 8, Rgba([0, 0, 0, 0]))
        .save(&logo)
        .unwrap();

    let white = convert(vec![logo.clone()], json!({ "format": "jpg" })).await;
    let red = convert(
        vec![logo],
        json!({ "format": "jpg", "background": "#ff0000" }),
    )
    .await;

    let corner = |job: &Job| {
        image::open(output(job, 0))
            .unwrap()
            .to_rgb8()
            .get_pixel(4, 4)
            .0
    };
    let near = |pixel: [u8; 3], wanted: [u8; 3]| {
        pixel
            .iter()
            .zip(wanted)
            .all(|(got, want)| got.abs_diff(want) <= 6)
    };
    assert!(
        near(corner(&white), [255, 255, 255]),
        "{:?}",
        corner(&white)
    );
    assert!(near(corner(&red), [255, 0, 0]), "{:?}", corner(&red));
}

#[tokio::test]
async fn date_taken_is_kept_and_gps_removed_unless_metadata_is_kept() {
    let folder = tempfile::tempdir().unwrap();
    let photo = folder.path().join("holiday.jpg");
    camera_jpeg(&photo, 32, 32, 1);
    assert!(exif_tags(&photo).contains(&Tag::GPSLatitude));

    let cleaned = convert(vec![photo.clone()], json!({ "format": "jpg" })).await;
    let kept = convert(
        vec![photo],
        json!({ "format": "png", "keep_metadata": true }),
    )
    .await;

    let cleaned = exif_tags(&output(&cleaned, 0));
    assert!(cleaned.contains(&Tag::DateTimeOriginal), "{cleaned:?}");
    assert!(!cleaned.contains(&Tag::GPSLatitude), "{cleaned:?}");
    let kept = exif_tags(&output(&kept, 0));
    assert!(kept.contains(&Tag::DateTimeOriginal), "{kept:?}");
    assert!(kept.contains(&Tag::GPSLatitude), "{kept:?}");
    assert!(
        !kept.contains(&Tag::Orientation),
        "the pixels are already upright: {kept:?}"
    );
}

#[tokio::test]
async fn avif_picture_is_read() {
    let folder = tempfile::tempdir().unwrap();
    let avif = folder.path().join("photo.avif");
    let pixels = RgbImage::from_fn(48, 24, |x, y| Rgb([(x * 5) as u8, (y * 9) as u8, 120]));
    let file = fs::File::create(&avif).unwrap();
    AvifEncoder::new_with_speed_quality(file, 10, 80)
        .write_image(pixels.as_raw(), 48, 24, image::ExtendedColorType::Rgb8)
        .unwrap();

    let job = convert(vec![avif], json!({ "format": "png" })).await;

    let png = image::open(output(&job, 0)).unwrap();
    assert_eq!((png.width(), png.height()), (48, 24));
}
