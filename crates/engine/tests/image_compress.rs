// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

// Only the queue helpers are used here; the probes serve the other test files.
#[allow(dead_code)]
mod common;
mod pictures;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use common::{Recorder, wait_for_end};
use exif::Tag;
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{ImageEncoder, Rgb, RgbImage};
use img_parts::{Bytes, ImageEXIF};
use pictures::{camera_exif, camera_jpeg, exif_tags};
use serde_json::json;
use socle_engine::image_compress::ImageCompress;
use socle_engine::job::{ItemState, Job, JobOrigin};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;

async fn compress(paths: Vec<PathBuf>, options: serde_json::Value) -> Job {
    let registry = Registry::new(vec![Box::new(ImageCompress)]).unwrap();
    let queue = Queue::new(Arc::new(registry), Recorder::default().sink());
    let job_id = queue
        .submit("image_compress", JobOrigin::User, paths, options, None)
        .await
        .unwrap();
    wait_for_end(&queue, &job_id).await
}

fn output(job: &Job, index: usize) -> PathBuf {
    assert_eq!(
        job.items[index].state,
        ItemState::Done { notice: None },
        "{:?}",
        job.items[index]
    );
    job.items[index].outputs[0].path.clone()
}

/// Smooth light and shade with a little sensor noise, different for each `seed`, like a photo.
fn photo_pixels(width: u32, height: u32, seed: u32) -> RgbImage {
    let mut noise = seed.wrapping_mul(2_654_435_761).wrapping_add(1);
    RgbImage::from_fn(width, height, |x, y| {
        noise = noise.wrapping_mul(1_103_515_245).wrapping_add(12345);
        let grain = (noise >> 24) as i32 % 9 - 4;
        let shade = |base: u32| (base as i32 + grain).clamp(0, 255) as u8;
        Rgb([
            shade((x * 255 / width + seed * 13) % 256),
            shade(y * 200 / height + 30),
            shade(((x + y) * 128 / (width + height)) + 60),
        ])
    })
}

/// A JPG as a phone or camera saves it, at high quality.
fn photo_jpeg(path: &Path, seed: u32) {
    let pixels = photo_pixels(320, 240, seed);
    let file = fs::File::create(path).unwrap();
    JpegEncoder::new_with_quality(file, 95)
        .write_image(pixels.as_raw(), 320, 240, image::ExtendedColorType::Rgb8)
        .unwrap();
}

/// A PNG as a screenshot tool saves it: quickly, with no effort on size.
fn photo_png(path: &Path) {
    let pixels = photo_pixels(320, 240, 7);
    let file = fs::File::create(path).unwrap();
    PngEncoder::new_with_quality(file, CompressionType::Fast, FilterType::NoFilter)
        .write_image(pixels.as_raw(), 320, 240, image::ExtendedColorType::Rgb8)
        .unwrap();
}

#[tokio::test]
async fn fifty_jpg_photos_are_re_encoded_smaller_with_recommended() {
    let folder = tempfile::tempdir().unwrap();
    let photos: Vec<PathBuf> = (0..50)
        .map(|index| {
            let path = folder.path().join(format!("IMG_{index:04}.jpg"));
            photo_jpeg(&path, index);
            path
        })
        .collect();
    let originals: Vec<Vec<u8>> = photos
        .iter()
        .map(|photo| fs::read(photo).unwrap())
        .collect();

    let job = compress(photos.clone(), json!({ "level": "recommended" })).await;

    let mut saved = 0;
    for (index, photo) in photos.iter().enumerate() {
        let compressed = output(&job, index);
        let item = &job.items[index];
        assert_eq!(
            compressed.file_name().unwrap(),
            format!("IMG_{index:04}-compressed.jpg").as_str()
        );
        assert!(!item.outputs[0].kept_original);
        assert!(
            item.outputs[0].size < item.size,
            "{} is not smaller than {}",
            item.outputs[0].size,
            item.size
        );
        let picture = image::open(&compressed).unwrap();
        assert_eq!((picture.width(), picture.height()), (320, 240));
        assert_eq!(
            fs::read(photo).unwrap(),
            originals[index],
            "original untouched"
        );
        saved += item.size - item.outputs[0].size;
    }
    // What the interface shows as the total saved, from the sizes the job reports.
    assert!(saved > 0);
}

#[tokio::test]
async fn png_files_are_optimised_losslessly_unless_lossy_is_chosen() {
    let folder = tempfile::tempdir().unwrap();
    let screenshot = folder.path().join("screenshot.png");
    photo_png(&screenshot);

    let lossless = compress(vec![screenshot.clone()], json!({})).await;
    let lossy = compress(vec![screenshot.clone()], json!({ "lossy_png": true })).await;

    let original = image::open(&screenshot).unwrap().to_rgba8();
    let lossless_size = lossless.items[0].outputs[0].size;
    let lossy_size = lossy.items[0].outputs[0].size;
    let optimised = image::open(output(&lossless, 0)).unwrap().to_rgba8();
    assert_eq!(optimised.dimensions(), original.dimensions());
    assert!(optimised == original, "the pixels changed");
    assert!(!lossless.items[0].outputs[0].kept_original);
    assert!(lossless_size < lossless.items[0].size);

    let quantised = image::open(output(&lossy, 0)).unwrap();
    assert_eq!(quantised.to_rgba8().dimensions(), original.dimensions());
    assert!(
        lossy_size < lossless_size,
        "lossy {lossy_size} vs lossless {lossless_size}"
    );
}

#[tokio::test]
async fn result_larger_than_its_original_keeps_a_copy_of_the_original_and_notes_it() {
    let folder = tempfile::tempdir().unwrap();
    let screenshot = folder.path().join("screenshot.png");
    photo_png(&screenshot);
    // Already optimised with more effort than the app spends, so it cannot get smaller.
    let optimised = oxipng::optimize_from_memory(
        &fs::read(&screenshot).unwrap(),
        &oxipng::Options::max_compression(),
    )
    .unwrap();
    fs::write(&screenshot, &optimised).unwrap();

    let job = compress(vec![screenshot.clone()], json!({})).await;

    let copy = output(&job, 0);
    assert_eq!(copy, folder.path().join("screenshot-compressed.png"));
    assert!(job.items[0].outputs[0].kept_original);
    assert_eq!(fs::read(&copy).unwrap(), optimised);
    assert_eq!(
        fs::read(&screenshot).unwrap(),
        optimised,
        "original untouched"
    );
}

#[tokio::test]
async fn copy_of_the_original_loses_its_position_unless_metadata_is_kept() {
    let folder = tempfile::tempdir().unwrap();
    let screenshot = folder.path().join("screenshot.png");
    photo_png(&screenshot);
    let optimised = oxipng::optimize_from_memory(
        &fs::read(&screenshot).unwrap(),
        &oxipng::Options::max_compression(),
    )
    .unwrap();
    let mut png = img_parts::png::Png::from_bytes(Bytes::from(optimised)).unwrap();
    png.set_exif(Some(Bytes::from(camera_exif(1))));
    let mut file = fs::File::create(&screenshot).unwrap();
    png.encoder().write_to(&mut file).unwrap();
    let original = fs::read(&screenshot).unwrap();

    let cleaned = compress(vec![screenshot.clone()], json!({})).await;
    let kept = compress(vec![screenshot.clone()], json!({ "keep_metadata": true })).await;

    assert!(cleaned.items[0].outputs[0].kept_original);
    let cleaned_tags = exif_tags(&output(&cleaned, 0));
    assert!(
        cleaned_tags.contains(&Tag::DateTimeOriginal),
        "{cleaned_tags:?}"
    );
    assert!(
        !cleaned_tags.contains(&Tag::GPSLatitude),
        "{cleaned_tags:?}"
    );
    assert_eq!(fs::read(output(&kept, 0)).unwrap(), original);
    assert_eq!(
        fs::read(&screenshot).unwrap(),
        original,
        "original untouched"
    );
}

#[tokio::test]
async fn date_taken_is_kept_and_gps_removed_unless_metadata_is_kept() {
    let folder = tempfile::tempdir().unwrap();
    let photo = folder.path().join("holiday.jpg");
    camera_jpeg(&photo, 64, 32, 6);

    let cleaned = compress(vec![photo.clone()], json!({})).await;
    let kept = compress(vec![photo], json!({ "keep_metadata": true })).await;

    let upright = image::open(output(&cleaned, 0)).unwrap();
    assert_eq!((upright.width(), upright.height()), (32, 64));
    let cleaned = exif_tags(&output(&cleaned, 0));
    assert!(cleaned.contains(&Tag::DateTimeOriginal), "{cleaned:?}");
    assert!(!cleaned.contains(&Tag::GPSLatitude), "{cleaned:?}");
    assert!(!cleaned.contains(&Tag::Orientation), "{cleaned:?}");
    let kept = exif_tags(&output(&kept, 0));
    assert!(kept.contains(&Tag::GPSLatitude), "{kept:?}");
}

#[tokio::test]
async fn invalid_options_are_refused_before_the_job_is_queued() {
    let folder = tempfile::tempdir().unwrap();
    let photo = folder.path().join("photo.jpg");
    photo_jpeg(&photo, 1);
    let registry = Registry::new(vec![Box::new(ImageCompress)]).unwrap();
    let queue = Queue::new(Arc::new(registry), Recorder::default().sink());

    let refused = queue
        .submit(
            "image_compress",
            JobOrigin::User,
            vec![photo],
            json!({ "level": "maximum" }),
            None,
        )
        .await;

    assert_eq!(
        refused.err().map(|error| error.code),
        Some("options-invalid")
    );
}
