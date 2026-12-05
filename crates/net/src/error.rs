use std::io;

/// Why a manifest or a component could not be fetched, trusted or installed. Never shown to the
/// person using the app: the current version keeps working and the reason goes to the log.
#[derive(Debug, thiserror::Error)]
pub enum NetError {
    #[error("{url} is not an https address")]
    InsecureUrl { url: String },
    #[error("request to {url} failed")]
    Request {
        url: String,
        #[source]
        source: Box<ureq::Error>,
    },
    #[error("{url} answered with status {status}")]
    Status { url: String, status: u16 },
    #[error("{url} sent more than the {limit} bytes expected")]
    TooLarge { url: String, limit: u64 },
    #[error("{url} stopped after {received} of {expected} bytes")]
    Incomplete {
        url: String,
        received: u64,
        expected: u64,
    },
    #[error("{url} did not resume from byte {offset}")]
    WrongRange { url: String, offset: u64 },
    #[error("transfer from {url} failed")]
    Transfer {
        url: String,
        #[source]
        source: io::Error,
    },
    #[error("the manifest has no download address")]
    NoUrl,
    #[error("the public key compiled into the app is not a minisign key")]
    PublicKey(#[source] minisign_verify::Error),
    #[error("the manifest signature is not valid")]
    Signature(#[source] minisign_verify::Error),
    #[error("the manifest is not valid JSON of the expected shape")]
    Parse(#[source] serde_json::Error),
    #[error("the manifest is not valid: {reason}")]
    Invalid { reason: &'static str },
    #[error("{component} {version} does not match its SHA-256; the file was deleted")]
    HashMismatch { component: String, version: String },
    #[error("the download was cancelled")]
    Cancelled,
    #[error("the archive cannot be read")]
    Archive(#[source] zip::result::ZipError),
    #[error("the archive is not the one pinned: {reason}")]
    UnexpectedArchive { reason: &'static str },
    /// The path is left out: it names the user's data folder, and logs carry paths only at debug
    /// level (ARCHITECTURE §11).
    #[error("cannot {action}")]
    File {
        action: &'static str,
        #[source]
        source: io::Error,
    },
}

impl NetError {
    pub(crate) fn file(action: &'static str) -> impl FnOnce(io::Error) -> Self {
        move |source| Self::File { action, source }
    }
}
