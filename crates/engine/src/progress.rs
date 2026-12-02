use std::collections::BTreeMap;
use std::mem;
use std::sync::Mutex;
use std::time::Duration;

use tokio::sync::Notify;
use tokio::time::{Instant, sleep_until};
use tokio_util::sync::CancellationToken;

use crate::job::{EventSink, ItemProgress, JobEvent, JobItemState, JobProgress, Progress};
use crate::lock;

/// At most ten progress events per second per job reach the interface (ARCHITECTURE §5.3).
const INTERVAL: Duration = Duration::from_millis(100);

/// Keeps the latest progress of each item of one job and sends it in one event, at most once
/// per interval. Nothing is lost: a value that arrives too early is sent at the end of the
/// interval, unless a newer one replaces it first.
pub(crate) struct ProgressThrottle {
    job_id: String,
    events: EventSink,
    pending: Mutex<BTreeMap<usize, Progress>>,
    wake: Notify,
    stop: CancellationToken,
}

impl ProgressThrottle {
    pub(crate) fn new(job_id: String, events: EventSink) -> Self {
        Self {
            job_id,
            events,
            pending: Mutex::new(BTreeMap::new()),
            wake: Notify::new(),
            stop: CancellationToken::new(),
        }
    }

    pub(crate) fn report(&self, item: usize, progress: Progress) {
        lock(&self.pending).insert(item, progress);
        self.wake.notify_one();
    }

    /// Sent under the same lock as the progress events, after dropping the item's pending
    /// progress, so that no progress of an item reaches the interface after its final state.
    pub(crate) fn send_item_state(&self, event: JobItemState) {
        let mut pending = lock(&self.pending);
        pending.remove(&event.item);
        (self.events)(JobEvent::ItemState(event));
    }

    /// Runs for the whole job, until [`stop`](Self::stop).
    pub(crate) async fn forward(&self) {
        let mut last_sent: Option<Instant> = None;
        loop {
            tokio::select! {
                biased;
                () = self.stop.cancelled() => return,
                () = self.wake.notified() => {}
            }
            if let Some(last_sent) = last_sent {
                tokio::select! {
                    biased;
                    () = self.stop.cancelled() => return,
                    () = sleep_until(last_sent + INTERVAL) => {}
                }
            }
            if self.send_pending() {
                last_sent = Some(Instant::now());
            }
        }
    }

    pub(crate) fn stop(&self) {
        self.stop.cancel();
    }

    fn send_pending(&self) -> bool {
        let mut pending = lock(&self.pending);
        if pending.is_empty() {
            return false;
        }
        let items = mem::take(&mut *pending)
            .into_iter()
            .map(|(item, progress)| ItemProgress { item, progress })
            .collect();
        (self.events)(JobEvent::Progress(JobProgress {
            job_id: self.job_id.clone(),
            items,
        }));
        true
    }
}
