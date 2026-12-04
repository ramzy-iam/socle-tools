use std::io;
use std::process::ExitStatus;

use crate::tool::Tool;

/// Why a sidecar did not run to success. The engine turns these into error codes: a missing,
/// unpinned or altered binary is `tool-missing` for the person using the app.
#[derive(Debug, thiserror::Error)]
pub enum SidecarError {
    #[error("deps/sidecars.json is not valid")]
    Manifest(#[source] serde_json::Error),
    #[error("{tool} has no pinned SHA-256 for this system")]
    NotPinned { tool: Tool },
    #[error("{tool} is not in the sidecar folder")]
    Missing {
        tool: Tool,
        #[source]
        source: io::Error,
    },
    #[error("{tool} does not match its pinned SHA-256")]
    Unverified { tool: Tool },
    #[error("{tool} refused before start: {reason}")]
    UnsafeArguments { tool: Tool, reason: &'static str },
    #[error("{tool} could not be started")]
    Start {
        tool: Tool,
        #[source]
        source: io::Error,
    },
    #[error("{tool} stopped while running")]
    Io {
        tool: Tool,
        #[source]
        source: io::Error,
    },
    #[error("{tool} failed: {status}")]
    Failed { tool: Tool, status: ExitStatus },
    /// The tool failed because it could not read its input as the kind of file it expects:
    /// damaged, or with nothing it can use (a video with no picture).
    #[error("{tool} could not read its input")]
    UnreadableInput { tool: Tool },
    #[error("{tool} was cancelled")]
    Cancelled { tool: Tool },
}
