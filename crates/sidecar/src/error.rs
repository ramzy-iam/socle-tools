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
    /// yt-dlp could not get the video behind a link; its own message is logged, never shown.
    #[error("{tool} could not get the video: {problem:?}")]
    Link { tool: Tool, problem: LinkProblem },
    #[error("{tool} was cancelled")]
    Cancelled { tool: Tool },
}

/// Why yt-dlp could not get the video behind a link, read from its `ERROR:` line. Kept to a few
/// plain reasons a person can act on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LinkProblem {
    /// No site yt-dlp knows, or a page with no video on it.
    Unsupported,
    /// The video needs a signed-in account: private, members only, age check.
    Private,
    /// Removed, never existed, or blocked in the country of the connection.
    Unavailable,
    /// No connection, or the connection broke.
    Network,
    /// The site needs the JavaScript runtime to read the video, and none is installed.
    NeedsJsRuntime,
    /// The site refused to send the video for now (HTTP 403).
    Refused,
}

/// Matched in this order on the lowercased line: a missing runtime is the only reason that can be
/// fixed by installing the extra part, so it comes first; a page that answered "not found" is
/// about the video, not the connection, so the network comes after the reasons the site gave.
const LINK_MESSAGES: &[(LinkProblem, &[&str])] = &[
    (
        LinkProblem::NeedsJsRuntime,
        &[
            // Phrases, not short tokens: the line also carries the video id, which can contain any
            // three letters.
            "javascript",
            "js runtime",
            "n challenge",
            "challenge solving",
            "nsig extraction",
            "signature solving",
            "signature extraction",
        ],
    ),
    (LinkProblem::Refused, &["http error 403"]),
    (
        LinkProblem::Private,
        &[
            "private",
            "sign in",
            "log in",
            "login required",
            "cookies",
            "members-only",
            "authentication",
            "password",
        ],
    ),
    (
        LinkProblem::Unavailable,
        &[
            "unavailable",
            "not available",
            "no longer available",
            "has been removed",
            "does not exist",
            "terminated",
            "geo restrict",
            "your country",
            "http error 404",
            "http error 410",
        ],
    ),
    (
        LinkProblem::Network,
        &[
            "transporterror",
            "failed to resolve",
            "getaddrinfo",
            "failed to establish a new connection",
            "timed out",
            "connection reset",
            "connection aborted",
            "connection refused",
            "network is unreachable",
            "no route to host",
            "remote end closed connection",
            "incompleteread",
            "giving up after",
        ],
    ),
    (
        LinkProblem::Unsupported,
        &[
            "unsupported url",
            "is not a valid url",
            "no video formats found",
            "no video could be found",
            "requested format is not available",
        ],
    ),
];

impl LinkProblem {
    /// The reason an `ERROR:` line of yt-dlp gives; other lines, and errors it does not name,
    /// give `None`.
    pub(crate) fn from_line(line: &str) -> Option<Self> {
        let message = line.strip_prefix("ERROR:")?.to_lowercase();
        LINK_MESSAGES
            .iter()
            .find(|(_, words)| words.iter().any(|word| message.contains(word)))
            .map(|(problem, _)| *problem)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recorded_yt_dlp_errors_give_their_plain_reason() {
        let recorded = include_str!("../../../fixtures/sidecar/yt-dlp-errors.txt");
        for line in recorded.lines().filter(|line| !line.trim().is_empty()) {
            let (expected, message) = line.split_once(' ').unwrap();
            let expected = match expected {
                "unsupported" => LinkProblem::Unsupported,
                "private" => LinkProblem::Private,
                "unavailable" => LinkProblem::Unavailable,
                "network" => LinkProblem::Network,
                "js-runtime" => LinkProblem::NeedsJsRuntime,
                "refused" => LinkProblem::Refused,
                other => panic!("unknown reason {other}"),
            };
            assert_eq!(LinkProblem::from_line(message), Some(expected), "{message}");
        }
    }

    #[test]
    fn only_error_lines_are_read() {
        assert_eq!(
            LinkProblem::from_line("WARNING: [youtube] Sign in to confirm your age"),
            None
        );
        assert_eq!(LinkProblem::from_line("ERROR: something else"), None);
    }
}
