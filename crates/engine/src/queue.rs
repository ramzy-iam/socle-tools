use std::fs;
use std::ops::Range;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;

use tokio::sync::Semaphore;
use tokio::task::JoinSet;
use tokio_util::sync::CancellationToken;

use crate::files::{self, CLASSIFY_FAILED, FILE_UNREADABLE, FileKind, MAX_PATHS, TOO_MANY_PATHS};
use crate::job::{
    EventSink, ItemState, Job, JobContext, JobDone, JobEvent, JobFailed, JobItem, JobItemState,
    JobOrigin, JobState,
};
use crate::lock;
use crate::media_download;
use crate::operation::{Item, NOT_SMALLER, OpError, Operation, Output, Resource};
use crate::output::{self, FOLDER_UNAVAILABLE, OutputFile};
use crate::progress::ProgressThrottle;
use crate::registry::Registry;

pub const UNKNOWN_TOOL: &str = "unknown-tool";
pub const FILE_KIND_NOT_ACCEPTED: &str = "file-kind-not-accepted";
pub const JOB_NO_FILES: &str = "job-no-files";
pub const JOB_UNKNOWN: &str = "job-unknown";
pub const JOB_FAILED: &str = "job-failed";
pub const OPERATION_PANICKED: &str = "operation-panicked";
pub const NOTHING_TO_RETRY: &str = "nothing-to-retry";
pub const JOB_NOT_FINISHED: &str = "job-not-finished";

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
    /// Kept so that failed items can run again with the same settings.
    options: serde_json::Value,
    output_folder: Option<PathBuf>,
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
    /// A tool with one result per file skips the files it cannot process, so a done job counts
    /// its failed items as skipped. A combining job gives all its items one state, so it is done
    /// with none skipped, or failed.
    fn finish(&self) -> (String, JobState, usize) {
        let mut job = lock(&self.job);
        let has = |wanted: fn(&ItemState) -> bool| job.items.iter().any(|item| wanted(&item.state));
        let state = if has(|state| matches!(state, ItemState::Cancelled)) {
            JobState::Cancelled
        } else if has(|state| matches!(state, ItemState::Done { .. })) {
            JobState::Done
        } else {
            JobState::Failed
        };
        job.state = state;
        job.skipped = match state {
            JobState::Done => job
                .items
                .iter()
                .filter(|item| matches!(item.state, ItemState::Failed { .. }))
                .count(),
            _ => 0,
        };
        (job.id.clone(), state, job.skipped)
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

#[derive(Clone)]
enum ItemOutcome {
    Done(Vec<Output>),
    /// Done with no output, for the reason the notice gives.
    DoneWithout(OpError),
    Failed(OpError),
    Cancelled,
}

impl ItemOutcome {
    /// What the other items of a combining run end with: the same state, while the outputs stay
    /// with the first item.
    fn without_outputs(&self) -> Self {
        match self {
            Self::Done(_) => Self::Done(Vec::new()),
            Self::DoneWithout(notice) => Self::DoneWithout(notice.clone()),
            Self::Failed(error) => Self::Failed(error.clone()),
            Self::Cancelled => Self::Cancelled,
        }
    }

    fn into_parts(self) -> (ItemState, Vec<Output>) {
        match self {
            Self::Done(outputs) => (ItemState::Done { notice: None }, outputs),
            Self::DoneWithout(notice) => (
                ItemState::Done {
                    notice: Some(notice),
                },
                Vec::new(),
            ),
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

    /// Checks the tool, the options, every file, the destination folder and the free space before
    /// anything is queued, then returns the job id at once; the job runs in the background.
    /// Outputs go to `output_folder`, or next to each original when it is `None`.
    pub async fn submit(
        &self,
        tool_id: &str,
        origin: JobOrigin,
        paths: Vec<PathBuf>,
        options: serde_json::Value,
        output_folder: Option<PathBuf>,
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
        let items = prepare_items(
            Arc::clone(&operation),
            paths,
            options.clone(),
            output_folder.clone(),
        )
        .await?;

        let id = self
            .shared
            .next_id
            .fetch_add(1, Ordering::Relaxed)
            .to_string();
        let record = Arc::new(JobRecord {
            job: Mutex::new(Job {
                id: id.clone(),
                tool_id: operation.id(),
                origin,
                state: JobState::Queued,
                skipped: 0,
                items: items.iter().map(queued_item).collect(),
            }),
            cancellation: CancellationToken::new(),
            options: options.clone(),
            output_folder,
        });
        lock(&self.shared.jobs).push(Arc::clone(&record));
        tracing::info!(
            job = %id,
            operation = operation.id(),
            origin = ?origin,
            items = items.len(),
            "job queued"
        );
        tokio::spawn(run_job(
            Arc::clone(&self.shared),
            record,
            operation,
            items,
            options,
        ));
        Ok(id)
    }

    /// Runs the chosen failed items of a job again, as a new job with the same tool, options and
    /// destination; the items already done stay as they are. Only paths of items that failed in
    /// that job are taken, so a caller cannot slip another file in. A combining job is retried
    /// whole, in its order, once any of its files is chosen: combining only some of them would
    /// give another document.
    pub async fn retry(
        &self,
        job_id: &str,
        paths: &[PathBuf],
        origin: JobOrigin,
    ) -> Result<String, OpError> {
        let (tool_id, failed, options, output_folder) = {
            let jobs = lock(&self.shared.jobs);
            let record = jobs
                .iter()
                .find(|record| lock(&record.job).id == job_id)
                .ok_or_else(|| OpError::new(JOB_UNKNOWN))?;
            let job = lock(&record.job);
            let failed: Vec<&JobItem> = job
                .items
                .iter()
                .filter(|item| matches!(item.state, ItemState::Failed { .. }))
                .collect();
            let chosen = |item: &JobItem| paths.contains(&item.path);
            let whole = failed.iter().any(|item| chosen(item))
                && self
                    .shared
                    .registry
                    .find(job.tool_id)
                    .is_some_and(|operation| operation.combines_inputs());
            let failed: Vec<PathBuf> = failed
                .iter()
                .filter(|item| whole || chosen(item))
                .map(|item| item.path.clone())
                .collect();
            (
                job.tool_id,
                failed,
                record.options.clone(),
                record.output_folder.clone(),
            )
        };
        if failed.is_empty() {
            return Err(OpError::new(NOTHING_TO_RETRY));
        }
        tracing::info!(job = %job_id, items = failed.len(), "failed items retried");
        self.submit(tool_id, origin, failed, options, output_folder)
            .await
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

    /// True when a job still in the queue produced this file, so a path the interface sends can
    /// be checked before it is opened (ARCHITECTURE §12).
    pub fn is_output(&self, path: &Path) -> bool {
        lock(&self.shared.jobs).iter().any(|record| {
            lock(&record.job)
                .items
                .iter()
                .flat_map(|item| &item.outputs)
                .any(|output| output.path == path)
        })
    }

    /// Forgets one finished job. Its result files stay where they are: only the queue's record is
    /// removed.
    pub fn remove_finished(&self, job_id: &str) -> Result<(), OpError> {
        let mut jobs = lock(&self.shared.jobs);
        let position = jobs
            .iter()
            .position(|record| lock(&record.job).id == job_id)
            .ok_or_else(|| OpError::new(JOB_UNKNOWN))?;
        if !lock(&jobs[position].job).state.is_finished() {
            return Err(OpError::new(JOB_NOT_FINISHED));
        }
        jobs.remove(position);
        tracing::info!(job = %job_id, "finished job removed");
        Ok(())
    }

    /// Forgets the finished jobs; the ones queued or running stay.
    pub fn clear_finished(&self) {
        lock(&self.shared.jobs).retain(|record| !lock(&record.job).state.is_finished());
    }
}

/// An input file with the folder its outputs go to.
struct PlannedItem {
    item: Item,
    destination: PathBuf,
}

fn queued_item(planned: &PlannedItem) -> JobItem {
    JobItem {
        path: planned.item.path.clone(),
        size: planned.item.size,
        state: ItemState::Queued,
        outputs: Vec::new(),
    }
}

/// Reading files and folders blocks: it runs off the async runtime.
async fn prepare_items(
    operation: Arc<dyn Operation>,
    paths: Vec<PathBuf>,
    options: serde_json::Value,
    output_folder: Option<PathBuf>,
) -> Result<Vec<PlannedItem>, OpError> {
    if operation.takes_links() {
        return link_items(paths, output_folder);
    }
    tokio::task::spawn_blocking(move || {
        let items = paths
            .into_iter()
            .map(|path| classify_item(path, operation.accepts()))
            .collect::<Result<Vec<Item>, OpError>>()?;
        let planned =
            plan_destinations(items, output_folder.as_deref(), operation.combines_inputs())?;
        check_free_space(operation.as_ref(), &planned, &options)?;
        Ok(planned)
    })
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "files not classified");
        OpError::new(CLASSIFY_FAILED)
    })?
}

/// Each path is a web address to download, checked as one; nothing is read from the disk but the
/// folder, which must be given: a link has no original to sit next to.
fn link_items(
    paths: Vec<PathBuf>,
    output_folder: Option<PathBuf>,
) -> Result<Vec<PlannedItem>, OpError> {
    let Some(destination) = output_folder.filter(|folder| folder.is_dir()) else {
        tracing::debug!("no folder for the downloads");
        return Err(OpError::new(FOLDER_UNAVAILABLE));
    };
    paths
        .into_iter()
        .map(|path| {
            media_download::check_link(&path)?;
            let item = Item {
                path,
                kind: FileKind::Unknown,
                size: 0,
            };
            Ok(PlannedItem {
                item,
                destination: destination.clone(),
            })
        })
        .collect()
}

/// The output of a combining job goes where the first file's would go.
fn plan_destinations(
    items: Vec<Item>,
    output_folder: Option<&Path>,
    combines: bool,
) -> Result<Vec<PlannedItem>, OpError> {
    if output_folder.is_some_and(|folder| !folder.is_dir()) {
        tracing::debug!(folder = ?output_folder, "output folder unavailable");
        return Err(OpError::new(FOLDER_UNAVAILABLE));
    }
    let shared = match items.first() {
        Some(first) if combines => Some(output::destination(output_folder, &first.path)?),
        _ => None,
    };
    items
        .into_iter()
        .map(|item| {
            let destination = match &shared {
                Some(destination) => destination.clone(),
                None => output::destination(output_folder, &item.path)?,
            };
            Ok(PlannedItem { item, destination })
        })
        .collect()
}

/// An operation that cannot estimate the size of its outputs passes without a check.
fn check_free_space(
    operation: &dyn Operation,
    planned: &[PlannedItem],
    options: &serde_json::Value,
) -> Result<(), OpError> {
    let mut needs = Vec::new();
    for PlannedItem { item, destination } in planned {
        if let Some(bytes) = operation.estimate_output_size(item.size, options) {
            needs.push((destination.clone(), bytes));
        }
    }
    output::check_free_space(needs)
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
    let size = fs::metadata(&path)
        .map_err(|error| {
            tracing::debug!(path = ?path, error = %error, "file size not read");
            OpError::new(FILE_UNREADABLE)
        })?
        .len();
    Ok(Item { path, kind, size })
}

async fn run_job(
    shared: Arc<Shared>,
    record: Arc<JobRecord>,
    operation: Arc<dyn Operation>,
    items: Vec<PlannedItem>,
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
    for work in plan_work(items, operation.combines_inputs()) {
        runs.spawn(run_work(WorkRun {
            record: Arc::clone(&record),
            operation: Arc::clone(&operation),
            slots: Arc::clone(&slots),
            progress: Arc::clone(&progress),
            work,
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
    let (job_id, state, skipped) = record.finish();
    tracing::info!(job = %job_id, state = ?state, skipped, "job finished");
    match state {
        JobState::Done => (shared.events)(JobEvent::Done(JobDone { job_id, skipped })),
        JobState::Failed => (shared.events)(JobEvent::Failed(JobFailed { job_id })),
        JobState::Queued | JobState::Running | JobState::Cancelled => {}
    }
}

/// One call of the operation: `run` on one item, or `run_combined` on every item of the job.
struct Work {
    items: Range<usize>,
    inputs: Inputs,
    /// The file the outputs are named after: the item itself, or the first of a combining job.
    original: PathBuf,
    destination: PathBuf,
}

#[derive(Clone)]
enum Inputs {
    One(Item),
    All(Vec<Item>),
}

fn plan_work(items: Vec<PlannedItem>, combines: bool) -> Vec<Work> {
    if !combines {
        return items
            .into_iter()
            .enumerate()
            .map(|(index, PlannedItem { item, destination })| Work {
                items: index..index + 1,
                original: item.path.clone(),
                inputs: Inputs::One(item),
                destination,
            })
            .collect();
    }
    let Some(first) = items.first() else {
        return Vec::new();
    };
    let original = first.item.path.clone();
    let destination = first.destination.clone();
    vec![Work {
        items: 0..items.len(),
        inputs: Inputs::All(items.into_iter().map(|planned| planned.item).collect()),
        original,
        destination,
    }]
}

struct WorkRun {
    record: Arc<JobRecord>,
    operation: Arc<dyn Operation>,
    slots: Arc<Semaphore>,
    progress: Arc<ProgressThrottle>,
    work: Work,
    options: serde_json::Value,
}

/// Every item of the work ends in the same state; the outputs go to the first one.
async fn run_work(run: WorkRun) {
    let outcome = work_outcome(&run).await;
    let others = outcome.without_outputs();
    let Range { start, end } = run.work.items;
    end_item(&run, start, outcome);
    for index in start + 1..end {
        end_item(&run, index, others.clone());
    }
}

fn end_item(run: &WorkRun, index: usize, outcome: ItemOutcome) {
    let event = run.record.finish_item(index, outcome);
    run.progress.send_item_state(event);
}

async fn work_outcome(run: &WorkRun) -> ItemOutcome {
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
    for index in run.work.items.clone() {
        run.progress.send_item_state(run.record.start_item(index));
    }

    let ctx = JobContext::new(
        run.work.items.clone(),
        cancellation.clone(),
        Arc::clone(&run.progress),
        run.work.original.clone(),
        run.work.destination.clone(),
    );
    let operation = Arc::clone(&run.operation);
    let inputs = run.work.inputs.clone();
    let options = run.options.clone();
    // Its own task, so that a panic in an operation fails this work only.
    let finished = tokio::spawn(async move {
        match inputs {
            Inputs::One(item) => operation.run(item, options, &ctx).await,
            Inputs::All(items) => operation.run_combined(items, options, &ctx).await,
        }
    })
    .await;
    match finished {
        // Dropping the outputs of a cancelled item deletes their partial files.
        Ok(Ok(_)) if cancellation.is_cancelled() => ItemOutcome::Cancelled,
        Ok(Ok(files)) => commit(run.operation.id(), files).await,
        Ok(Err(_)) if cancellation.is_cancelled() => ItemOutcome::Cancelled,
        Ok(Err(notice)) if notice.code == NOT_SMALLER => ItemOutcome::DoneWithout(notice),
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

/// Flushing and renaming block: they run off the async runtime.
async fn commit(operation_id: &'static str, files: Vec<OutputFile>) -> ItemOutcome {
    match tokio::task::spawn_blocking(move || output::commit_all(files)).await {
        Ok(Ok(outputs)) => ItemOutcome::Done(outputs),
        Ok(Err(error)) => {
            tracing::debug!(
                operation = operation_id,
                code = error.code,
                "outputs not saved"
            );
            ItemOutcome::Failed(error)
        }
        Err(error) => {
            tracing::error!(operation = operation_id, error = %error, "outputs not saved");
            ItemOutcome::Failed(OpError::new(JOB_FAILED))
        }
    }
}
