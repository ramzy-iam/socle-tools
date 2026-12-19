use std::path::Path;
use std::sync::OnceLock;

use socle_sidecar::{Invocation, LinkProblem, Runner, SidecarError, Step, Tool};
use tokio_util::sync::CancellationToken;

use crate::job::{CANCELLED, JobContext, Progress};
use crate::media_download::{
    DOWNLOAD_FAILED, DOWNLOAD_REFUSED, JS_RUNTIME_NEEDED, LINK_PRIVATE, LINK_UNSUPPORTED,
    NETWORK_ERROR,
};
use crate::operation::{FILE_DAMAGED, OpError, TOOL_MISSING};
use crate::queue::JOB_FAILED;

static RUNNER: OnceLock<Runner> = OnceLock::new();

/// Tells the engine how to start the sidecars. The app calls it once at start; a later call is
/// ignored, so that every job uses the same verified folder.
pub fn set_runner(runner: Runner) {
    if RUNNER.set(runner).is_err() {
        tracing::debug!("sidecar runner already set");
    }
}

/// Runs a sidecar for one item through the runner and its guard: its progress goes to the item,
/// and the job's cancellation kills it with its process tree.
pub(crate) async fn run(
    operation: &'static str,
    invocation: Invocation,
    ctx: &JobContext,
) -> Result<(), OpError> {
    run_mapped(operation, invocation, ctx, |percent| percent).await
}

/// Runs one pass of a two-pass operation, mapping the runner's percentage into the pass's half:
/// `base` is 0 for the first pass (0 to 50 %) and 50 for the second (50 to 100 %).
pub(crate) async fn run_half(
    operation: &'static str,
    invocation: Invocation,
    ctx: &JobContext,
    base: u8,
) -> Result<(), OpError> {
    run_mapped(operation, invocation, ctx, |percent| base + percent / 2).await
}

/// Reads the duration of an input, in seconds, so an operation can compute a bitrate before
/// encoding; `None` when FFmpeg cannot tell. Errors map like `run`.
pub(crate) async fn duration(
    operation: &'static str,
    input: &Path,
    ctx: &JobContext,
) -> Result<Option<f64>, OpError> {
    runner(operation)?
        .duration(input, ctx.cancellation())
        .await
        .map_err(|error| op_error(operation, &error))
}

async fn run_mapped(
    operation: &'static str,
    invocation: Invocation,
    ctx: &JobContext,
    map: impl Fn(u8) -> u8 + Send,
) -> Result<(), OpError> {
    capture(operation, invocation, ctx.cancellation(), move |step| {
        if let Some(percent) = step.percent {
            ctx.report(Progress::Percent(map(percent)));
        }
    })
    .await
    .map(drop)
}

/// Like [`run`], returning what the tool printed besides its progress; for work that is not an
/// item of a job (analysing a link), the caller gives the cancellation and the progress. The
/// callback receives each [`Step`], so a download reads its speed, time left and finishing state.
pub(crate) async fn capture(
    operation: &'static str,
    invocation: Invocation,
    cancellation: &CancellationToken,
    on_progress: impl FnMut(Step) + Send,
) -> Result<String, OpError> {
    runner(operation)?
        .capture(invocation, cancellation, on_progress)
        .await
        .map_err(|error| op_error(operation, &error))
}

/// Runs FFmpeg once to read its description of the input, for an operation to decide how to treat
/// it (copy or re-encode, and whether it has a sound at all). Same runner and error mapping as
/// [`run`].
pub(crate) async fn describe(
    operation: &'static str,
    input: &Path,
    ctx: &JobContext,
) -> Result<String, OpError> {
    runner(operation)?
        .describe(input, ctx.cancellation())
        .await
        .map_err(|error| op_error(operation, &error))
}

fn runner(operation: &'static str) -> Result<&'static Runner, OpError> {
    RUNNER.get().ok_or_else(|| {
        tracing::error!(operation, "sidecar runner not set");
        OpError::new(TOOL_MISSING)
    })
}

/// A removed or blocked video gets the same message as a private one: it does not open, and the
/// person can check that in a browser.
fn link_code(problem: LinkProblem) -> &'static str {
    match problem {
        LinkProblem::Unsupported => LINK_UNSUPPORTED,
        LinkProblem::Private | LinkProblem::Unavailable => LINK_PRIVATE,
        LinkProblem::Network => NETWORK_ERROR,
        LinkProblem::NeedsJsRuntime => JS_RUNTIME_NEEDED,
        LinkProblem::Refused => DOWNLOAD_REFUSED,
    }
}

fn op_error(operation: &'static str, error: &SidecarError) -> OpError {
    let code = match error {
        SidecarError::Manifest(_)
        | SidecarError::NotPinned { .. }
        | SidecarError::Missing { .. }
        | SidecarError::Unverified { .. }
        | SidecarError::Start { .. } => {
            tracing::error!(operation, error = %error, "sidecar not started");
            TOOL_MISSING
        }
        // A bug in the operation, never the user's doing: the log names it, the user sees a
        // failed job (ARCHITECTURE §6.1).
        SidecarError::UnsafeArguments { .. } => {
            tracing::error!(operation, error = %error, "sidecar-unsafe-arguments");
            JOB_FAILED
        }
        SidecarError::UnreadableInput { .. } => {
            tracing::debug!(operation, error = %error, "sidecar could not read its input");
            FILE_DAMAGED
        }
        SidecarError::Link { problem, .. } => {
            tracing::info!(operation, error = %error, "link not downloaded");
            link_code(*problem)
        }
        SidecarError::Cancelled { .. } => CANCELLED,
        // yt-dlp failed for a reason it did not name: the link is the likely cause, not a bug.
        SidecarError::Failed { tool, .. } if *tool == Tool::YtDlp => {
            tracing::warn!(operation, error = %error, "sidecar failed");
            DOWNLOAD_FAILED
        }
        SidecarError::Io { .. } | SidecarError::Failed { .. } => {
            tracing::warn!(operation, error = %error, "sidecar failed");
            JOB_FAILED
        }
    };
    OpError::new(code)
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use socle_sidecar::Pins;
    use tokio_util::sync::CancellationToken;

    use super::*;
    use crate::progress::ProgressThrottle;

    #[test]
    fn link_problems_map_to_their_codes() {
        assert_eq!(link_code(LinkProblem::Unsupported), LINK_UNSUPPORTED);
        assert_eq!(link_code(LinkProblem::Private), LINK_PRIVATE);
        assert_eq!(link_code(LinkProblem::Unavailable), LINK_PRIVATE);
        assert_eq!(link_code(LinkProblem::Network), NETWORK_ERROR);
        assert_eq!(link_code(LinkProblem::NeedsJsRuntime), JS_RUNTIME_NEEDED);
        assert_eq!(link_code(LinkProblem::Refused), DOWNLOAD_REFUSED);
    }

    // The only unit test that sets the runner: it is set once per process.
    #[tokio::test]
    async fn missing_qpdf_gives_the_tool_missing_code() {
        let empty = tempfile::tempdir().unwrap();
        set_runner(Runner::new(
            empty.path().to_path_buf(),
            Pins::bundled().unwrap(),
        ));
        let original = empty.path().join("report.pdf");
        let ctx = JobContext::new(
            0..1,
            CancellationToken::new(),
            Arc::new(ProgressThrottle::new("job".to_owned(), Arc::new(|_| {}))),
            original.clone(),
            empty.path().to_path_buf(),
        );
        let invocation = Invocation::new(Tool::Qpdf)
            .input(original)
            .output(empty.path().join(".socle-out.part"));

        let error = run("pdf_compress", invocation, &ctx).await.unwrap_err();

        assert_eq!(error.code, TOOL_MISSING);
    }
}
