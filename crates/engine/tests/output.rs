// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

mod common;

use std::collections::BTreeSet;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use common::{Probe, Recorder, probe, queue, text_files, wait_for_end};
use serde_json::json;
use socle_engine::files::FileKind;
use socle_engine::job::{ItemState, Job, JobContext, JobOrigin, JobState};
use socle_engine::operation::{Item, OpError, Operation, Output, Resource};
use socle_engine::output::OutputFile;
use socle_engine::queue::Queue;
use tokio::sync::Barrier;
use tokio::time::sleep;

/// Writes a copy of the original as `<name>-compressed.<extension>`.
fn write_copy(item: &Item, ctx: &JobContext, extension: &str) -> Result<OutputFile, OpError> {
    let mut output = ctx.create_output("compressed", extension)?;
    let mut bytes = Vec::new();
    item.open()?.read_to_end(&mut bytes).unwrap();
    output.write_all(&bytes).unwrap();
    Ok(output)
}

fn pdf_compress() -> Box<dyn Operation> {
    Box::new(Probe {
        id: "pdf_compress",
        resource: Resource::Cpu,
        accepts: &[FileKind::Pdf],
        output_size: None,
        run: Box::new(|item, ctx| {
            Box::pin(async move { Ok(vec![write_copy(&item, &ctx, "pdf")?]) })
        }),
    })
}

fn text_compress() -> Box<dyn Operation> {
    probe("text_compress", Resource::Cpu, |item, ctx| {
        Box::pin(async move { Ok(vec![write_copy(&item, &ctx, "txt")?]) })
    })
}

fn entries(folder: &Path) -> BTreeSet<String> {
    fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect()
}

fn names(names: &[&str]) -> BTreeSet<String> {
    names.iter().map(|name| (*name).to_owned()).collect()
}

fn output_paths(outputs: &[Output]) -> Vec<PathBuf> {
    outputs.iter().map(|output| output.path.clone()).collect()
}

async fn run_to_end(
    queue: &Queue,
    tool: &str,
    paths: Vec<PathBuf>,
    output_folder: Option<PathBuf>,
) -> Job {
    let job_id = queue
        .submit(tool, JobOrigin::User, paths, json!({}), output_folder)
        .await
        .unwrap();
    wait_for_end(queue, &job_id).await
}

#[tokio::test(start_paused = true)]
async fn compressed_report_is_written_next_to_it_and_the_original_is_unchanged() {
    let queue = queue(vec![pdf_compress()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let report = folder.path().join("report.pdf");
    fs::write(&report, "%PDF-1.7\nthe report\n").unwrap();
    let bytes_before = fs::read(&report).unwrap();
    let modified_before = fs::metadata(&report).unwrap().modified().unwrap();

    let job = run_to_end(&queue, "pdf_compress", vec![report.clone()], None).await;

    let compressed = folder.path().join("report-compressed.pdf");
    assert_eq!(job.items[0].state, ItemState::Done);
    assert_eq!(
        output_paths(&job.items[0].outputs),
        std::slice::from_ref(&compressed)
    );
    assert_eq!(fs::read(&compressed).unwrap(), bytes_before);
    assert_eq!(fs::read(&report).unwrap(), bytes_before);
    assert_eq!(
        fs::metadata(&report).unwrap().modified().unwrap(),
        modified_before
    );
    assert_eq!(
        entries(folder.path()),
        names(&["report.pdf", "report-compressed.pdf"])
    );
}

#[tokio::test(start_paused = true)]
async fn existing_output_gets_a_number_instead_of_being_overwritten() {
    let queue = queue(vec![pdf_compress()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let report = folder.path().join("report.pdf");
    fs::write(&report, "%PDF-1.7\nthe report\n").unwrap();
    let earlier = folder.path().join("report-compressed.pdf");
    fs::write(&earlier, "an earlier result").unwrap();

    let second = run_to_end(&queue, "pdf_compress", vec![report.clone()], None).await;
    let third = run_to_end(&queue, "pdf_compress", vec![report.clone()], None).await;

    assert_eq!(
        output_paths(&second.items[0].outputs),
        [folder.path().join("report-compressed (2).pdf")]
    );
    assert_eq!(
        output_paths(&third.items[0].outputs),
        [folder.path().join("report-compressed (3).pdf")]
    );
    assert_eq!(fs::read_to_string(&earlier).unwrap(), "an earlier result");
}

#[tokio::test(start_paused = true)]
async fn cancelled_or_failing_job_leaves_nothing_in_the_destination_folder() {
    let breaking = probe("text_break", Resource::Cpu, |item, ctx| {
        Box::pin(async move {
            // Kept until the item stops, so that its partial file exists meanwhile.
            let _output = write_copy(&item, &ctx, "txt")?;
            let name = item
                .path
                .file_name()
                .unwrap()
                .to_string_lossy()
                .into_owned();
            if name.contains("panic") {
                panic!("a bug in an operation");
            }
            if name.contains("broken") {
                return Err(OpError::new("file-damaged"));
            }
            loop {
                ctx.check_cancelled()?;
                sleep(Duration::from_millis(10)).await;
            }
        })
    });
    let queue = queue(vec![breaking], &Recorder::default());

    let failing = tempfile::tempdir().unwrap();
    let originals = ["broken.txt".to_owned(), "panic.txt".to_owned()];
    let paths = text_files(failing.path(), &originals);
    let job = run_to_end(&queue, "text_break", paths, None).await;
    assert_eq!(job.state, JobState::Failed);
    assert_eq!(entries(failing.path()), names(&["broken.txt", "panic.txt"]));

    let cancelled = tempfile::tempdir().unwrap();
    let paths = text_files(cancelled.path(), &["long.txt".to_owned()]);
    let job_id = queue
        .submit("text_break", JobOrigin::User, paths, json!({}), None)
        .await
        .unwrap();
    // The partial file exists, hidden, while the item runs.
    while entries(cancelled.path()).len() < 2 {
        sleep(Duration::from_millis(5)).await;
    }
    assert!(
        entries(cancelled.path())
            .iter()
            .any(|name| name.starts_with(".socle-") && name.ends_with(".part"))
    );
    queue.cancel(&job_id).unwrap();
    let job = wait_for_end(&queue, &job_id).await;
    assert_eq!(job.state, JobState::Cancelled);
    assert_eq!(entries(cancelled.path()), names(&["long.txt"]));
}

#[tokio::test(start_paused = true)]
async fn job_larger_than_the_free_disk_space_is_refused_before_any_work() {
    let started = Arc::new(AtomicUsize::new(0));
    let video = |id, output_size| -> Box<dyn Operation> {
        let started = Arc::clone(&started);
        Box::new(Probe {
            id,
            resource: Resource::Media,
            accepts: &[FileKind::Unknown],
            output_size: Some(output_size),
            run: Box::new(move |_item, _ctx| {
                started.fetch_add(1, Ordering::SeqCst);
                Box::pin(async { Ok(Vec::new()) })
            }),
        })
    };
    let recorder = Recorder::default();
    let queue = queue(
        vec![video("video_huge", u64::MAX), video("video_small", 1)],
        &recorder,
    );
    let folder = tempfile::tempdir().unwrap();
    let paths = text_files(folder.path(), &["holiday.txt".to_owned()]);

    let refused = queue
        .submit(
            "video_huge",
            JobOrigin::User,
            paths.clone(),
            json!({}),
            None,
        )
        .await
        .unwrap_err();

    assert_eq!(refused.code, "disk-full");
    assert!(queue.list().is_empty());
    assert!(recorder.events().is_empty());
    assert_eq!(started.load(Ordering::SeqCst), 0);

    let job = run_to_end(&queue, "video_small", paths, None).await;
    assert_eq!(job.state, JobState::Done);
    assert_eq!(started.load(Ordering::SeqCst), 1);
}

#[tokio::test(start_paused = true)]
async fn outputs_go_to_the_folder_chosen_in_settings() {
    let queue = queue(vec![text_compress()], &Recorder::default());
    let originals = tempfile::tempdir().unwrap();
    let chosen = tempfile::tempdir().unwrap();
    let paths = text_files(originals.path(), &["notes.txt".to_owned()]);

    let job = run_to_end(
        &queue,
        "text_compress",
        paths.clone(),
        Some(chosen.path().to_path_buf()),
    )
    .await;

    assert_eq!(
        output_paths(&job.items[0].outputs),
        [chosen.path().join("notes-compressed.txt")]
    );
    assert_eq!(entries(originals.path()), names(&["notes.txt"]));

    let missing = chosen.path().join("removed");
    let refused = queue
        .submit(
            "text_compress",
            JobOrigin::User,
            paths,
            json!({}),
            Some(missing),
        )
        .await
        .unwrap_err();
    assert_eq!(refused.code, "folder-unavailable");
}

// Renames run on the blocking thread pool, so the renames of items that end together run at the
// same time on any runtime.
#[tokio::test]
async fn two_items_wanting_the_same_name_get_different_numbers() {
    const ITEMS: usize = 8;
    // `Network` runs two items at a time on every computer; the barrier makes each pair end
    // together, so their outputs are renamed at the same moment.
    let barrier = Arc::new(Barrier::new(2));
    let racing = probe("text_race", Resource::Network, move |item, ctx| {
        let barrier = Arc::clone(&barrier);
        Box::pin(async move {
            let output = write_copy(&item, &ctx, "txt")?;
            barrier.wait().await;
            Ok(vec![output])
        })
    });
    let queue = queue(vec![racing], &Recorder::default());
    let root = tempfile::tempdir().unwrap();
    let chosen = tempfile::tempdir().unwrap();
    let paths: Vec<PathBuf> = (0..ITEMS)
        .map(|index| {
            let folder = root.path().join(index.to_string());
            fs::create_dir(&folder).unwrap();
            let path = folder.join("report.txt");
            fs::write(&path, format!("report {index}")).unwrap();
            path
        })
        .collect();

    let job = run_to_end(
        &queue,
        "text_race",
        paths,
        Some(chosen.path().to_path_buf()),
    )
    .await;

    assert_eq!(job.state, JobState::Done);
    let mut expected = names(&["report-compressed.txt"]);
    expected.extend((2..=ITEMS).map(|number| format!("report-compressed ({number}).txt")));
    assert_eq!(entries(chosen.path()), expected);
    let contents: BTreeSet<String> = job
        .items
        .iter()
        .map(|item| fs::read_to_string(&item.outputs[0].path).unwrap())
        .collect();
    let written: BTreeSet<String> = (0..ITEMS).map(|index| format!("report {index}")).collect();
    assert_eq!(contents, written);
}

/// Stands in for an operation that runs a sidecar: the "tool" writes the reserved path itself.
fn text_sidecar() -> Box<dyn Operation> {
    probe("text_sidecar", Resource::Media, |item, ctx| {
        Box::pin(async move {
            let reserved = ctx.reserve_output("converted", "txt")?;
            let path = reserved.path().to_path_buf();
            let name = path.file_name().unwrap().to_string_lossy().into_owned();
            assert!(!path.exists(), "the reserved path does not exist yet");
            assert!(name.starts_with(".socle-") && name.ends_with(".part"));
            assert_eq!(path.parent(), item.path.parent());
            fs::write(&path, "written by the tool").unwrap();
            if item.path.to_string_lossy().contains("broken") {
                return Err(OpError::new("file-damaged"));
            }
            Ok(vec![reserved.written()?])
        })
    })
}

#[tokio::test(start_paused = true)]
async fn sidecar_output_is_a_fresh_hidden_path_renamed_like_any_output() {
    let queue = queue(vec![text_sidecar()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let paths = text_files(folder.path(), &["clip.txt".to_owned()]);

    let job = run_to_end(&queue, "text_sidecar", paths, None).await;

    let converted = folder.path().join("clip-converted.txt");
    assert_eq!(job.state, JobState::Done);
    assert_eq!(
        fs::read_to_string(&converted).unwrap(),
        "written by the tool"
    );
    assert_eq!(
        entries(folder.path()),
        names(&["clip.txt", "clip-converted.txt"])
    );
}

#[tokio::test(start_paused = true)]
async fn sidecar_output_of_a_failed_item_is_removed() {
    let queue = queue(vec![text_sidecar()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let paths = text_files(folder.path(), &["broken.txt".to_owned()]);

    let job = run_to_end(&queue, "text_sidecar", paths, None).await;

    assert_eq!(job.state, JobState::Failed);
    assert_eq!(entries(folder.path()), names(&["broken.txt"]));
}

#[tokio::test(start_paused = true)]
async fn cancelled_batch_keeps_finished_files_and_leaves_no_partial_file() {
    let batch = probe("text_batch", Resource::Cpu, |item, ctx| {
        Box::pin(async move {
            let output = write_copy(&item, &ctx, "txt")?;
            if !item.path.to_string_lossy().contains("long") {
                return Ok(vec![output]);
            }
            loop {
                ctx.check_cancelled()?;
                sleep(Duration::from_millis(10)).await;
            }
        })
    });
    let queue = queue(vec![batch], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let paths = text_files(
        folder.path(),
        &["quick.txt".to_owned(), "long.txt".to_owned()],
    );
    let job_id = queue
        .submit("text_batch", JobOrigin::User, paths, json!({}), None)
        .await
        .unwrap();
    // The quick item is done and the long one has its partial file.
    while !entries(folder.path()).contains("quick-compressed.txt")
        || !entries(folder.path())
            .iter()
            .any(|name| name.starts_with(".socle-") && name.ends_with(".part"))
    {
        sleep(Duration::from_millis(5)).await;
    }

    queue.cancel(&job_id).unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Cancelled);
    assert_eq!(job.items[0].state, ItemState::Done);
    assert_eq!(job.items[1].state, ItemState::Cancelled);
    assert_eq!(
        entries(folder.path()),
        names(&["quick.txt", "long.txt", "quick-compressed.txt"])
    );
}

#[tokio::test(start_paused = true)]
async fn finished_job_lists_output_names_and_sizes_and_the_original_size() {
    let queue = queue(vec![text_compress()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let paths = text_files(folder.path(), &["notes.txt".to_owned()]);

    let job = run_to_end(&queue, "text_compress", paths, None).await;

    assert_eq!(job.items[0].size, 10);
    assert_eq!(
        job.items[0].outputs,
        [Output {
            path: folder.path().join("notes-compressed.txt"),
            size: 10
        }]
    );
    assert!(queue.is_output(&folder.path().join("notes-compressed.txt")));
    assert!(!queue.is_output(&folder.path().join("notes.txt")));
}
