// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

#[allow(dead_code)]
mod common;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use common::{Recorder, wait_for_end};
use image::codecs::jpeg::JpegEncoder;
use image::{ExtendedColorType, ImageEncoder};
use lopdf::content::{Content, Operation as ContentOperation};
use lopdf::{Document, Object, Stream, dictionary};
use serde_json::json;
use socle_engine::job::{ItemState, Job, JobOrigin, JobState};
use socle_engine::operation::NOT_SMALLER;
use socle_engine::pdf_compress::PdfCompress;
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;
use socle_engine::sidecar;
use socle_sidecar::{Pins, Runner};

/// Where `pnpm fetch-deps` places the sidecars.
const BINARIES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../app/src-tauri/binaries");
/// A4 in points.
const A4: (f32, f32) = (595.28, 841.89);

fn use_fetched_qpdf() {
    let folder = Path::new(BINARIES);
    let present = fs::read_dir(folder)
        .map(|mut entries| {
            entries.any(|entry| {
                entry.is_ok_and(|entry| entry.file_name().to_string_lossy().starts_with("qpdf-"))
            })
        })
        .unwrap_or(false);
    assert!(
        present,
        "qpdf is not in {BINARIES}: run `pnpm fetch-deps` first"
    );
    sidecar::set_runner(Runner::fetched(
        folder.to_path_buf(),
        Pins::bundled().unwrap(),
    ));
}

/// A photo-like picture: smooth gradients with grain, which JPEG cannot store in a few bytes.
fn photo_jpeg(width: u32, height: u32) -> Vec<u8> {
    let mut seed: u32 = 0x9E37_79B9;
    let mut pixels = Vec::with_capacity((width * height * 3) as usize);
    for y in 0..height {
        for x in 0..width {
            seed ^= seed << 13;
            seed ^= seed >> 17;
            seed ^= seed << 5;
            let grain = (seed % 24) as i32 - 12;
            let base = [
                (x * 255 / width) as i32,
                (y * 255 / height) as i32,
                ((x + y) * 255 / (width + height)) as i32,
            ];
            pixels.extend(base.map(|value| (value + grain).clamp(0, 255) as u8));
        }
    }
    let mut jpeg = Vec::new();
    JpegEncoder::new_with_quality(&mut jpeg, 92)
        .write_image(&pixels, width, height, ExtendedColorType::Rgb8)
        .unwrap();
    jpeg
}

/// A scan: each page is one photo-like JPEG of `width` x `height` pixels filling an A4 page.
fn scanned_pdf(pages: usize, width: u32, height: u32) -> Document {
    let mut document = Document::with_version("1.5");
    let pages_id = document.new_object_id();
    let jpeg = photo_jpeg(width, height);
    let kids: Vec<Object> = (0..pages)
        .map(|_| {
            let image_id = document.add_object(Stream::new(
                dictionary! {
                    "Type" => "XObject",
                    "Subtype" => "Image",
                    "Width" => i64::from(width),
                    "Height" => i64::from(height),
                    "ColorSpace" => "DeviceRGB",
                    "BitsPerComponent" => 8,
                    "Filter" => "DCTDecode",
                },
                jpeg.clone(),
            ));
            let content = Content {
                operations: vec![
                    ContentOperation::new("q", vec![]),
                    ContentOperation::new(
                        "cm",
                        vec![
                            A4.0.into(),
                            0.into(),
                            0.into(),
                            A4.1.into(),
                            0.into(),
                            0.into(),
                        ],
                    ),
                    ContentOperation::new("Do", vec!["Im0".into()]),
                    ContentOperation::new("Q", vec![]),
                ],
            };
            page(
                &mut document,
                pages_id,
                content,
                dictionary! {
                    "XObject" => dictionary! { "Im0" => image_id },
                },
            )
        })
        .collect();
    finish(&mut document, pages_id, kids);
    document
}

/// One short line of text, with its content already compressed: qpdf cannot make so small a
/// file any smaller.
fn text_pdf() -> Document {
    let mut document = Document::with_version("1.5");
    let pages_id = document.new_object_id();
    let font_id = document.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });
    let content = Content {
        operations: vec![
            ContentOperation::new("BT", vec![]),
            ContentOperation::new("Tf", vec!["F1".into(), 12.into()]),
            ContentOperation::new("Td", vec![72.into(), 720.into()]),
            ContentOperation::new("Tj", vec![Object::string_literal("Hi")]),
            ContentOperation::new("ET", vec![]),
        ],
    };
    let kid = page(
        &mut document,
        pages_id,
        content,
        dictionary! {
            "Font" => dictionary! { "F1" => font_id },
        },
    );
    finish(&mut document, pages_id, vec![kid]);
    document.compress();
    document
}

fn page(
    document: &mut Document,
    pages_id: lopdf::ObjectId,
    content: Content,
    resources: lopdf::Dictionary,
) -> Object {
    let content_id = document.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
    document
        .add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![0.into(), 0.into(), A4.0.into(), A4.1.into()],
            "Contents" => content_id,
            "Resources" => resources,
        })
        .into()
}

fn finish(document: &mut Document, pages_id: lopdf::ObjectId, kids: Vec<Object>) {
    let count = kids.len() as i64;
    document.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! { "Type" => "Pages", "Kids" => kids, "Count" => count }),
    );
    let catalog_id = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
    document.trailer.set("Root", catalog_id);
}

fn save(mut document: Document, folder: &Path, name: &str) -> PathBuf {
    let path = folder.join(name);
    document.save(&path).unwrap();
    path
}

async fn compress(path: &Path, level: &str) -> Job {
    use_fetched_qpdf();
    let registry = Registry::new(vec![Box::new(PdfCompress)]).unwrap();
    let queue = Queue::new(Arc::new(registry), Recorder::default().sink());
    let job_id = queue
        .submit(
            "pdf_compress",
            JobOrigin::User,
            vec![path.to_path_buf()],
            json!({ "level": level }),
            None,
        )
        .await
        .unwrap();
    wait_for_end(&queue, &job_id).await
}

fn output_path(job: &Job) -> &Path {
    assert_eq!(job.state, JobState::Done, "{:?}", job.items[0].state);
    &job.items[0].outputs[0].path
}

/// The resolution of each image, from its pixels and the A4 page it fills: the lower of its two
/// sides, since the image and the page do not have the same shape.
fn image_dpis(document: &Document) -> Vec<f32> {
    document
        .objects
        .values()
        .filter_map(|object| object.as_stream().ok())
        .filter(|stream| {
            stream.dict.get(b"Subtype").and_then(Object::as_name).ok() == Some(b"Image")
        })
        .map(|stream| {
            let pixels = |key: &[u8]| stream.dict.get(key).unwrap().as_i64().unwrap() as f32;
            (pixels(b"Width") / (A4.0 / 72.0)).min(pixels(b"Height") / (A4.1 / 72.0))
        })
        .collect()
}

fn files_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

#[tokio::test]
async fn a_scanned_pdf_with_recommended_becomes_markedly_smaller_and_stays_readable() {
    let folder = tempfile::tempdir().unwrap();
    // 3000 x 4000 pixels on A4 is about 340 dpi.
    let path = save(scanned_pdf(3, 3000, 4000), folder.path(), "scan.pdf");
    let original = fs::read(&path).unwrap();

    let job = compress(&path, "recommended").await;

    let output = output_path(&job);
    assert_eq!(output, folder.path().join("scan-compressed.pdf"));
    let size = fs::metadata(output).unwrap().len();
    assert!(
        size * 2 <= original.len() as u64,
        "{size} is not half of {}",
        original.len()
    );
    let compressed = Document::load(output).unwrap();
    assert_eq!(compressed.get_pages().len(), 3);
    let dpis = image_dpis(&compressed);
    assert_eq!(dpis.len(), 3);
    for dpi in dpis {
        assert!((148.0..=152.0).contains(&dpi), "{dpi} dpi");
    }
    assert_eq!(fs::read(&path).unwrap(), original);
}

#[tokio::test]
async fn light_recommended_and_strong_reencode_oversized_images_then_qpdf_rewrites_the_file() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(scanned_pdf(1, 2400, 3200), folder.path(), "photo.pdf");
    let original = fs::read(&path).unwrap();

    let mut sizes = Vec::new();
    for (level, dpi) in [("light", 200.0), ("recommended", 150.0), ("strong", 100.0)] {
        let job = compress(&path, level).await;
        let output = output_path(&job).to_path_buf();
        let bytes = fs::read(&output).unwrap();
        // qpdf wrote it: lopdf alone writes no object streams.
        assert!(
            bytes
                .windows(b"/ObjStm".len())
                .any(|window| window == b"/ObjStm"),
            "{level}: no object streams"
        );
        let compressed = Document::load(&output).unwrap();
        let resolution = image_dpis(&compressed)[0];
        assert!((resolution - dpi).abs() <= 2.0, "{level}: {resolution} dpi");
        sizes.push(bytes.len());
        fs::remove_file(output).unwrap();
    }

    assert!(sizes[0] > sizes[1] && sizes[1] > sizes[2], "{sizes:?}");
    assert_eq!(fs::read(&path).unwrap(), original);
}

#[tokio::test]
async fn a_result_not_smaller_than_the_original_keeps_no_output() {
    let folder = tempfile::tempdir().unwrap();
    let path = save(text_pdf(), folder.path(), "note.pdf");
    let original = fs::read(&path).unwrap();

    let job = compress(&path, "recommended").await;

    assert_eq!(job.state, JobState::Done);
    let ItemState::Done {
        notice: Some(notice),
    } = &job.items[0].state
    else {
        panic!("item is {:?}", job.items[0].state);
    };
    assert_eq!(notice.code, NOT_SMALLER);
    assert_eq!(notice.args["name"], "note.pdf");
    assert!(job.items[0].outputs.is_empty());
    assert_eq!(files_in(folder.path()), ["note.pdf"]);
    assert_eq!(fs::read(&path).unwrap(), original);
}
