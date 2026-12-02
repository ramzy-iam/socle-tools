use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;

use tokio::sync::Semaphore;
use tokio::task::JoinSet;
use tokio_util::sync::CancellationToken;

use crate::files::{self, CLASSIFY_FAILED, FileKind, MAX_PATHS, TOO_MANY_PATHS};
use crate::job::{
    EventSink, ItemState, Job, JobContext, JobDone, JobEvent, JobFailed, JobItem, JobItemState,
    JobState,
};
use crate::lock;
use crate::operation::{Item, OpError, Operation, Output, Resource};
use crate::progress::ProgressThrottle;
use crate::registry::Registry;

pub const UNKNOWN_TOOL: &str = "unknown-tool";
pub const FILE_KIND_NOT_ACCEPTED: &str = "file-kind-not-accepted";
pub const JOB_NO_FILES: &str = "job-no-files";
pub const JOB_UNKNOWN: &str = "job-unknown";
pub const JOB_FAILED: &str = "job-failed";
pub const OPERATION_PANICKED: &str = "operation-panicked";

/// How many items of one resource kind run at the same time, across every job
/// (ARCHITECTURE §5.3).
pub fn parallel_items(resource: Resource) -> usize {
    match resource {
        Resource::Cpu => thread::available_parallelism()
            .map_or(1, |cores| cores.get().saturating_sub(1))
            .max(1),
        // FFmpeg already uses every core.
        Resource::Media => 1,
        Resource::Network => 2,
        Resource::Ai => 1,
    }
}

/// The one queue for jobs from the interface and from assistants. Must be used inside a Tokio
/// runtime: each job runs as its own task.
pub struct Queue {
    shared: Arc<Shared>,
}

struct Shared {
    registry: Arc<Registry>,
    slots: Slots,
    jobs: Mutex<Vec<Arc<JobRecord>>>,
    events: EventSink,
    next_id: AtomicU64,
}

/// One semaphore per resource kind, shared by every job.
struct Slots {
    cpu: Arc<Semaphore>,
    media: Arc<Semaphore>,
    network: Arc<Semaphore>,
    ai: Arc<Semaphore>,
}

impl Slots {
    fn new() -> Self {
        let slots = |resource| Arc::new(Semaphore::new(parallel_items(resource)));
        Self {
            cpu: slots(Resource::Cpu),
            media: slots(Resource::Media),
            network: slots(Resource::Network),
            ai: slots(Resource::Ai),
        }
    }

    fn of(&self, resource: Resource) -> Arc<Semaphore> {
        let semaphore = match resource {
            Resource::Cpu => &self.cpu,
            Resource::Media => &self.media,
            Resource::Network => &self.network,
            Resource::Ai => &self.ai,
        };
        Arc::clone(semaphore)
    }
}

struct JobRecord {
    job: Mutex<Job>,
    cancellation: CancellationToken,
}

impl JobRecord {
    fn id(&self) -> String {
        lock(&self.job).id.clone()
    }

    fn start_item(&self, index: usize) -> JobItemState {
        let mut job = lock(&self.job);
        job.state = JobState::Running;
        set_item_state(&mut job, index, ItemState::Running)
    }

    fn finish_item(&self, index: usize, outcome: ItemOutcome) -> JobItemState {
        let (state, outputs) = outcome.into_parts();
        let mut job = lock(&self.job);
        if let Some(item) = job.items.get_mut(index) {
            item.outputs = outputs;
        }
        set_item_state(&mut job, index, state)
    }

    /// Cancelled if any item was cancelled, otherwise done if any item is done, otherwise failed.
    fn finish(&self) -> (String, JobState) {
        let mut job = lock(&self.job);
        let has = |wanted: fn(&ItemState) -> bool| job.items.iter().any(|item| wanted(&item.state));
        let state = if has(|state| matches!(state, ItemState::Cancelled)) {
            JobState::Cancelled
        } else if has(|state| matches!(state, ItemState::Done)) {
            JobState::Done
        } else {
            JobState::Failed
        };
        job.state = state;
        (job.id.clone(), state)
    }
}

fn set_item_state(job: &mut Job, index: usize, state: ItemState) -> JobItemState {
    if let Some(item) = job.items.get_mut(index) {
        item.state = state.clone();
    }
    JobItemState {
        job_id: job.id.clone(),
        item: index,
        state,
    }
}

enum ItemOutcome {
    Done(Vec<Output>),
    Failed(OpError),
    Cancelled,
}

impl ItemOutcome {
    fn into_parts(self) -> (ItemState, Vec<Output>) {
        match self {
            Self::Done(outputs) => (ItemState::Done, outputs),
            Self::Failed(error) => (ItemState::Failed { error }, Vec::new()),
            Self::Cancelled => (ItemState::Cancelled, Vec::new()),
        }
    }
}

impl Queue {
    pub fn new(registry: Arc<Registry>, events: EventSink) -> Self {
        Self {
            shared: Arc::new(Shared {
                registry,
                slots: Slots::new(),
                jobs: Mutex::new(Vec::new()),
                events,
                next_id: AtomicU64::new(1),
            }),
        }
    }

    /// Checks the tool, the options and every file before anything is queued, then returns the
    /// job id at once; the job runs in the background.
    pub async fn submit(
        &self,
        tool_id: &str,
        paths: Vec<PathBuf>,
        options: serde_json::Value,
    ) -> Result<String, OpError> {
        let operation = self
            .shared
            .registry
            .find(tool_id)
            .ok_or_else(|| OpError::new(UNKNOWN_TOOL))?;
        if paths.is_empty() {
            return Err(OpError::new(JOB_NO_FILES));
        }
        if paths.len() > MAX_PATHS {
            return Err(OpError::new(TOO_MANY_PATHS));
        }
        operation.check_options(&options)?;
        let items = classify_items(paths, operation.accepts()).await?;

        let id = self
            .shared
            .next_id
            .fetch_add(1, Ordering::Relaxed)
            .to_string();
        let record = Arc::new(JobRecord {
            job: Mutex::new(Job {
                id: id.clone(),
                tool_id: operation.id(),
                state: JobState::Queued,
                items: items.iter().map(queued_item).collect(),
            }),
            cancellation: CancellationToken::new(),
        });
        lock(&self.shared.jobs).push(Arc::clone(&record));
        tracing::info!(job = %id, operation = operation.id(), items = items.len(), "job queued");
        tokio::spawn(run_job(
            Arc::clone(&self.shared),
            record,
            operation,
            items,
            options,
        ));
        Ok(id)
    }

    /// Items not started yet never start; running items stop at their next step. Cancelling a
    /// finished job changes nothing.
    pub fn cancel(&self, job_id: &str) -> Result<(), OpError> {
        let jobs = lock(&self.shared.jobs);
        let record = jobs
            .iter()
            .find(|record| lock(&record.job).id == job_id)
            .ok_or_else(|| OpError::new(JOB_UNKNOWN))?;
        record.cancellation.cancel();
        tracing::info!(job = %job_id, "job cancelled");
        Ok(())
    }

    /// Every job still in the queue, in the order they were submitted.
    pub fn list(&self) -> Vec<Job> {
        lock(&self.shared.jobs)
            .iter()
            .map(|record| lock(&record.job).clone())
            .collect()
    }

    /// Forgets the finished jobs; the ones queued or running stay.
    pub fn clear_finished(&self) {
        lock(&self.shared.jobs).retain(|record| !lock(&record.job).state.is_finished());
    }
}

fn queued_item(item: &Item) -> JobItem {
    JobItem {
        path: item.path.clone(),
        state: ItemState::Queued,
        outputs: Vec::new(),
    }
}

/// Reading the first bytes of each file blocks: it runs off the async runtime.
async fn classify_items(
    paths: Vec<PathBuf>,
    accepts: &'static [FileKind],
) -> Result<Vec<Item>, OpError> {
    tokio::task::spawn_blocking(move || {
        paths
            .into_iter()
            .map(|path| classify_item(path, accepts))
            .collect()
    })
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "files not classified");
        OpError::new(CLASSIFY_FAILED)
    })?
}

fn classify_item(path: PathBuf, accepts: &[FileKind]) -> Result<Item, OpError> {
    let kind = files::classify(&path).map_err(|error| {
        tracing::debug!(path = ?path, error = ?error, "file refused");
        OpError::new(error.code())
    })?;
    if !accepts.contains(&kind) {
        tracing::debug!(path = ?path, kind = ?kind, "file kind not accepted");
        return Err(OpError::new(FILE_KIND_NOT_ACCEPTED));
    }
    Ok(Item { path, kind })
}

async fn run_job(
    shared: Arc<Shared>,
    record: Arc<JobRecord>,
    operation: Arc<dyn Operation>,
    items: Vec<Item>,
    options: serde_json::Value,
) {
    let progress = Arc::new(ProgressThrottle::new(
        record.id(),
        Arc::clone(&shared.events),
    ));
    let forwarding = tokio::spawn({
        let progress = Arc::clone(&progress);
        async move { progress.forward().await }
    });

    let slots = shared.slots.of(operation.resource());
    let mut runs = JoinSet::new();
    for (index, item) in items.into_iter().enumerate() {
        runs.spawn(run_item(ItemRun {
            record: Arc::clone(&record),
            operation: Arc::clone(&operation),
            slots: Arc::clone(&slots),
            progress: Arc::clone(&progress),
            index,
            item,
            options: options.clone(),
        }));
    }
    while let Some(joined) = runs.join_next().await {
        if let Err(error) = joined {
            tracing::error!(operation = operation.id(), error = %error, "item task stopped");
        }
    }

    progress.stop();
    if let Err(error) = forwarding.await {
        tracing::error!(error = %error, "progress forwarding stopped");
    }
    let (job_id, state) = record.finish();
    tracing::info!(job = %job_id, state = ?state, "job finished");
    match state {
        JobState::Done => (shared.events)(JobEvent::Done(JobDone { job_id })),
        JobState::Failed => (shared.events)(JobEvent::Failed(JobFailed { job_id })),
        JobState::Queued | JobState::Running | JobState::Cancelled => {}
    }
}

struct ItemRun {
    record: Arc<JobRecord>,
    operation: Arc<dyn Operation>,
    slots: Arc<Semaphore>,
    progress: Arc<ProgressThrottle>,
    index: usize,
    item: Item,
    options: serde_json::Value,
}

async fn run_item(run: ItemRun) {
    let outcome = item_outcome(&run).await;
    let event = run.record.finish_item(run.index, outcome);
    run.progress.send_item_state(event);
}

async fn item_outcome(run: &ItemRun) -> ItemOutcome {
    let cancellation = run.record.cancellation.clone();
    let permit = tokio::select! {
        biased;
        () = cancellation.cancelled() => return ItemOutcome::Cancelled,
        permit = Arc::clone(&run.slots).acquire_owned() => permit,
    };
    // The semaphores are never closed; an error here would be a bug in the queue.
    let Ok(_permit) = permit else {
        tracing::error!(operation = run.operation.id(), "resource slot unavailable");
        return ItemOutcome::Failed(OpError::new(JOB_FAILED));
    };
    if cancellation.is_cancelled() {
        return ItemOutcome::Cancelled;
    }
    run.progress
        .send_item_state(run.record.start_item(run.index));

    let ctx = JobContext::new(run.index, cancellation.clone(), Arc::clone(&run.progress));
    let operation = Arc::clone(&run.operation);
    let item = run.item.clone();
    let options = run.options.clone();
    // Its own task, so that a panic in an operation fails this item only.
    let finished = tokio::spawn(async move { operation.run(item, options, &ctx).await }).await;
    match finished {
        Ok(Ok(outputs)) => ItemOutcome::Done(outputs),
        Ok(Err(_)) if cancellation.is_cancelled() => ItemOutcome::Cancelled,
        Ok(Err(error)) => {
            tracing::debug!(
                operation = run.operation.id(),
                code = error.code,
                "item failed"
            );
            ItemOutcome::Failed(error)
        }
        Err(error) => {
            tracing::error!(operation = run.operation.id(), error = %error, "operation panicked");
            ItemOutcome::Failed(OpError::new(OPERATION_PANICKED))
        }
    }
}
