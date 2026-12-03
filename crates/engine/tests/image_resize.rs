// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

// Only the queue helpers are used here; the probes serve the other test files.
#[allow(dead_code)]
mod common;

use std::path::{Path, PathBuf};
use std::sync::Arc;

use common::{Recorder, wait_for_end};
use image::{Rgb, RgbImage};
use serde_json::json;
use socle_engine::image_resize::ImageResize;
use socle_engine::job::{ItemState, Job, JobOrigin};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;

fn queue() -> Queue {
    let registry = Registry::new(vec![Box::new(ImageResize)]).unwrap();
    Queue::new(Arc::new(registry), Recorder::default().sink())
}

async fn resize(paths: Vec<PathBuf>, options: serde_json::Value) -> Job {
    let queue = queue();
    let job_id = queue
        .submit("image_resize", JobOrigin::User, paths, options, None)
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

fn dimensions(path: &Path) -> (u32, u32) {
    let picture = image::open(path).unwrap();
    (picture.width(), picture.height())
}

/// A solid-colour photo of the size asked; the colour does not matter, only the dimensions.
fn photo(path: &Path, width: u32, height: u32) {
    RgbImage::from_pixel(width, height, Rgb([40, 120, 200]))
        .save(path)
        .unwrap();
}

#[tokio::test]
async fn photos_of_different_orientations_keep_their_proportions_with_the_longest_side_at_1920() {
    // Smaller than the story's 1920 px so the test stays quick, keeping the 4:3 proportions.
    let folder = tempfile::tempdir().unwrap();
    let landscape = folder.path().join("landscape.png");
    let portrait = folder.path().join("portrait.png");
    photo(&landscape, 800, 600);
    photo(&portrait, 600, 800);

    let job = resize(
        vec![landscape, portrait],
        json!({ "mode": "longest-side", "value": 400 }),
    )
    .await;

    assert_eq!(dimensions(&output(&job, 0)), (400, 300));
    assert_eq!(dimensions(&output(&job, 1)), (300, 400));
}

#[tokio::test]
async fn image_smaller_than_the_target_is_left_at_its_size_when_do_not_enlarge_is_on() {
    let folder = tempfile::tempdir().unwrap();
    let small = folder.path().join("small.png");
    photo(&small, 160, 120);

    // `do_not_enlarge` is on by default: the picture keeps its own size.
    let kept = resize(
        vec![small.clone()],
        json!({ "mode": "longest-side", "value": 320 }),
    )
    .await;
    assert_eq!(dimensions(&output(&kept, 0)), (160, 120));

    // Turned off, the picture is enlarged to the target.
    let enlarged = resize(
        vec![small],
        json!({ "mode": "longest-side", "value": 320, "do_not_enlarge": false }),
    )
    .await;
    assert_eq!(dimensions(&output(&enlarged, 0)), (320, 240));
}

#[tokio::test]
async fn width_mode_resizes_to_the_given_width_keeping_proportions() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("photo.png");
    photo(&path, 800, 600);

    let job = resize(vec![path], json!({ "mode": "width", "value": 400 })).await;

    assert_eq!(dimensions(&output(&job, 0)), (400, 300));
}

#[tokio::test]
async fn height_mode_resizes_to_the_given_height_keeping_proportions() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("photo.png");
    photo(&path, 800, 600);

    let job = resize(vec![path], json!({ "mode": "height", "value": 300 })).await;

    assert_eq!(dimensions(&output(&job, 0)), (400, 300));
}

#[tokio::test]
async fn percentage_mode_resizes_by_the_given_percentage_keeping_proportions() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("photo.png");
    photo(&path, 800, 600);

    let job = resize(vec![path], json!({ "mode": "percentage", "value": 50 })).await;

    assert_eq!(dimensions(&output(&job, 0)), (400, 300));
}

#[tokio::test]
async fn value_out_of_range_is_refused_as_options_invalid() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("photo.png");
    photo(&path, 800, 600);

    let error = queue()
        .submit(
            "image_resize",
            JobOrigin::User,
            vec![path],
            json!({ "value": 0 }),
            None,
        )
        .await
        .unwrap_err();

    assert_eq!(error.code, "options-invalid");
}
