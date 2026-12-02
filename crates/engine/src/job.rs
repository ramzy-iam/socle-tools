use std::path::PathBuf;
use std::sync::Arc;

use serde::Serialize;
use tokio_util::sync::CancellationToken;
use ts_rs::TS;

use crate::operation::{OpError, Output};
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

/// The state of one item; a failed item carries its error, so one broken file does not stop a
/// batch.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "state", rename_all = "lowercase")]
pub enum ItemState {
    Queued,
    Running,
    Done,
    Failed { error: OpError },
    Cancelled,
}

/// How far an item is: a percentage from 0 to 100, or unknown when the tool cannot tell.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "type", content = "value", rename_all = "lowercase")]
pub enum Progress {
    Percent(u8),
    Unknown,
}

/// A job as `list_jobs` returns it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct Job {
    pub id: String,
    pub tool_id: &'static str,
    pub state: JobState,
    pub items: Vec<JobItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct JobItem {
    pub path: PathBuf,
    pub state: ItemState,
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

/// Sent when a job ends with at least one item done.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct JobDone {
    pub job_id: String,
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

/// What an operation gets to report progress and notice cancellation, for one item.
#[derive(Clone)]
pub struct JobContext {
    item: usize,
    cancellation: CancellationToken,
    progress: Arc<ProgressThrottle>,
}

impl JobContext {
    pub(crate) fn new(
        item: usize,
        cancellation: CancellationToken,
        progress: Arc<ProgressThrottle>,
    ) -> Self {
        Self {
            item,
            cancellation,
            progress,
        }
    }

    /// Never blocks: the queue keeps the latest value and sends it when the throttle allows.
    pub fn report(&self, progress: Progress) {
        let progress = match progress {
            Progress::Percent(value) => Progress::Percent(value.min(100)),
            Progress::Unknown => Progress::Unknown,
        };
        self.progress.report(self.item, progress);
    }

    /// Called between steps: once the job is cancelled, the operation returns this error and
    /// stops.
    pub fn check_cancelled(&self) -> Result<(), OpError> {
        if self.cancellation.is_cancelled() {
            return Err(OpError::new(CANCELLED));
        }
        Ok(())
    }

    /// For work that cannot check between steps itself: the sidecar runner (FND-05) waits on it
    /// to kill the tool with its process tree.
    pub fn cancellation(&self) -> &CancellationToken {
        &self.cancellation
    }
}
