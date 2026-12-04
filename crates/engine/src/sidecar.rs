use std::path::Path;
use std::sync::OnceLock;

use socle_sidecar::{Invocation, Runner, SidecarError};

use crate::job::{CANCELLED, JobContext, Progress};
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
    let Some(runner) = RUNNER.get() else {
        tracing::error!(operation, "sidecar runner not set");
        return Err(OpError::new(TOOL_MISSING));
    };
    runner
        .run(invocation, ctx.cancellation(), |percent| {
            ctx.report(Progress::Percent(percent));
        })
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
    let Some(runner) = RUNNER.get() else {
        tracing::error!(operation, "sidecar runner not set");
        return Err(OpError::new(TOOL_MISSING));
    };
    runner
        .describe(input, ctx.cancellation())
        .await
        .map_err(|error| op_error(operation, &error))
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
        SidecarError::Cancelled { .. } => CANCELLED,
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

    use socle_sidecar::{Pins, Tool};
    use tokio_util::sync::CancellationToken;

    use super::*;
    use crate::progress::ProgressThrottle;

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
