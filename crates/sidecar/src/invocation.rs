use std::ffi::OsStr;
use std::path::{Path, PathBuf};

use crate::tool::Tool;

/// One run of a sidecar, as an operation describes it: fixed options, and the job's files marked
/// as inputs or outputs so that the runner checks them before the start (ARCHITECTURE §6.1).
#[derive(Debug, Clone)]
pub struct Invocation {
    tool: Tool,
    args: Vec<Arg>,
}

#[derive(Debug, Clone)]
pub(crate) enum Arg {
    Text(String),
    /// A path the operation chose that is neither an input nor an output of the job (the two-pass
    /// log): still absolute, so it never starts with `-` and no tool reads it as an option.
    TextPath(PathBuf),
    Input(PathBuf),
    Output(PathBuf),
}

impl Invocation {
    pub fn new(tool: Tool) -> Self {
        Self {
            tool,
            args: Vec::new(),
        }
    }

    /// An option or a value chosen by the operation, never a file of the job.
    #[must_use]
    pub fn arg(mut self, value: impl Into<String>) -> Self {
        self.args.push(Arg::Text(value.into()));
        self
    }

    /// A file the tool reads: absolute, so that it never starts with `-`.
    #[must_use]
    pub fn input(mut self, path: impl Into<PathBuf>) -> Self {
        self.args.push(Arg::Input(path.into()));
        self
    }

    /// A file the tool writes: an absolute path that does not exist yet, reserved by the output
    /// rules.
    #[must_use]
    pub fn output(mut self, path: impl Into<PathBuf>) -> Self {
        self.args.push(Arg::Output(path.into()));
        self
    }

    /// A path the operation chose that is neither an input nor an output of the job: it must be
    /// absolute, like every other file path, but the runner does not check it exists.
    #[must_use]
    pub fn path_arg(mut self, path: impl Into<PathBuf>) -> Self {
        self.args.push(Arg::TextPath(path.into()));
        self
    }

    pub(crate) fn tool(&self) -> Tool {
        self.tool
    }

    pub(crate) fn args(&self) -> &[Arg] {
        &self.args
    }
}

impl Arg {
    /// Each argument reaches the program as one separate argument, never through a shell.
    pub(crate) fn as_os_str(&self) -> &OsStr {
        match self {
            Self::Text(text) => OsStr::new(text),
            Self::TextPath(path) | Self::Input(path) | Self::Output(path) => path.as_os_str(),
        }
    }

    pub(crate) fn path(&self) -> Option<&Path> {
        match self {
            Self::Text(_) => None,
            Self::TextPath(path) | Self::Input(path) | Self::Output(path) => Some(path),
        }
    }
}
