use std::collections::BTreeMap;
use std::future::Future;
use std::path::PathBuf;
use std::pin::Pin;

use serde::Serialize;
use serde::de::DeserializeOwned;
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::JobContext;

pub const OPTIONS_INVALID: &str = "options-invalid";

/// One feature of the engine, registered once in the [`Registry`](crate::registry::Registry).
pub trait Operation: Send + Sync {
    /// Stable identifier, also the MCP tool name: "pdf_merge", "image_convert"...
    fn id(&self) -> &'static str;
    /// File kinds accepted as input (detected from content, not the extension).
    fn accepts(&self) -> &'static [FileKind];
    /// JSON Schema of the options, generated with `schemars` from a Rust struct.
    fn options_schema(&self) -> schemars::Schema;
    /// Refuses options that do not match the operation's struct, before the job is queued.
    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError>;
    /// How the work is scheduled.
    fn resource(&self) -> Resource;
    /// Runs on one item of a job. Reports progress and checks cancellation between steps
    /// through `ctx`; CPU-heavy steps run in `spawn_blocking` or `rayon`, never on the async
    /// runtime.
    fn run<'a>(
        &'a self,
        item: Item,
        options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a>;
}

/// `run` returns a boxed future so that operations stay usable as `dyn Operation`.
pub type RunFuture<'a> = Pin<Box<dyn Future<Output = Result<Vec<Output>, OpError>> + Send + 'a>>;

/// Reads options into the operation's struct; the same call serves `check_options` and `run`.
pub fn parse_options<T: DeserializeOwned>(options: &serde_json::Value) -> Result<T, OpError> {
    T::deserialize(options).map_err(|error| {
        tracing::debug!(error = %error, "options refused");
        OpError::new(OPTIONS_INVALID)
    })
}

/// How the job queue schedules an operation (ARCHITECTURE section 5.3).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum Resource {
    Cpu,
    Media,
    Network,
    Ai,
}

/// One input file of a job, already classified. The operation receives its path, never a
/// handle opened for writing.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Item {
    pub path: PathBuf,
    pub kind: FileKind,
}

/// A file an item produced. The output rules that name it and write it atomically
/// (ARCHITECTURE §5.2) come with FND-04.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct Output {
    pub path: PathBuf,
}

/// An error code with its arguments, never a sentence: the interface translates it with Fluent,
/// the MCP server sends the English message.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS, thiserror::Error)]
#[error("operation failed with {code}")]
pub struct OpError {
    pub code: &'static str,
    pub args: BTreeMap<&'static str, String>,
}

impl OpError {
    pub fn new(code: &'static str) -> Self {
        Self {
            code,
            args: BTreeMap::new(),
        }
    }
}
