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
use image::{ImageFormat, Rgb, RgbImage};
use lopdf::{Document, ObjectId};
use pictures::camera_jpeg;
use serde_json::json;
use socle_engine::images_to_pdf::ImagesToPdf;
use socle_engine::job::{ItemState, Job, JobOrigin, JobState};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;

fn queue() -> Queue {
    let registry = Registry::new(vec![Box::new(ImagesToPdf)]).unwrap();
    Queue::new(Arc::new(registry), Recorder::default().sink())
}

async fn to_pdf(paths: Vec<PathBuf>, options: serde_json::Value) -> Job {
    let queue = queue();
    let job_id = queue
        .submit("images_to_pdf", JobOrigin::User, paths, options, None)
        .await
        .unwrap();
    wait_for_end(&queue, &job_id).await
}

fn solid(path: &Path, width: u32, height: u32) {
    RgbImage::from_fn(width, height, |x, y| {
        Rgb([(x * 7) as u8, (y * 5) as u8, 90])
    })
    .save(path)
    .unwrap();
}

fn bmp(path: &Path, width: u32, height: u32) {
    RgbImage::from_fn(width, height, |x, y| {
        Rgb([(x * 3) as u8, 128, (y * 9) as u8])
    })
    .save_with_format(path, ImageFormat::Bmp)
    .unwrap();
}

fn document(job: &Job) -> Document {
    assert_eq!(job.state, JobState::Done, "{job:?}");
    Document::load(&job.items[0].outputs[0].path).unwrap()
}

fn page_ids(document: &Document) -> Vec<ObjectId> {
    document.get_pages().into_values().collect()
}

fn image_stream(document: &Document, page_id: ObjectId) -> &lopdf::Stream {
    let page = document.get_dictionary(page_id).unwrap();
    let resources = page.get(b"Resources").unwrap().as_dict().unwrap();
    let xobjects = resources.get(b"XObject").unwrap().as_dict().unwrap();
    let (_, image) = xobjects.iter().next().unwrap();
    let image_id = image.as_reference().unwrap();
    document.get_object(image_id).unwrap().as_stream().unwrap()
}

fn image_size(document: &Document, page_id: ObjectId) -> (u32, u32) {
    let stream = image_stream(document, page_id);
    (
        stream.dict.get(b"Width").unwrap().as_i64().unwrap() as u32,
        stream.dict.get(b"Height").unwrap().as_i64().unwrap() as u32,
    )
}

fn image_filter(document: &Document, page_id: ObjectId) -> String {
    String::from_utf8(
        image_stream(document, page_id)
            .dict
            .get(b"Filter")
            .unwrap()
            .as_name()
            .unwrap()
            .to_vec(),
    )
    .unwrap()
}

fn media_box(document: &Document, page_id: ObjectId) -> [f64; 4] {
    let page = document.get_dictionary(page_id).unwrap();
    let box_ = page.get(b"MediaBox").unwrap().as_array().unwrap();
    [
        box_[0].as_float().unwrap() as f64,
        box_[1].as_float().unwrap() as f64,
        box_[2].as_float().unwrap() as f64,
        box_[3].as_float().unwrap() as f64,
    ]
}

fn cm_matrix(document: &Document, page_id: ObjectId) -> [f64; 6] {
    let page = document.get_dictionary(page_id).unwrap();
    let contents_id = page.get(b"Contents").unwrap().as_reference().unwrap();
    let content = document
        .get_object(contents_id)
        .unwrap()
        .as_stream()
        .unwrap();
    let text = String::from_utf8(content.content.clone()).unwrap();
    let tokens: Vec<&str> = text.split_whitespace().collect();
    let cm = tokens.iter().position(|token| *token == "cm").unwrap();
    let numbers: Vec<f64> = tokens[cm - 6..cm]
        .iter()
        .map(|token| token.parse().unwrap())
        .collect();
    [
        numbers[0], numbers[1], numbers[2], numbers[3], numbers[4], numbers[5],
    ]
}

fn near(a: f64, b: f64) -> bool {
    (a - b).abs() < 0.1
}

#[tokio::test]
async fn four_photos_become_one_pdf_with_one_upright_page_each_in_order() {
    let folder = tempfile::tempdir().unwrap();
    let first = folder.path().join("scan-1.png");
    solid(&first, 100, 50);
    let rotated = folder.path().join("scan-2.jpg");
    camera_jpeg(&rotated, 64, 32, 6);
    let third = folder.path().join("scan-3.bmp");
    bmp(&third, 40, 40);
    let fourth = folder.path().join("scan-4.png");
    solid(&fourth, 200, 100);
    let originals = [
        fs::read(&first).unwrap(),
        fs::read(&rotated).unwrap(),
        fs::read(&third).unwrap(),
        fs::read(&fourth).unwrap(),
    ];

    let job = to_pdf(
        vec![
            first.clone(),
            rotated.clone(),
            third.clone(),
            fourth.clone(),
        ],
        json!({}),
    )
    .await;

    let pdf = document(&job);
    assert_eq!(
        page_ids(&pdf)
            .iter()
            .map(|&page| image_size(&pdf, page))
            .collect::<Vec<_>>(),
        [(100, 50), (32, 64), (40, 40), (200, 100)]
    );
    assert_eq!(
        job.items[0].outputs[0].path,
        folder.path().join("scan-1-document.pdf")
    );
    assert!(job.items[1..].iter().all(|item| item.outputs.is_empty()));
    assert!(
        job.items
            .iter()
            .all(|item| item.state == ItemState::Done { notice: None })
    );
    for (path, before) in [&first, &rotated, &third, &fourth].iter().zip(originals) {
        assert_eq!(fs::read(path).unwrap(), before, "original untouched");
    }
}

#[tokio::test]
async fn a4_letter_and_fit_pages_use_their_size_and_margins() {
    let folder = tempfile::tempdir().unwrap();
    let margin = 10.0 * 72.0 / 25.4;

    // A4: a portrait photo fills the height between the margins; the PNG is Flate-compressed RGB.
    let portrait = folder.path().join("portrait.png");
    solid(&portrait, 100, 200);
    let job = to_pdf(vec![portrait], json!({ "page_size": "a4" })).await;
    let pdf = document(&job);
    let page = page_ids(&pdf)[0];
    let a4 = media_box(&pdf, page);
    assert!(near(a4[2], 595.28) && near(a4[3], 841.89), "{a4:?}");
    let cm = cm_matrix(&pdf, page);
    assert!(near(cm[5], margin), "sits on the bottom margin: {cm:?}");
    assert!(
        near(cm[3], 841.89 - 2.0 * margin),
        "fills the height: {cm:?}"
    );
    assert!(cm[4] > margin, "centred horizontally: {cm:?}");
    assert_eq!(image_filter(&pdf, page), "FlateDecode");

    // Letter: a landscape photo turns the page and fills the width; an upright JPEG is embedded
    // as its original bytes (DCTDecode).
    let landscape = folder.path().join("landscape.jpg");
    camera_jpeg(&landscape, 200, 100, 1);
    let job = to_pdf(vec![landscape], json!({ "page_size": "letter" })).await;
    let pdf = document(&job);
    let page = page_ids(&pdf)[0];
    let letter = media_box(&pdf, page);
    assert!(
        near(letter[2], 792.0) && near(letter[3], 612.0),
        "{letter:?}"
    );
    let cm = cm_matrix(&pdf, page);
    assert!(near(cm[4], margin), "sits on the left margin: {cm:?}");
    assert!(near(cm[0], 792.0 - 2.0 * margin), "fills the width: {cm:?}");
    assert!(cm[5] > margin, "centred vertically: {cm:?}");
    assert_eq!(image_filter(&pdf, page), "DCTDecode");

    // Fit: the page is the photo at 96 dpi, with no margin.
    let small = folder.path().join("small.jpg");
    camera_jpeg(&small, 80, 40, 1);
    let job = to_pdf(vec![small], json!({ "page_size": "fit" })).await;
    let pdf = document(&job);
    let page = page_ids(&pdf)[0];
    let fit = media_box(&pdf, page);
    assert!(near(fit[2], 60.0) && near(fit[3], 30.0), "{fit:?}");
    assert_eq!(image_filter(&pdf, page), "DCTDecode");
}

#[tokio::test]
async fn an_upright_photo_keeps_its_date_but_not_its_position_in_the_pdf() {
    let folder = tempfile::tempdir().unwrap();
    let photo = folder.path().join("receipt.jpg");
    camera_jpeg(&photo, 40, 30, 1);

    let job = to_pdf(vec![photo], json!({})).await;

    let document = document(&job);
    let page = page_ids(&document)[0];
    let embedded = folder.path().join("embedded.jpg");
    fs::write(&embedded, &image_stream(&document, page).content).unwrap();
    let tags = pictures::exif_tags(&embedded);
    assert!(tags.contains(&Tag::DateTimeOriginal), "{tags:?}");
    assert!(!tags.contains(&Tag::GPSLatitude), "{tags:?}");
}
