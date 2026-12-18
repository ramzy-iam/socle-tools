use std::collections::BTreeMap;
use std::fs::File;
use std::future::Future;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::pin::Pin;

use serde::Serialize;
use serde::de::DeserializeOwned;
use ts_rs::TS;

use crate::files::{FILE_UNREADABLE, FileKind};
use crate::job::JobContext;
use crate::output::OutputFile;
use crate::queue::JOB_FAILED;

pub const OPTIONS_INVALID: &str = "options-invalid";
/// Returned by an operation whose result would not be lighter than the original, with the file's
/// `name`: the queue ends the item done, with no output and this code as its notice, rather than
/// failed. The operation keeps no output.
pub const NOT_SMALLER: &str = "not-smaller";
/// A file whose content the engine or a sidecar cannot read as its kind, with the file's `name`.
pub const FILE_DAMAGED: &str = "file-damaged";
/// A file already in the chosen output format, with the file's `name`: the operation refuses it
/// before any work, and the interface marks it in the list or the queue.
pub const SAME_FORMAT: &str = "same-format";
/// The code the app already gives for a part of itself that is missing: PDFium or a sidecar.
pub const TOOL_MISSING: &str = "tool-missing";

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
    /// The bytes the outputs of one input file of `input_size` bytes may take, for operations
    /// that can tell (video, archives): the queue refuses a job that does not fit in the free
    /// space before any work. `None`, the default, skips the check.
    fn estimate_output_size(&self, _input_size: u64, _options: &serde_json::Value) -> Option<u64> {
        None
    }
    /// Runs on one item of a job. Reports progress and checks cancellation between steps
    /// through `ctx`; CPU-heavy steps run in `spawn_blocking` or `rayon`, never on the async
    /// runtime. Outputs are created with `ctx.create_output` and returned: the queue gives them
    /// their final names once the item has succeeded.
    fn run<'a>(
        &'a self,
        item: Item,
        options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a>;
    /// True for an operation whose items are web addresses to download, not files
    /// (`media_download`): the queue checks each as a link instead of reading it, and its outputs
    /// go to the job's folder, since there is no original to sit next to.
    fn takes_links(&self) -> bool {
        false
    }
    /// True for an operation that combines every file of a job into one output (merge): the
    /// queue then calls [`run_combined`](Self::run_combined) once instead of `run` on each item.
    fn combines_inputs(&self) -> bool {
        false
    }
    /// Runs once on every item of a job, in the job's order, for an operation whose
    /// `combines_inputs` is true. Outputs are named after the first item and go to its folder.
    fn run_combined<'a>(
        &'a self,
        _items: Vec<Item>,
        _options: serde_json::Value,
        _ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        Box::pin(async move {
            tracing::error!(
                operation = self.id(),
                "operation that does not combine its inputs was run as one"
            );
            Err(OpError::new(JOB_FAILED))
        })
    }
}

/// `run` returns a boxed future so that operations stay usable as `dyn Operation`.
pub type RunFuture<'a> =
    Pin<Box<dyn Future<Output = Result<Vec<OutputFile>, OpError>> + Send + 'a>>;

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

/// One input file of a job, already classified. The operation receives its path, for reading
/// only: it never gets a handle opened for writing, and its outputs go through
/// `JobContext::create_output` (ARCHITECTURE §5.2).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Item {
    /// For an operation that [takes links](Operation::takes_links), the web address, checked as
    /// one; its kind is then `unknown` and its size 0.
    pub path: PathBuf,
    pub kind: FileKind,
    /// In bytes, read when the job was submitted.
    pub size: u64,
}

impl Item {
    /// Opens the original read-only.
    pub fn open(&self) -> Result<File, OpError> {
        open_read_only(&self.path)
    }
}

/// Opens a file read-only; the codes are the ones the interface already translates.
pub fn open_read_only(path: &Path) -> Result<File, OpError> {
    File::open(path).map_err(|error| {
        tracing::debug!(error = %error, "original not opened");
        let code = match error.kind() {
            ErrorKind::NotFound => "file-missing",
            ErrorKind::PermissionDenied => "permission-denied",
            _ => FILE_UNREADABLE,
        };
        OpError::new(code)
    })
}

/// A file an item produced, under its final name.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct Output {
    pub path: PathBuf,
    /// In bytes, once written to disk.
    #[ts(type = "number")]
    pub size: u64,
    /// The output is a copy of the original, because the operation could not make it smaller.
    pub kept_original: bool,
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

    /// Names the file the error is about in the `name` argument, for the messages that show it.
    #[must_use]
    pub fn named(mut self, path: &Path) -> Self {
        if let Some(name) = path.file_name() {
            self.args
                .insert("name", name.to_string_lossy().into_owned());
        }
        self
    }
}
