use std::borrow::Cow;
use std::ffi::{OsStr, OsString};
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
    /// A folder the tool creates its own files in (yt-dlp's `-P`).
    Folder(PathBuf),
    /// A folder the tool creates its own files in, given as one argument `prefix<path>` (yt-dlp's
    /// `--paths temp:`): the guard only lets `temp:` through.
    PrefixedFolder {
        prefix: String,
        path: PathBuf,
    },
    /// A web address the tool downloads from, always after `--`.
    Link(String),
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

    /// A folder the tool writes new files in, under names the operation gives in its options:
    /// absolute and existing. yt-dlp's partial files go there so a later run can resume them.
    #[must_use]
    pub fn folder(mut self, path: impl Into<PathBuf>) -> Self {
        self.args.push(Arg::Folder(path.into()));
        self
    }

    /// A folder the tool writes new files in, given as ONE argument `prefix<path>` (yt-dlp's
    /// `--paths temp:`): the working folder where unfinished pieces live. The guard only lets
    /// `temp:` through and checks the path like [`folder`](Self::folder): absolute and existing.
    #[must_use]
    pub fn folder_with_prefix(mut self, prefix: &str, path: impl Into<PathBuf>) -> Self {
        self.args.push(Arg::PrefixedFolder {
            prefix: prefix.to_owned(),
            path: path.into(),
        });
        self
    }

    /// The web address to download, last, after `--` so that the tool never reads it as an
    /// option. Only `http` and `https` addresses are accepted by the guard.
    #[must_use]
    pub fn link(mut self, url: impl Into<String>) -> Self {
        self.args.push(Arg::Text("--".to_owned()));
        self.args.push(Arg::Link(url.into()));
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
    pub(crate) fn as_os_str(&self) -> Cow<'_, OsStr> {
        match self {
            Self::Text(text) | Self::Link(text) => Cow::Borrowed(OsStr::new(text)),
            Self::TextPath(path) | Self::Input(path) | Self::Output(path) | Self::Folder(path) => {
                Cow::Borrowed(path.as_os_str())
            }
            Self::PrefixedFolder { prefix, path } => {
                let mut value = OsString::from(prefix);
                value.push(path.as_os_str());
                Cow::Owned(value)
            }
        }
    }

    pub(crate) fn path(&self) -> Option<&Path> {
        match self {
            Self::Text(_) | Self::Link(_) => None,
            Self::TextPath(path) | Self::Input(path) | Self::Output(path) | Self::Folder(path) => {
                Some(path)
            }
            Self::PrefixedFolder { path, .. } => Some(path),
        }
    }
}
