// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

#[allow(dead_code)]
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
    assert_eq!(job.items[0].state, ItemState::Done { notice: None });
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
    assert_eq!(job.items[0].state, ItemState::Done { notice: None });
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
            size: 10,
            kept_original: false,
        }]
    );
    assert!(queue.is_output(&folder.path().join("notes-compressed.txt")));
    assert!(!queue.is_output(&folder.path().join("notes.txt")));
}

#[cfg(debug_assertions)]
#[tokio::test(start_paused = true)]
async fn batch_of_twenty_with_two_damaged_writes_eighteen_results_and_lists_the_two_failures() {
    let queue = Queue::new(
        Arc::new(socle_engine::registry::Registry::builtin().unwrap()),
        Recorder::default().sink(),
    );
    let folder = tempfile::tempdir().unwrap();
    let names: Vec<String> = (0..20)
        .map(|index| match index {
            3 | 11 => format!("photo-{index}-fail.txt"),
            _ => format!("photo-{index}.txt"),
        })
        .collect();
    let paths = text_files(folder.path(), &names);

    let job_id = queue
        .submit(
            "test_wait",
            JobOrigin::User,
            paths,
            json!({ "seconds": 1 }),
            None,
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    let written: Vec<&PathBuf> = job
        .items
        .iter()
        .flat_map(|item| &item.outputs)
        .map(|output| &output.path)
        .collect();
    assert_eq!(written.len(), 18);
    assert!(written.iter().all(|path| path.is_file()));
    let failed: Vec<(usize, &str)> = job
        .items
        .iter()
        .enumerate()
        .filter_map(|(index, item)| match &item.state {
            ItemState::Failed { error } => Some((index, error.code)),
            _ => None,
        })
        .collect();
    assert_eq!(failed, [(3, "test-wait-failed"), (11, "test-wait-failed")]);
    assert_eq!(job.state, JobState::Done);
}

/// Fails on a file that says "broken", so a test can mend the file and retry it.
fn copy_unless_broken() -> Box<dyn Operation> {
    probe("text_mend", Resource::Cpu, |item, ctx| {
        Box::pin(async move {
            if fs::read_to_string(&item.path).unwrap() == "broken" {
                return Err(OpError::new("file-damaged"));
            }
            Ok(vec![write_copy(&item, &ctx, "txt")?])
        })
    })
}

#[tokio::test(start_paused = true)]
async fn retry_runs_only_the_failed_item_again_into_the_same_folder() {
    let queue = queue(vec![copy_unless_broken()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let results = tempfile::tempdir().unwrap();
    let paths = text_files(
        folder.path(),
        &["good.txt".to_owned(), "bad.txt".to_owned()],
    );
    fs::write(&paths[1], "broken").unwrap();
    let first = run_to_end(
        &queue,
        "text_mend",
        paths.clone(),
        Some(results.path().to_path_buf()),
    )
    .await;
    assert!(matches!(first.items[1].state, ItemState::Failed { .. }));

    fs::write(&paths[1], "mended").unwrap();
    let retried_id = queue
        .retry(&first.id, &paths, JobOrigin::User)
        .await
        .unwrap();
    let retried = wait_for_end(&queue, &retried_id).await;

    let retried_paths: Vec<&PathBuf> = retried.items.iter().map(|item| &item.path).collect();
    assert_eq!(retried_paths, [&paths[1]]);
    assert_eq!(retried.items[0].state, ItemState::Done { notice: None });
    assert_eq!(
        retried.items[0].outputs[0].path.parent(),
        Some(results.path())
    );
    assert_eq!(entries(results.path()).len(), 2);
}

#[tokio::test(start_paused = true)]
async fn removing_one_finished_job_leaves_the_others_and_touches_no_file() {
    let queue = queue(vec![text_compress()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let paths = text_files(folder.path(), &["a.txt".to_owned(), "b.txt".to_owned()]);
    let first = run_to_end(&queue, "text_compress", paths[..1].to_vec(), None).await;
    let second = run_to_end(&queue, "text_compress", paths[1..].to_vec(), None).await;
    let files_before = entries(folder.path());
    let result = first.items[0].outputs[0].path.clone();
    let bytes_before = fs::read(&result).unwrap();

    queue.remove_finished(&first.id).unwrap();

    let listed: Vec<String> = queue.list().into_iter().map(|job| job.id).collect();
    assert_eq!(listed, [second.id]);
    assert_eq!(entries(folder.path()), files_before);
    assert_eq!(fs::read(&result).unwrap(), bytes_before);
}

#[tokio::test(start_paused = true)]
async fn clearing_the_finished_jobs_touches_no_file() {
    let queue = queue(vec![text_compress()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let paths = text_files(folder.path(), &["a.txt".to_owned(), "b.txt".to_owned()]);
    run_to_end(&queue, "text_compress", paths[..1].to_vec(), None).await;
    run_to_end(&queue, "text_compress", paths[1..].to_vec(), None).await;
    let files_before = entries(folder.path());

    queue.clear_finished();

    assert!(queue.list().is_empty());
    assert_eq!(entries(folder.path()), files_before);
}

#[tokio::test(start_paused = true)]
async fn retry_refuses_a_path_that_did_not_fail_in_that_job() {
    let queue = queue(vec![copy_unless_broken()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let paths = text_files(folder.path(), &["good.txt".to_owned()]);
    let job = run_to_end(&queue, "text_mend", paths.clone(), None).await;

    let elsewhere = folder.path().join("other.txt");
    let refused = queue
        .retry(&job.id, &[paths[0].clone(), elsewhere], JobOrigin::User)
        .await
        .unwrap_err();

    assert_eq!(refused.code, "nothing-to-retry");
    assert_eq!(queue.list().len(), 1);
}
