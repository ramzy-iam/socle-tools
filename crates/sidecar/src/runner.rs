use std::collections::VecDeque;
use std::io;
use std::path::{Path, PathBuf};
use std::process::{ExitStatus, Stdio};

use process_wrap::tokio::{ChildWrapper, CommandWrap, KillOnDrop};
use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader, Split};
use tokio::process::Command;
use tokio_util::sync::CancellationToken;

use crate::error::SidecarError;
use crate::guard::{check_arguments, verified_program};
use crate::invocation::Invocation;
use crate::pins::Pins;
use crate::progress::{FfmpegProgress, duration_seconds};
use crate::tool::Tool;

/// The last lines of standard error kept to explain a failure in the log.
const STDERR_TAIL: usize = 20;

/// The only way to start a sidecar (ARCHITECTURE §6.1): checks the arguments and the binary
/// before every start, reads progress, and kills the whole process tree on cancel.
#[derive(Debug, Clone)]
pub struct Runner {
    folder: PathBuf,
    pins: Pins,
    naming: Naming,
}

/// How the binaries in the folder are named.
#[derive(Debug, Clone, Copy)]
enum Naming {
    /// `qpdf.exe`, as Tauri's `externalBin` places them next to the app.
    Bundled,
    /// `qpdf-x86_64-pc-windows-msvc.exe`, as `pnpm fetch-deps` places them in
    /// `app/src-tauri/binaries/`.
    Fetched,
}

impl Runner {
    /// `folder` holds the binaries, named after [`Tool::binary`] with the system's executable
    /// extension.
    pub fn new(folder: PathBuf, pins: Pins) -> Self {
        Self {
            folder,
            pins,
            naming: Naming::Bundled,
        }
    }

    /// For `pnpm tauri dev` and the tests: `folder` is the one `pnpm fetch-deps` fills, where each
    /// binary also carries the target the app is built for.
    pub fn fetched(folder: PathBuf, pins: Pins) -> Self {
        Self {
            folder,
            pins,
            naming: Naming::Fetched,
        }
    }

    /// Runs the tool to its end. `on_progress` receives a percentage that only grows, 100 once
    /// the tool has finished; tools that cannot tell (qpdf) report nothing. Once `cancellation`
    /// fires, the tool and every process it started are killed.
    pub async fn run(
        &self,
        invocation: Invocation,
        cancellation: &CancellationToken,
        mut on_progress: impl FnMut(u8) + Send,
    ) -> Result<(), SidecarError> {
        let tool = invocation.tool();
        check_arguments(&invocation)?;
        let program = verified_program(self.program(tool), &self.pins, tool).await?;
        let mut child =
            spawn(program, &invocation).map_err(|source| SidecarError::Start { tool, source })?;
        let io_error = |source| SidecarError::Io { tool, source };

        let status = tokio::select! {
            biased;
            () = cancellation.cancelled() => None,
            status = follow(child.as_mut(), tool, &mut on_progress) => Some(status.map_err(io_error)?),
        };
        let Some(exit) = status else {
            Box::into_pin(child.kill()).await.map_err(io_error)?;
            return Err(SidecarError::Cancelled { tool });
        };
        if exit.status.success() {
            return Ok(());
        }
        if exit.unreadable_input {
            return Err(SidecarError::UnreadableInput { tool });
        }
        Err(SidecarError::Failed {
            tool,
            status: exit.status,
        })
    }

    /// Runs FFmpeg once with `-i <input>` to read its description of the input: the codec of each
    /// stream, on standard error. The run writes no file, so FFmpeg exits with an error, which is
    /// expected; the description, not the exit, is what the caller wants.
    pub async fn describe(
        &self,
        input: &Path,
        cancellation: &CancellationToken,
    ) -> Result<String, SidecarError> {
        let tool = Tool::Ffmpeg;
        let invocation = Invocation::new(tool).arg("-i").input(input);
        check_arguments(&invocation)?;
        let program = verified_program(self.program(tool), &self.pins, tool).await?;
        let mut child =
            spawn(program, &invocation).map_err(|source| SidecarError::Start { tool, source })?;
        let io_error = |source| SidecarError::Io { tool, source };

        let stderr = tokio::select! {
            biased;
            () = cancellation.cancelled() => None,
            stderr = drain_stderr(child.as_mut()) => Some(stderr.map_err(io_error)?),
        };
        let Some(stderr) = stderr else {
            Box::into_pin(child.kill()).await.map_err(io_error)?;
            return Err(SidecarError::Cancelled { tool });
        };
        child.wait().await.map_err(io_error)?;
        Ok(stderr)
    }

    /// The duration of `input` in seconds, from the `Duration:` line of FFmpeg's description, so
    /// an operation can compute a bitrate before encoding. `None` when FFmpeg cannot tell.
    pub async fn duration(
        &self,
        input: &Path,
        cancellation: &CancellationToken,
    ) -> Result<Option<f64>, SidecarError> {
        let description = self.describe(input, cancellation).await?;
        Ok(description.lines().find_map(duration_seconds))
    }

    fn program(&self, tool: Tool) -> PathBuf {
        program_path(&self.folder, self.naming, tool)
    }
}

fn program_path(folder: &Path, naming: Naming, tool: Tool) -> PathBuf {
    let name = match naming {
        Naming::Bundled => tool.binary().to_owned(),
        Naming::Fetched => format!("{}-{}", tool.binary(), env!("SOCLE_SIDECAR_TARGET")),
    };
    folder.join(format!("{name}{}", std::env::consts::EXE_SUFFIX))
}

/// Each argument is passed on its own, never through a shell. The child gets its own job object
/// (Windows) or process group (elsewhere), so that killing it kills what it started too.
fn spawn(program: PathBuf, invocation: &Invocation) -> io::Result<Box<dyn ChildWrapper>> {
    let mut command = Command::new(program);
    command
        .args(invocation.tool().leading_args())
        .args(invocation.args().iter().map(|arg| arg.as_os_str()))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut command = CommandWrap::from(command);
    command.wrap(KillOnDrop);
    #[cfg(windows)]
    {
        // CREATE_NO_WINDOW: the app has no console, so Windows would open one for each tool.
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command
            .wrap(process_wrap::tokio::CreationFlags(CREATE_NO_WINDOW))
            .wrap(process_wrap::tokio::JobObject);
    }
    #[cfg(unix)]
    command.wrap(process_wrap::tokio::ProcessGroup::leader());
    command.spawn()
}

/// How the tool ended, and whether it said it could not read its input.
struct Exit {
    status: ExitStatus,
    unreadable_input: bool,
}

/// Reads both outputs line by line until the tool closes them, then waits for its exit. Both are
/// always read, so that a full pipe never blocks the tool.
async fn follow(
    child: &mut dyn ChildWrapper,
    tool: Tool,
    on_progress: &mut (impl FnMut(u8) + Send),
) -> io::Result<Exit> {
    let mut stdout = lines(child.stdout().take())?;
    let mut stderr = lines(child.stderr().take())?;
    let mut progress = FfmpegProgress::default();
    let mut reported: Option<u8> = None;
    let mut stderr_tail = VecDeque::with_capacity(STDERR_TAIL);
    let mut unreadable_input = false;
    let (mut stdout_open, mut stderr_open) = (true, true);

    while stdout_open || stderr_open {
        tokio::select! {
            line = next_line(&mut stdout), if stdout_open => match line? {
                None => stdout_open = false,
                Some(line) if tool == Tool::Ffmpeg => {
                    let percent = progress.read_stdout(&line);
                    if let Some(percent) = percent.filter(|percent| reported < Some(*percent)) {
                        reported = Some(percent);
                        on_progress(percent);
                    }
                }
                Some(_) => {}
            },
            line = next_line(&mut stderr), if stderr_open => match line? {
                None => stderr_open = false,
                Some(line) => {
                    progress.read_stderr(&line);
                    unreadable_input |= tool
                        .unreadable_input_messages()
                        .iter()
                        .any(|message| line.contains(message));
                    if stderr_tail.len() == STDERR_TAIL {
                        stderr_tail.pop_front();
                    }
                    stderr_tail.push_back(line);
                }
            },
        }
    }

    let status = child.wait().await?;
    if !status.success() {
        // Standard error names the files, so it is logged at debug level only (ARCHITECTURE §11).
        tracing::debug!(%tool, %status, stderr = ?stderr_tail, "sidecar failed");
    }
    Ok(Exit {
        status,
        unreadable_input,
    })
}

/// Reads both of the tool's outputs until they close, returning everything it wrote on standard
/// error. Both are always read, so that a full pipe never blocks the tool.
async fn drain_stderr(child: &mut dyn ChildWrapper) -> io::Result<String> {
    let mut stdout = lines(child.stdout().take())?;
    let mut stderr = lines(child.stderr().take())?;
    let mut description = String::new();
    let (mut stdout_open, mut stderr_open) = (true, true);

    while stdout_open || stderr_open {
        tokio::select! {
            line = next_line(&mut stdout), if stdout_open => {
                // Read only so a full pipe cannot block the tool; the content is not used.
                stdout_open = line?.is_some();
            }
            line = next_line(&mut stderr), if stderr_open => match line? {
                None => stderr_open = false,
                Some(line) => {
                    description.push_str(&line);
                    description.push('\n');
                }
            },
        }
    }
    Ok(description)
}

fn lines<R: AsyncRead + Unpin>(stream: Option<R>) -> io::Result<Split<BufReader<R>>> {
    stream
        .map(|stream| BufReader::new(stream).split(b'\n'))
        .ok_or_else(|| io::Error::other("output of the sidecar not piped"))
}

/// Tools print file names and metadata that need not be valid UTF-8: such bytes are replaced
/// rather than stopping the run.
async fn next_line<R: AsyncRead + Unpin>(
    lines: &mut Split<BufReader<R>>,
) -> io::Result<Option<String>> {
    let Some(bytes) = lines.next_segment().await? else {
        return Ok(None);
    };
    let line = String::from_utf8_lossy(&bytes);
    Ok(Some(line.trim_end_matches('\r').to_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_and_fetched_binaries_are_named_as_tauri_and_fetch_deps_place_them() {
        let folder = Path::new("binaries");
        let exe = std::env::consts::EXE_SUFFIX;
        let target = env!("SOCLE_SIDECAR_TARGET");

        assert_eq!(
            program_path(folder, Naming::Bundled, Tool::Qpdf),
            folder.join(format!("qpdf{exe}"))
        );
        assert_eq!(
            program_path(folder, Naming::Fetched, Tool::Qpdf),
            folder.join(format!("qpdf-{target}{exe}"))
        );
    }
}
