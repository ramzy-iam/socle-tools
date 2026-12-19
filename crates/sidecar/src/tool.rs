use std::fmt;

use crate::progress::{YT_DLP_POSTPROCESS_TEMPLATE, YT_DLP_PROGRESS_TEMPLATE};

/// A program shipped with the app and started only through the [`Runner`](crate::Runner).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Tool {
    Ffmpeg,
    Qpdf,
    YtDlp,
}

impl Tool {
    /// Every program the app ships.
    pub const ALL: [Self; 3] = [Self::Ffmpeg, Self::Qpdf, Self::YtDlp];

    /// The file name without extension, as in `deps/sidecars.json` and Tauri's `externalBin`.
    pub const fn binary(self) -> &'static str {
        match self {
            Self::Ffmpeg => "ffmpeg",
            Self::Qpdf => "qpdf",
            Self::YtDlp => "yt-dlp",
        }
    }

    pub(crate) fn from_binary(binary: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|tool| tool.binary() == binary)
    }

    /// Put before the operation's arguments. FFmpeg reads nothing from the terminal, refuses to
    /// overwrite a file (`-n`) and writes its progress to standard output, one `key=value` per
    /// line. yt-dlp reads no configuration file, loads no plugin, starts no JavaScript runtime
    /// found on the computer, fetches no code, follows one video and never a playlist, and writes
    /// its progress as one JSON line per step, even when it prints something else.
    pub(crate) fn leading_args(self) -> &'static [&'static str] {
        match self {
            Self::Ffmpeg => &[
                "-hide_banner",
                "-nostdin",
                "-nostats",
                "-n",
                "-progress",
                "pipe:1",
            ],
            Self::Qpdf => &[],
            Self::YtDlp => &[
                "--ignore-config",
                "--no-plugin-dirs",
                "--no-js-runtimes",
                "--no-remote-components",
                "--no-playlist",
                "--no-warnings",
                "--newline",
                "--progress",
                "--progress-template",
                YT_DLP_PROGRESS_TEMPLATE,
                "--progress-template",
                YT_DLP_POSTPROCESS_TEMPLATE,
            ],
        }
    }

    /// What the tool prints on standard error when it fails because it cannot use its input: an
    /// input it cannot open or parse, or a required stream (`-map 0:v:0`) the input does not
    /// have. FFmpeg's messages are not translated, so they are the same on every computer.
    pub(crate) fn unreadable_input_messages(self) -> &'static [&'static str] {
        match self {
            Self::Ffmpeg => &["Error opening input file", "matches no streams"],
            Self::Qpdf | Self::YtDlp => &[],
        }
    }

    /// Options that would let the tool write over an existing file (ARCHITECTURE §6.1). yt-dlp
    /// is checked against the options it may receive instead (`guard`).
    pub(crate) fn forbidden_args(self) -> &'static [&'static str] {
        match self {
            Self::Ffmpeg => &["-y"],
            Self::Qpdf => &["--replace-input"],
            Self::YtDlp => &[],
        }
    }
}

impl fmt::Display for Tool {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.binary())
    }
}
