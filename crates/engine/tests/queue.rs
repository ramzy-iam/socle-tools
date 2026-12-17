// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

// Every test but the two-second cancel runs on Tokio's paused clock: sleeps end as soon as nothing
// else can run, so the timings are exact and the tests take no real time.

#[allow(dead_code)]
mod common;

use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use common::{Recorder, probe, queue, text_files, wait_for_end};
use serde_json::json;
use socle_engine::files::FileKind;
use socle_engine::job::{ItemState, JobContext, JobEvent, JobOrigin, JobState, Progress};
use socle_engine::operation::{Item, OpError, Operation, Output, Resource, RunFuture};
use socle_engine::queue::{Queue, parallel_items};
use socle_engine::registry::Registry;
use tempfile::TempDir;
use tokio::time::{Instant, sleep};

fn numbered_files(folder: &TempDir, prefix: &str, count: usize) -> Vec<PathBuf> {
    let names: Vec<String> = (0..count)
        .map(|index| format!("{prefix}-{index}.txt"))
        .collect();
    text_files(folder.path(), &names)
}

/// Counts the items running at the same time and remembers the highest count.
#[derive(Default)]
struct Concurrency {
    running: AtomicUsize,
    highest: AtomicUsize,
}

impl Concurrency {
    fn enter(&self) {
        let running = self.running.fetch_add(1, Ordering::SeqCst) + 1;
        self.highest.fetch_max(running, Ordering::SeqCst);
    }

    fn leave(&self) {
        self.running.fetch_sub(1, Ordering::SeqCst);
    }
}

fn counting(
    id: &'static str,
    resource: Resource,
    concurrency: &Arc<Concurrency>,
) -> Box<dyn Operation> {
    let concurrency = Arc::clone(concurrency);
    probe(id, resource, move |_item, _ctx| {
        let concurrency = Arc::clone(&concurrency);
        Box::pin(async move {
            concurrency.enter();
            sleep(Duration::from_millis(50)).await;
            concurrency.leave();
            Ok(Vec::new())
        })
    })
}

#[tokio::test(start_paused = true)]
async fn each_resource_kind_respects_its_limit_of_parallel_items() {
    let kinds = [
        ("probe_cpu", Resource::Cpu),
        ("probe_media", Resource::Media),
        ("probe_network", Resource::Network),
        ("probe_ai", Resource::Ai),
    ];
    let counters: Vec<Arc<Concurrency>> = kinds.iter().map(|_| Arc::default()).collect();
    let operations = kinds
        .iter()
        .zip(&counters)
        .map(|((id, resource), counter)| counting(id, *resource, counter))
        .collect();
    let recorder = Recorder::default();
    let queue = queue(operations, &recorder);
    let folder = tempfile::tempdir().unwrap();

    // Two jobs per kind with more items between them than the limit: the limit is shared by
    // every job of the same kind.
    let mut job_ids = Vec::new();
    for (id, resource) in kinds {
        let half = parallel_items(resource) / 2 + 1;
        for job in 0..2 {
            let paths = numbered_files(&folder, &format!("{id}-{job}"), half + 1);
            job_ids.push(
                queue
                    .submit(id, JobOrigin::User, paths, json!({}), None)
                    .await
                    .unwrap(),
            );
        }
    }
    for job_id in &job_ids {
        assert_eq!(wait_for_end(&queue, job_id).await.state, JobState::Done);
    }

    for ((id, resource), counter) in kinds.iter().zip(&counters) {
        assert_eq!(
            counter.highest.load(Ordering::SeqCst),
            parallel_items(*resource),
            "{id}"
        );
    }
    assert_eq!(parallel_items(Resource::Media), 1);
    assert_eq!(parallel_items(Resource::Network), 2);
    assert_eq!(parallel_items(Resource::Ai), 1);
    let cores = std::thread::available_parallelism().unwrap().get();
    assert_eq!(
        parallel_items(Resource::Cpu),
        cores.saturating_sub(1).max(1)
    );
}

#[tokio::test(start_paused = true)]
async fn progress_reaches_the_interface_at_most_ten_times_a_second() {
    // 500 reports per item, one every 2 ms: fifty times more than the interface may receive.
    let reporting = probe("probe_progress", Resource::Cpu, |_item, ctx| {
        Box::pin(async move {
            for step in 1..=500u16 {
                sleep(Duration::from_millis(2)).await;
                ctx.report(Progress::Percent(u8::try_from(step / 5).unwrap()));
            }
            Ok(Vec::new())
        })
    });
    let recorder = Recorder::default();
    let queue = queue(vec![reporting], &recorder);
    let folder = tempfile::tempdir().unwrap();

    let job_id = queue
        .submit(
            "probe_progress",
            JobOrigin::User,
            numbered_files(&folder, "a", 2),
            json!({}),
            None,
        )
        .await
        .unwrap();
    wait_for_end(&queue, &job_id).await;

    let sent: Vec<Instant> = recorder
        .events()
        .into_iter()
        .filter_map(|(at, event)| matches!(event, JobEvent::Progress(_)).then_some(at))
        .collect();
    assert!(sent.len() >= 9, "only {} progress events", sent.len());
    for pair in sent.windows(2) {
        assert!(
            pair[1] - pair[0] >= Duration::from_millis(100),
            "two progress events {:?} apart",
            pair[1] - pair[0]
        );
    }
}

#[tokio::test(start_paused = true)]
async fn cancelled_job_stops_rust_work_at_the_next_step() {
    let steps = Arc::new(AtomicUsize::new(0));
    let stepping = {
        let steps = Arc::clone(&steps);
        probe("probe_steps", Resource::Cpu, move |_item, ctx| {
            let steps = Arc::clone(&steps);
            Box::pin(async move {
                for _ in 0..1000 {
                    ctx.check_cancelled()?;
                    steps.fetch_add(1, Ordering::SeqCst);
                    sleep(Duration::from_millis(10)).await;
                }
                Ok(Vec::new())
            })
        })
    };
    let recorder = Recorder::default();
    let queue = queue(vec![stepping], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let job_id = queue
        .submit(
            "probe_steps",
            JobOrigin::User,
            numbered_files(&folder, "a", 1),
            json!({}),
            None,
        )
        .await
        .unwrap();

    while steps.load(Ordering::SeqCst) < 3 {
        sleep(Duration::from_millis(5)).await;
    }
    queue.cancel(&job_id).unwrap();
    let steps_at_cancel = steps.load(Ordering::SeqCst);
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(steps.load(Ordering::SeqCst), steps_at_cancel);
    assert_eq!(job.state, JobState::Cancelled);
    assert_eq!(job.items[0].state, ItemState::Cancelled);
    let job_events: Vec<JobEvent> = recorder
        .events()
        .into_iter()
        .map(|(_, event)| event)
        .filter(|event| matches!(event, JobEvent::Done(_) | JobEvent::Failed(_)))
        .collect();
    assert!(job_events.is_empty());
}

#[tokio::test(start_paused = true)]
async fn cancelled_job_never_starts_its_waiting_items() {
    let started = Arc::new(AtomicUsize::new(0));
    let waiting = {
        let started = Arc::clone(&started);
        probe("probe_ai", Resource::Ai, move |_item, ctx| {
            started.fetch_add(1, Ordering::SeqCst);
            Box::pin(async move {
                loop {
                    ctx.check_cancelled()?;
                    sleep(Duration::from_millis(10)).await;
                }
            })
        })
    };
    let recorder = Recorder::default();
    let queue = queue(vec![waiting], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let job_id = queue
        .submit(
            "probe_ai",
            JobOrigin::User,
            numbered_files(&folder, "a", 3),
            json!({}),
            None,
        )
        .await
        .unwrap();

    while started.load(Ordering::SeqCst) == 0 {
        sleep(Duration::from_millis(5)).await;
    }
    queue.cancel(&job_id).unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(started.load(Ordering::SeqCst), 1);
    let states: Vec<&ItemState> = job.items.iter().map(|item| &item.state).collect();
    assert_eq!(states, [&ItemState::Cancelled; 3]);
}

fn failing_on_broken() -> Box<dyn Operation> {
    probe("probe_batch", Resource::Cpu, |item, _ctx| {
        Box::pin(async move {
            sleep(Duration::from_millis(10)).await;
            if item.path.to_string_lossy().contains("broken") {
                return Err(OpError::new("file-damaged"));
            }
            Ok(Vec::new())
        })
    })
}

#[tokio::test(start_paused = true)]
async fn batch_of_ten_with_one_failure_has_nine_done_and_one_failed_with_its_code() {
    let recorder = Recorder::default();
    let queue = queue(vec![failing_on_broken()], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let names: Vec<String> = (0..10)
        .map(|index| match index {
            4 => "photo-broken.txt".to_owned(),
            _ => format!("photo-{index}.txt"),
        })
        .collect();

    let job_id = queue
        .submit(
            "probe_batch",
            JobOrigin::User,
            text_files(folder.path(), &names),
            json!({}),
            None,
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    let done = job
        .items
        .iter()
        .filter(|item| item.state == ItemState::Done { notice: None })
        .count();
    assert_eq!(done, 9);
    let ItemState::Failed { error } = &job.items[4].state else {
        panic!("item 4 is {:?}", job.items[4].state);
    };
    assert_eq!(error.code, "file-damaged");
    assert_eq!(job.state, JobState::Done);

    let events: Vec<JobEvent> = recorder
        .events()
        .into_iter()
        .map(|(_, event)| event)
        .collect();
    let last = events.last().unwrap();
    assert!(matches!(last, JobEvent::Done(done) if done.job_id == job_id));
    let failed_states = events
        .iter()
        .filter(|event| {
            matches!(event, JobEvent::ItemState(state)
                if state.item == 4 && matches!(state.state, ItemState::Failed { .. }))
        })
        .count();
    assert_eq!(failed_states, 1);
}

#[tokio::test(start_paused = true)]
async fn a_file_that_cannot_be_processed_is_skipped_and_the_job_ends_done_with_the_count() {
    let recorder = Recorder::default();
    let queue = queue(vec![failing_on_broken()], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let names = ["a.txt", "b-broken.txt", "c.txt", "d-broken.txt", "e.txt"].map(str::to_owned);

    let job_id = queue
        .submit(
            "probe_batch",
            JobOrigin::User,
            text_files(folder.path(), &names),
            json!({}),
            None,
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Done);
    assert_eq!(job.skipped, 2);
    assert_eq!(job.items.len(), 5);
    let (_, last) = recorder.events().pop().unwrap();
    assert!(matches!(last, JobEvent::Done(done) if done.job_id == job_id && done.skipped == 2));
}

#[tokio::test(start_paused = true)]
async fn a_job_with_every_file_done_skips_none() {
    let recorder = Recorder::default();
    let queue = queue(vec![failing_on_broken()], &recorder);
    let folder = tempfile::tempdir().unwrap();

    let job_id = queue
        .submit(
            "probe_batch",
            JobOrigin::User,
            numbered_files(&folder, "a", 3),
            json!({}),
            None,
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Done);
    assert_eq!(job.skipped, 0);
}

#[tokio::test(start_paused = true)]
async fn retry_on_a_job_with_skipped_files_runs_only_those_again_as_a_new_job() {
    let queue = queue(vec![failing_on_broken()], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let names = ["a.txt", "b-broken.txt", "c.txt", "d-broken.txt"].map(str::to_owned);
    let paths = text_files(folder.path(), &names);
    let first_id = queue
        .submit(
            "probe_batch",
            JobOrigin::User,
            paths.clone(),
            json!({}),
            None,
        )
        .await
        .unwrap();
    let first = wait_for_end(&queue, &first_id).await;
    assert_eq!(first.skipped, 2);

    let skipped: Vec<PathBuf> = vec![paths[1].clone(), paths[3].clone()];
    let retried_id = queue
        .retry(&first_id, &skipped, JobOrigin::User)
        .await
        .unwrap();
    let retried = wait_for_end(&queue, &retried_id).await;

    assert_ne!(retried_id, first_id);
    let retried_paths: Vec<PathBuf> = retried.items.iter().map(|item| item.path.clone()).collect();
    assert_eq!(retried_paths, skipped);
    assert_eq!(queue.list().len(), 2);
}

#[tokio::test(start_paused = true)]
async fn job_with_no_item_done_sends_job_failed() {
    let recorder = Recorder::default();
    let queue = queue(vec![failing_on_broken()], &recorder);
    let folder = tempfile::tempdir().unwrap();

    let job_id = queue
        .submit(
            "probe_batch",
            JobOrigin::User,
            numbered_files(&folder, "broken", 2),
            json!({}),
            None,
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Failed);
    let (_, last) = recorder.events().pop().unwrap();
    assert!(matches!(last, JobEvent::Failed(failed) if failed.job_id == job_id));
}

#[tokio::test(start_paused = true)]
async fn operation_that_panics_fails_its_item_with_operation_panicked() {
    let panicking = probe("probe_panic", Resource::Cpu, |item, _ctx| {
        Box::pin(async move {
            if item.path.to_string_lossy().contains("panic") {
                panic!("a bug in an operation");
            }
            Ok(Vec::new())
        })
    });
    let recorder = Recorder::default();
    let queue = queue(vec![panicking], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let names = ["fine.txt".to_owned(), "panic.txt".to_owned()];

    let job_id = queue
        .submit(
            "probe_panic",
            JobOrigin::User,
            text_files(folder.path(), &names),
            json!({}),
            None,
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.items[0].state, ItemState::Done { notice: None });
    assert_eq!(
        job.items[1].state,
        ItemState::Failed {
            error: OpError::new("operation-panicked")
        }
    );
}

#[tokio::test(start_paused = true)]
async fn finished_jobs_are_cleared_and_running_ones_stay() {
    let steps = probe("probe_steps", Resource::Cpu, |_item, ctx| {
        Box::pin(async move {
            loop {
                ctx.check_cancelled()?;
                sleep(Duration::from_millis(10)).await;
            }
        })
    });
    let recorder = Recorder::default();
    let queue = queue(vec![failing_on_broken(), steps], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let finished = queue
        .submit(
            "probe_batch",
            JobOrigin::User,
            numbered_files(&folder, "a", 1),
            json!({}),
            None,
        )
        .await
        .unwrap();
    wait_for_end(&queue, &finished).await;
    let running = queue
        .submit(
            "probe_steps",
            JobOrigin::User,
            numbered_files(&folder, "b", 1),
            json!({}),
            None,
        )
        .await
        .unwrap();

    queue.clear_finished();

    let listed: Vec<String> = queue.list().into_iter().map(|job| job.id).collect();
    assert_eq!(listed, std::slice::from_ref(&running));
    queue.cancel(&running).unwrap();
}

#[tokio::test(start_paused = true)]
async fn removing_a_running_job_is_refused_and_an_unknown_one_is_not_found() {
    let steps = probe("probe_steps", Resource::Cpu, |_item, ctx| {
        Box::pin(async move {
            loop {
                ctx.check_cancelled()?;
                sleep(Duration::from_millis(10)).await;
            }
        })
    });
    let queue = queue(vec![steps], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let running = queue
        .submit(
            "probe_steps",
            JobOrigin::User,
            numbered_files(&folder, "a", 1),
            json!({}),
            None,
        )
        .await
        .unwrap();

    assert_eq!(
        queue.remove_finished(&running).unwrap_err().code,
        "job-not-finished"
    );
    assert_eq!(queue.remove_finished("42").unwrap_err().code, "job-unknown");
    assert_eq!(queue.list().len(), 1);
    queue.cancel(&running).unwrap();
}

async fn refusal(
    queue: &Queue,
    tool: &str,
    paths: Vec<PathBuf>,
    options: serde_json::Value,
) -> &'static str {
    queue
        .submit(tool, JobOrigin::User, paths, options, None)
        .await
        .unwrap_err()
        .code
}

#[tokio::test(start_paused = true)]
async fn start_is_refused_before_anything_is_queued() {
    let recorder = Recorder::default();
    let queue = queue(vec![failing_on_broken()], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let text = numbered_files(&folder, "a", 1);
    let pdf = folder.path().join("report.pdf");
    fs::write(&pdf, "%PDF-1.7\n").unwrap();

    assert_eq!(
        refusal(&queue, "pdf_missing", text.clone(), json!({})).await,
        "unknown-tool"
    );
    assert_eq!(
        refusal(&queue, "probe_batch", Vec::new(), json!({})).await,
        "job-no-files"
    );
    assert_eq!(
        refusal(
            &queue,
            "probe_batch",
            vec![text[0].clone(); 1001],
            json!({})
        )
        .await,
        "too-many-paths"
    );
    assert_eq!(
        refusal(
            &queue,
            "probe_batch",
            text.clone(),
            json!({ "quality": 80 })
        )
        .await,
        "options-invalid"
    );
    assert_eq!(
        refusal(&queue, "probe_batch", text.clone(), json!("fast")).await,
        "options-invalid"
    );
    assert_eq!(
        refusal(&queue, "probe_batch", vec![text[0].clone(), pdf], json!({})).await,
        "file-kind-not-accepted"
    );
    assert_eq!(
        refusal(
            &queue,
            "probe_batch",
            vec![folder.path().join("missing.txt")],
            json!({})
        )
        .await,
        "file-unreadable"
    );
    assert!(queue.list().is_empty());
    assert!(recorder.events().is_empty());
}

#[tokio::test(start_paused = true)]
async fn unknown_job_cannot_be_cancelled() {
    let recorder = Recorder::default();
    let queue = queue(Vec::new(), &recorder);

    assert_eq!(queue.cancel("42").unwrap_err().code, "job-unknown");
}

#[cfg(debug_assertions)]
#[tokio::test(start_paused = true)]
async fn test_operation_fails_a_file_named_fail_with_its_code() {
    let recorder = Recorder::default();
    let queue = Queue::new(Arc::new(Registry::builtin().unwrap()), recorder.sink());
    let folder = tempfile::tempdir().unwrap();
    let names = ["photo.txt".to_owned(), "fail.txt".to_owned()];

    let job_id = queue
        .submit(
            "test_wait",
            JobOrigin::User,
            text_files(folder.path(), &names),
            json!({ "seconds": 1 }),
            None,
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.items[0].state, ItemState::Done { notice: None });
    let copy = folder.path().join("photo-waited.txt");
    assert_eq!(
        job.items[0].outputs,
        [Output {
            path: copy.clone(),
            size: 10,
            kept_original: false,
        }]
    );
    assert_eq!(fs::read_to_string(copy).unwrap(), "plain text");
    assert_eq!(
        job.items[1].state,
        ItemState::Failed {
            error: OpError::new("test-wait-failed")
        }
    );
    assert!(job.items[1].outputs.is_empty());
    assert_eq!(
        refusal(
            &queue,
            "test_wait",
            text_files(folder.path(), &names),
            json!({ "seconds": 0 })
        )
        .await,
        "options-invalid"
    );
}

#[cfg(debug_assertions)]
#[tokio::test(start_paused = true)]
async fn started_job_is_listed_with_its_tool_files_and_progress() {
    let recorder = Recorder::default();
    let queue = Queue::new(Arc::new(Registry::builtin().unwrap()), recorder.sink());
    let folder = tempfile::tempdir().unwrap();
    let paths = text_files(folder.path(), &["one.txt".to_owned(), "two.txt".to_owned()]);

    let job_id = queue
        .submit(
            "test_wait",
            JobOrigin::User,
            paths.clone(),
            json!({ "seconds": 1 }),
            None,
        )
        .await
        .unwrap();

    let job = queue
        .list()
        .into_iter()
        .find(|job| job.id == job_id)
        .unwrap();
    assert_eq!(job.tool_id, "test_wait");
    let listed: Vec<PathBuf> = job.items.iter().map(|item| item.path.clone()).collect();
    assert_eq!(listed, paths);

    wait_for_end(&queue, &job_id).await;

    let progress = recorder
        .events()
        .into_iter()
        .filter(|(_, event)| matches!(event, JobEvent::Progress(p) if p.job_id == job_id))
        .count();
    assert!(progress > 0, "no progress event for the job");
}

#[cfg(debug_assertions)]
#[tokio::test(start_paused = true)]
async fn second_job_runs_while_the_first_is_still_running() {
    let recorder = Recorder::default();
    let queue = Queue::new(Arc::new(Registry::builtin().unwrap()), recorder.sink());
    let folder = tempfile::tempdir().unwrap();

    let first = queue
        .submit(
            "test_wait",
            JobOrigin::User,
            text_files(folder.path(), &["first.txt".to_owned()]),
            json!({ "seconds": 5 }),
            None,
        )
        .await
        .unwrap();
    let second = queue
        .submit(
            "test_wait",
            JobOrigin::User,
            text_files(folder.path(), &["second.txt".to_owned()]),
            json!({ "seconds": 5 }),
            None,
        )
        .await
        .unwrap();

    let deadline = Instant::now() + Duration::from_secs(2);
    loop {
        let jobs = queue.list();
        let running = |id: &str| {
            jobs.iter()
                .any(|job| job.id == id && job.state == JobState::Running)
        };
        if running(&first) && running(&second) {
            break;
        }
        assert!(
            Instant::now() < deadline,
            "the second job did not run while the first was still running"
        );
        sleep(Duration::from_millis(10)).await;
    }

    let listed: Vec<String> = queue.list().into_iter().map(|job| job.id).collect();
    assert!(listed.contains(&first));
    assert!(listed.contains(&second));

    queue.cancel(&first).unwrap();
    queue.cancel(&second).unwrap();
    wait_for_end(&queue, &first).await;
    wait_for_end(&queue, &second).await;
}

#[cfg(debug_assertions)]
#[tokio::test(start_paused = true)]
async fn job_started_by_an_assistant_is_listed_with_the_assistant_origin() {
    let recorder = Recorder::default();
    let queue = Queue::new(Arc::new(Registry::builtin().unwrap()), recorder.sink());
    let folder = tempfile::tempdir().unwrap();

    let assistant = queue
        .submit(
            "test_wait",
            JobOrigin::Assistant,
            text_files(folder.path(), &["assistant.txt".to_owned()]),
            json!({ "seconds": 1 }),
            None,
        )
        .await
        .unwrap();
    let user = queue
        .submit(
            "test_wait",
            JobOrigin::User,
            text_files(folder.path(), &["user.txt".to_owned()]),
            json!({ "seconds": 1 }),
            None,
        )
        .await
        .unwrap();

    let jobs = queue.list();
    let origin = |id: &str| {
        jobs.iter()
            .find(|job| job.id == id)
            .map(|job| job.origin)
            .unwrap()
    };
    assert_eq!(origin(&assistant), JobOrigin::Assistant);
    assert_eq!(origin(&user), JobOrigin::User);
}

// On the real clock: the two seconds are the user's, not Tokio's.
#[tokio::test]
async fn running_job_cancelled_stops_within_two_seconds_and_is_marked_cancelled() {
    let started = Arc::new(AtomicUsize::new(0));
    let slow = {
        let started = Arc::clone(&started);
        probe("probe_slow", Resource::Cpu, move |_item, ctx| {
            started.fetch_add(1, Ordering::SeqCst);
            Box::pin(async move {
                loop {
                    ctx.check_cancelled()?;
                    sleep(Duration::from_millis(200)).await;
                }
            })
        })
    };
    let recorder = Recorder::default();
    let queue = queue(vec![slow], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let job_id = queue
        .submit(
            "probe_slow",
            JobOrigin::User,
            numbered_files(&folder, "a", 1),
            json!({}),
            None,
        )
        .await
        .unwrap();
    while started.load(Ordering::SeqCst) == 0 {
        sleep(Duration::from_millis(5)).await;
    }

    let cancelled_at = std::time::Instant::now();
    queue.cancel(&job_id).unwrap();
    let job = tokio::time::timeout(Duration::from_secs(2), wait_for_end(&queue, &job_id))
        .await
        .expect("the job was still running two seconds after Cancel");

    assert!(cancelled_at.elapsed() < Duration::from_secs(2));
    assert_eq!(job.state, JobState::Cancelled);
    assert_eq!(job.items[0].state, ItemState::Cancelled);
}

type CombinedRun = Box<dyn Fn(Vec<Item>, JobContext) -> RunFuture<'static> + Send + Sync>;

/// An operation that combines every file of a job, with its work given by each test.
struct Combining {
    run: CombinedRun,
}

impl Operation for Combining {
    fn id(&self) -> &'static str {
        "probe_combine"
    }

    fn accepts(&self) -> &'static [FileKind] {
        &[FileKind::Unknown]
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::json_schema!({ "type": "object" })
    }

    fn check_options(&self, _options: &serde_json::Value) -> Result<(), OpError> {
        Ok(())
    }

    fn resource(&self) -> Resource {
        Resource::Cpu
    }

    fn run<'a>(
        &'a self,
        item: Item,
        _options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        (self.run)(vec![item], ctx.clone())
    }

    fn combines_inputs(&self) -> bool {
        true
    }

    fn run_combined<'a>(
        &'a self,
        items: Vec<Item>,
        _options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        (self.run)(items, ctx.clone())
    }
}

fn combining(
    run: impl Fn(Vec<Item>, JobContext) -> RunFuture<'static> + Send + Sync + 'static,
) -> Box<dyn Operation> {
    Box::new(Combining { run: Box::new(run) })
}

async fn combine(queue: &Queue, paths: Vec<PathBuf>) -> String {
    queue
        .submit("probe_combine", JobOrigin::User, paths, json!({}), None)
        .await
        .unwrap()
}

#[tokio::test(start_paused = true)]
async fn combining_job_runs_once_on_every_file_in_order_and_gives_one_output() {
    let calls = Arc::new(Mutex::new(Vec::new()));
    let joining = {
        let calls = Arc::clone(&calls);
        combining(move |items, ctx| {
            calls.lock().unwrap().push(
                items
                    .iter()
                    .map(|item| item.path.clone())
                    .collect::<Vec<_>>(),
            );
            Box::pin(async move {
                let mut output = ctx.create_output("joined", "txt")?;
                for item in &items {
                    output.write_all(&fs::read(&item.path).unwrap()).unwrap();
                }
                ctx.report(Progress::Percent(100));
                sleep(Duration::from_millis(50)).await;
                Ok(vec![output])
            })
        })
    };
    let recorder = Recorder::default();
    let queue = queue(vec![joining], &recorder);
    let first = tempfile::tempdir().unwrap();
    let other = tempfile::tempdir().unwrap();
    let mut paths = text_files(first.path(), &["c.txt".to_owned()]);
    paths.extend(text_files(
        other.path(),
        &["a.txt".to_owned(), "b.txt".to_owned()],
    ));

    let job_id = combine(&queue, paths.clone()).await;
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(*calls.lock().unwrap(), [paths]);
    assert_eq!(job.state, JobState::Done);
    let states: Vec<&ItemState> = job.items.iter().map(|item| &item.state).collect();
    assert_eq!(states, [&ItemState::Done { notice: None }; 3]);
    let outputs: Vec<&Output> = job.items.iter().flat_map(|item| &item.outputs).collect();
    assert_eq!(outputs.len(), 1);
    assert_eq!(
        job.items[0].outputs[0].path,
        first.path().join("c-joined.txt")
    );
    assert_eq!(
        fs::read_to_string(first.path().join("c-joined.txt")).unwrap(),
        "plain text".repeat(3)
    );
    let reported: Vec<usize> = recorder
        .events()
        .into_iter()
        .filter_map(|(_, event)| match event {
            JobEvent::Progress(progress) => Some(progress.items),
            _ => None,
        })
        .flatten()
        .map(|progress| progress.item)
        .collect();
    assert_eq!(reported, [0, 1, 2]);
}

#[tokio::test(start_paused = true)]
async fn failed_combining_job_fails_every_item_with_the_same_error_and_keeps_no_output() {
    let failing = combining(|_items, ctx| {
        Box::pin(async move {
            let mut output = ctx.create_output("joined", "txt")?;
            output.write_all(b"half").unwrap();
            let mut error = OpError::new("pdf-encrypted");
            error.args.insert("name", "b.txt".to_owned());
            Err(error)
        })
    });
    let recorder = Recorder::default();
    let queue = queue(vec![failing], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let paths = numbered_files(&folder, "a", 3);

    let job_id = combine(&queue, paths).await;
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Failed);
    assert_eq!(job.skipped, 0);
    for item in &job.items {
        let ItemState::Failed { error } = &item.state else {
            panic!("item is {:?}", item.state);
        };
        assert_eq!(error.code, "pdf-encrypted");
        assert_eq!(error.args["name"], "b.txt");
    }
    assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 3);
    let (_, last) = recorder.events().pop().unwrap();
    assert!(matches!(last, JobEvent::Failed(failed) if failed.job_id == job_id));
}

#[tokio::test(start_paused = true)]
async fn cancelled_combining_job_stops_at_the_next_step_and_cancels_every_item() {
    let steps = Arc::new(AtomicUsize::new(0));
    let stepping = {
        let steps = Arc::clone(&steps);
        combining(move |items, ctx| {
            let steps = Arc::clone(&steps);
            Box::pin(async move {
                let output = ctx.create_output("joined", "txt")?;
                for _ in &items {
                    ctx.check_cancelled()?;
                    steps.fetch_add(1, Ordering::SeqCst);
                    sleep(Duration::from_millis(10)).await;
                }
                Ok(vec![output])
            })
        })
    };
    let recorder = Recorder::default();
    let queue = queue(vec![stepping], &recorder);
    let folder = tempfile::tempdir().unwrap();
    let job_id = combine(&queue, numbered_files(&folder, "a", 100)).await;

    while steps.load(Ordering::SeqCst) < 3 {
        sleep(Duration::from_millis(5)).await;
    }
    queue.cancel(&job_id).unwrap();
    let steps_at_cancel = steps.load(Ordering::SeqCst);
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(steps.load(Ordering::SeqCst), steps_at_cancel);
    assert_eq!(job.state, JobState::Cancelled);
    assert!(
        job.items
            .iter()
            .all(|item| item.state == ItemState::Cancelled)
    );
    assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 100);
}

#[tokio::test(start_paused = true)]
async fn failed_combining_job_is_retried_whole_in_its_order() {
    let joining = combining(|items, ctx| {
        Box::pin(async move {
            if items
                .iter()
                .any(|item| fs::read_to_string(&item.path).unwrap() == "broken")
            {
                return Err(OpError::new("file-damaged"));
            }
            Ok(vec![ctx.create_output("joined", "txt")?])
        })
    });
    let queue = queue(vec![joining], &Recorder::default());
    let folder = tempfile::tempdir().unwrap();
    let paths = numbered_files(&folder, "a", 3);
    fs::write(&paths[1], "broken").unwrap();
    let first = wait_for_end(&queue, &combine(&queue, paths.clone()).await).await;
    assert_eq!(first.state, JobState::Failed);

    fs::write(&paths[1], "mended").unwrap();
    let retried_id = queue
        .retry(&first.id, &paths[1..2], JobOrigin::User)
        .await
        .unwrap();
    let retried = wait_for_end(&queue, &retried_id).await;

    let retried_paths: Vec<PathBuf> = retried.items.iter().map(|item| item.path.clone()).collect();
    assert_eq!(retried_paths, paths);
    assert_eq!(retried.state, JobState::Done);
}
