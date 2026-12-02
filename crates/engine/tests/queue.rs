// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

// Every test runs on Tokio's paused clock: sleeps end as soon as nothing else can run, so the
// timings are exact and the tests take no real time.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Deserialize;
use serde_json::json;
use socle_engine::files::FileKind;
use socle_engine::job::{EventSink, ItemState, Job, JobContext, JobEvent, JobState, Progress};
use socle_engine::operation::{Item, OpError, Operation, Resource, RunFuture, parse_options};
use socle_engine::queue::{Queue, parallel_items};
use socle_engine::registry::Registry;
use tempfile::TempDir;
use tokio::time::{Instant, sleep};

type Run = Box<dyn Fn(Item, JobContext) -> RunFuture<'static> + Send + Sync>;

/// An operation whose work is given by each test. It accepts text files and no options.
struct Probe {
    id: &'static str,
    resource: Resource,
    run: Run,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct NoOptions {}

impl Operation for Probe {
    fn id(&self) -> &'static str {
        self.id
    }

    fn accepts(&self) -> &'static [FileKind] {
        &[FileKind::Unknown]
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::json_schema!({ "type": "object" })
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        parse_options::<NoOptions>(options).map(drop)
    }

    fn resource(&self) -> Resource {
        self.resource
    }

    fn run<'a>(
        &'a self,
        item: Item,
        _options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        (self.run)(item, ctx.clone())
    }
}

fn probe(
    id: &'static str,
    resource: Resource,
    run: impl Fn(Item, JobContext) -> RunFuture<'static> + Send + Sync + 'static,
) -> Box<dyn Operation> {
    Box::new(Probe {
        id,
        resource,
        run: Box::new(run),
    })
}

/// Every event with the time it was sent.
#[derive(Clone, Default)]
struct Recorder {
    events: Arc<Mutex<Vec<(Instant, JobEvent)>>>,
}

impl Recorder {
    fn sink(&self) -> EventSink {
        let events = Arc::clone(&self.events);
        Arc::new(move |event| events.lock().unwrap().push((Instant::now(), event)))
    }

    fn events(&self) -> Vec<(Instant, JobEvent)> {
        self.events.lock().unwrap().clone()
    }
}

fn queue(operations: Vec<Box<dyn Operation>>, recorder: &Recorder) -> Queue {
    Queue::new(
        Arc::new(Registry::new(operations).unwrap()),
        recorder.sink(),
    )
}

/// Text files, which the engine classifies as `unknown`.
fn text_files(folder: &Path, names: &[String]) -> Vec<PathBuf> {
    names
        .iter()
        .map(|name| {
            let path = folder.join(name);
            fs::write(&path, "plain text").unwrap();
            path
        })
        .collect()
}

fn numbered_files(folder: &TempDir, prefix: &str, count: usize) -> Vec<PathBuf> {
    let names: Vec<String> = (0..count)
        .map(|index| format!("{prefix}-{index}.txt"))
        .collect();
    text_files(folder.path(), &names)
}

async fn wait_for_end(queue: &Queue, job_id: &str) -> Job {
    loop {
        let job = queue
            .list()
            .into_iter()
            .find(|job| job.id == job_id)
            .unwrap();
        if job.state.is_finished() {
            return job;
        }
        sleep(Duration::from_millis(10)).await;
    }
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
            job_ids.push(queue.submit(id, paths, json!({})).await.unwrap());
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
        .submit("probe_progress", numbered_files(&folder, "a", 2), json!({}))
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
        .submit("probe_steps", numbered_files(&folder, "a", 1), json!({}))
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
        .submit("probe_ai", numbered_files(&folder, "a", 3), json!({}))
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
        .submit("probe_batch", text_files(folder.path(), &names), json!({}))
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    let done = job
        .items
        .iter()
        .filter(|item| item.state == ItemState::Done)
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
async fn job_with_no_item_done_sends_job_failed() {
    let recorder = Recorder::default();
    let queue = queue(vec![failing_on_broken()], &recorder);
    let folder = tempfile::tempdir().unwrap();

    let job_id = queue
        .submit(
            "probe_batch",
            numbered_files(&folder, "broken", 2),
            json!({}),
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
        .submit("probe_panic", text_files(folder.path(), &names), json!({}))
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.items[0].state, ItemState::Done);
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
        .submit("probe_batch", numbered_files(&folder, "a", 1), json!({}))
        .await
        .unwrap();
    wait_for_end(&queue, &finished).await;
    let running = queue
        .submit("probe_steps", numbered_files(&folder, "b", 1), json!({}))
        .await
        .unwrap();

    queue.clear_finished();

    let listed: Vec<String> = queue.list().into_iter().map(|job| job.id).collect();
    assert_eq!(listed, std::slice::from_ref(&running));
    queue.cancel(&running).unwrap();
}

async fn refusal(
    queue: &Queue,
    tool: &str,
    paths: Vec<PathBuf>,
    options: serde_json::Value,
) -> &'static str {
    queue.submit(tool, paths, options).await.unwrap_err().code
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
            text_files(folder.path(), &names),
            json!({ "seconds": 1 }),
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.items[0].state, ItemState::Done);
    assert_eq!(
        job.items[1].state,
        ItemState::Failed {
            error: OpError::new("test-wait-failed")
        }
    );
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
