use std::ops::Range;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Serialize;
use tokio_util::sync::CancellationToken;
use ts_rs::TS;

use crate::operation::{OpError, Output};
use crate::output::{self, OutputFile, OutputFolder, ReservedOutput};
use crate::progress::ProgressThrottle;

pub const CANCELLED: &str = "cancelled";

/// The state of a job (ARCHITECTURE §5.3).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum JobState {
    Queued,
    Running,
    Done,
    Failed,
    Cancelled,
}

impl JobState {
    pub fn is_finished(self) -> bool {
        matches!(self, Self::Done | Self::Failed | Self::Cancelled)
    }
}

/// Who started the job; assistant jobs are shown with an "Assistant" label in the queue.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum JobOrigin {
    User,
    Assistant,
}

/// The state of one item; a failed item carries its error, so one broken file does not stop a
/// batch.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "state", rename_all = "lowercase")]
pub enum ItemState {
    Queued,
    Running,
    Done {
        /// Why a done item has no output: `not-smaller` when the result would not have been
        /// lighter than the original, so none was kept. Absent otherwise.
        #[serde(skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        notice: Option<OpError>,
    },
    Failed {
        error: OpError,
    },
    Cancelled,
}

/// How far an item is: a percentage from 0 to 100, or unknown when the tool cannot tell.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "type", content = "value", rename_all = "lowercase")]
pub enum Progress {
    Percent(u8),
    Unknown,
    /// A download with a known percentage, its speed in bytes per second and the seconds left,
    /// either of which may be unknown.
    Downloading {
        percent: u8,
        #[ts(type = "number | null")]
        speed_bps: Option<u64>,
        #[ts(type = "number | null")]
        eta_seconds: Option<u64>,
    },
    /// The pieces are downloaded and being put together; the percentage is unknown.
    Finishing,
}

impl Progress {
    /// `done` steps out of `total`.
    pub fn of(done: usize, total: usize) -> Self {
        Self::Percent(u8::try_from(done * 100 / total.max(1)).unwrap_or(100))
    }
}

/// A job as `list_jobs` returns it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct Job {
    pub id: String,
    pub tool_id: &'static str,
    pub origin: JobOrigin,
    pub state: JobState,
    /// Once the job is done: how many of its files could not be processed and were skipped
    /// ("N of M skipped", M being `items.len()`). Zero until then, and for a job that failed or
    /// was cancelled, whose items carry their own errors.
    pub skipped: usize,
    pub items: Vec<JobItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct JobItem {
    pub path: PathBuf,
    /// The size of the original in bytes, so the interface can show what a job saved.
    #[ts(type = "number")]
    pub size: u64,
    pub state: ItemState,
    /// In a job that combines its files into one (merge), that output is on the first item.
    pub outputs: Vec<Output>,
}

/// The latest progress of some items of a job, sent at most ten times a second per job.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct JobProgress {
    pub job_id: String,
    pub items: Vec<ItemProgress>,
}

/// The progress of one item, named by its index in the job.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct ItemProgress {
    pub item: usize,
    pub progress: Progress,
}

/// Sent when an item starts and when it ends.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct JobItemState {
    pub job_id: String,
    pub item: usize,
    pub state: ItemState,
}

/// Sent when a job ends with at least one item done; `skipped` is the number of items that
/// failed (see [`Job::skipped`]).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct JobDone {
    pub job_id: String,
    pub skipped: usize,
}

/// Sent when a job ends with no item done; each failed item carries its own error code.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct JobFailed {
    pub job_id: String,
}

/// What the queue tells the interface. A cancelled job sends no job event of its own: the
/// interface marks it cancelled when it asks, and its items send their cancelled state.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum JobEvent {
    Progress(JobProgress),
    ItemState(JobItemState),
    Done(JobDone),
    Failed(JobFailed),
}

/// Receives every job event; the app forwards them to the interface.
pub type EventSink = Arc<dyn Fn(JobEvent) + Send + Sync>;

/// What an operation gets, for one item or for every item of a combining job, to report
/// progress, notice cancellation and create its outputs.
#[derive(Clone)]
pub struct JobContext {
    /// The indices of the items this run works on; a combining run reports for each of them.
    items: Range<usize>,
    cancellation: CancellationToken,
    progress: Arc<ProgressThrottle>,
    original: PathBuf,
    destination: PathBuf,
}

impl JobContext {
    pub(crate) fn new(
        items: Range<usize>,
        cancellation: CancellationToken,
        progress: Arc<ProgressThrottle>,
        original: PathBuf,
        destination: PathBuf,
    ) -> Self {
        Self {
            items,
            cancellation,
            progress,
            original,
            destination,
        }
    }

    /// The one way to produce a file: `report.pdf` with `("compressed", "pdf")` becomes
    /// `report-compressed.pdf` in the destination folder once the item succeeds (ARCHITECTURE
    /// §5.2). `extension` has no dot; an empty one gives a name without extension. Creating the
    /// partial file is a single quick call on the file system.
    pub fn create_output(&self, action: &str, extension: &str) -> Result<OutputFile, OpError> {
        OutputFile::create(&self.destination, &self.original, action, extension)
    }

    /// The same, for an output a sidecar writes: a fresh hidden path that does not exist yet,
    /// given to the runner, then turned into an [`OutputFile`] with `written` once the tool has
    /// succeeded.
    pub fn reserve_output(&self, action: &str, extension: &str) -> Result<ReservedOutput, OpError> {
        ReservedOutput::reserve(&self.destination, &self.original, action, extension)
    }

    /// A new folder inside the destination, named `name` (or `name (2)`, `name (3)` when the name
    /// is taken), for an operation that writes several files per item, such as one PDF per page.
    /// Files are created in it with [`OutputFolder::create_file`] and get their final names by the
    /// same rules as `create_output`. When the item fails or is cancelled, the folder and
    /// everything written in it are removed (ARCHITECTURE §5.2).
    pub fn create_output_folder(&self, name: &str) -> Result<OutputFolder, OpError> {
        OutputFolder::create(&self.destination, &self.original, name)
    }

    /// The folder the item's outputs go to, for an operation that keeps its own temporary files
    /// beside them (a two-pass video's statistics) or a sidecar that names its own files there
    /// (yt-dlp).
    pub fn destination(&self) -> &Path {
        &self.destination
    }

    /// A file a sidecar wrote in [`destination`](Self::destination) under a hidden name the
    /// operation chose so that a later run can resume it, given the final name
    /// `<name>.<extension>` once the item succeeds, never replacing a file (ARCHITECTURE §5.2).
    pub fn adopt_output(
        &self,
        written: &Path,
        name: &str,
        extension: &str,
    ) -> Result<OutputFile, OpError> {
        output::adopt(written, &self.destination, name, extension)
    }

    /// Never blocks: the queue keeps the latest value and sends it when the throttle allows.
    pub fn report(&self, progress: Progress) {
        let progress = match progress {
            Progress::Percent(value) => Progress::Percent(value.min(100)),
            Progress::Downloading {
                percent,
                speed_bps,
                eta_seconds,
            } => Progress::Downloading {
                percent: percent.min(100),
                speed_bps,
                eta_seconds,
            },
            Progress::Unknown => Progress::Unknown,
            Progress::Finishing => Progress::Finishing,
        };
        for item in self.items.clone() {
            self.progress.report(item, progress);
        }
    }

    /// Called between steps: once the job is cancelled, the operation returns this error and
    /// stops.
    pub fn check_cancelled(&self) -> Result<(), OpError> {
        if self.cancellation.is_cancelled() {
            return Err(OpError::new(CANCELLED));
        }
        Ok(())
    }

    /// For work that cannot check between steps itself: the sidecar runner waits on it to kill
    /// the tool with its process tree.
    pub fn cancellation(&self) -> &CancellationToken {
        &self.cancellation
    }
}
