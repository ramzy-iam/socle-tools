use std::collections::{BTreeMap, VecDeque};
use std::ffi::OsString;
use std::io;
use std::path::{Path, PathBuf};
use std::process::{ExitStatus, Stdio};
use std::sync::{Arc, Mutex, PoisonError};

use process_wrap::tokio::{ChildWrapper, CommandWrap, KillOnDrop};
use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader, Split};
use tokio::process::Command;
use tokio_util::sync::CancellationToken;

use crate::error::{LinkProblem, SidecarError};
use crate::guard::{check_arguments, js_runtime_value, sha256_of, verified_program};
use crate::invocation::Invocation;
use crate::pins::Pins;
use crate::progress::{FfmpegProgress, Step, YtDlpProgress, duration_seconds, is_yt_dlp_line};
use crate::tool::Tool;

/// The last lines of standard error kept to explain a failure in the log.
const STDERR_TAIL: usize = 20;

/// The only way to start a sidecar (ARCHITECTURE §6.1): checks the arguments and the binary
/// before every start, reads progress, and kills the whole process tree on cancel. Clones share
/// the downloaded versions in use, so one given to the engine follows an update made later.
#[derive(Debug, Clone)]
pub struct Runner {
    folder: PathBuf,
    pins: Pins,
    naming: Naming,
    downloaded: Arc<Mutex<BTreeMap<Tool, Downloaded>>>,
    js_runtime: Arc<Mutex<Option<Downloaded>>>,
}

/// A version of a tool downloaded after the app was installed (ARCHITECTURE §6.2), with the
/// SHA-256 its signed manifest gives.
#[derive(Debug, Clone)]
struct Downloaded {
    program: PathBuf,
    sha256: String,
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
            downloaded: Arc::default(),
            js_runtime: Arc::default(),
        }
    }

    /// For `pnpm tauri dev` and the tests: `folder` is the one `pnpm fetch-deps` fills, where each
    /// binary also carries the target the app is built for.
    pub fn fetched(folder: PathBuf, pins: Pins) -> Self {
        Self {
            folder,
            pins,
            naming: Naming::Fetched,
            downloaded: Arc::default(),
            js_runtime: Arc::default(),
        }
    }

    /// Runs `program` for `tool` from the next start on, instead of the bundled binary, as long
    /// as its SHA-256 is `sha256`; checked before every start like a pin. The caller takes both
    /// from a signed manifest and makes sure the version is newer than the bundled one.
    pub fn use_downloaded(&self, tool: Tool, program: PathBuf, sha256: String) {
        let mut downloaded = self
            .downloaded
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        downloaded.insert(tool, Downloaded { program, sha256 });
    }

    /// Gives yt-dlp the JavaScript runtime at `program` (Deno) from its next start on, as long as
    /// its SHA-256 is `sha256`, checked before every start. The caller takes the SHA-256 from the
    /// pin compiled into the app, never from the file.
    pub fn use_js_runtime(&self, program: PathBuf, sha256: String) {
        *self
            .js_runtime
            .lock()
            .unwrap_or_else(PoisonError::into_inner) = Some(Downloaded { program, sha256 });
    }

    /// Whether yt-dlp's next start gets a JavaScript runtime: one was given and its file still
    /// matches its SHA-256.
    pub async fn js_runtime_ready(&self) -> bool {
        self.verified_js_runtime().await.is_some()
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
        self.capture(invocation, cancellation, |step| {
            if let Some(percent) = step.percent {
                on_progress(percent);
            }
        })
        .await
        .map(drop)
    }

    /// Like [`run`](Self::run), and returns what the tool printed on standard output, except
    /// its progress: yt-dlp's description of a link, or the values it was asked to print. The
    /// callback receives each [`Step`], so a download can also read its speed, time left and
    /// finishing state.
    pub async fn capture(
        &self,
        invocation: Invocation,
        cancellation: &CancellationToken,
        mut on_progress: impl FnMut(Step) + Send,
    ) -> Result<String, SidecarError> {
        let tool = invocation.tool();
        let mut child = self.start(&invocation).await?;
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
            return Ok(exit.stdout);
        }
        if exit.unreadable_input {
            return Err(SidecarError::UnreadableInput { tool });
        }
        if let Some(problem) = exit.link_problem {
            return Err(SidecarError::Link { tool, problem });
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
        let mut child = self.start(&invocation).await?;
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

    /// Checks the arguments and the binary, then starts the tool. yt-dlp merges a video and its
    /// sound with FFmpeg: it is given the app's FFmpeg, checked against its pin too, so that it
    /// never looks for one on the computer.
    async fn start(&self, invocation: &Invocation) -> Result<Box<dyn ChildWrapper>, SidecarError> {
        let tool = invocation.tool();
        check_arguments(invocation)?;
        let program = self.verified(tool).await?;
        let mut leading: Vec<OsString> = tool.leading_args().iter().map(OsString::from).collect();
        if tool == Tool::YtDlp {
            let ffmpeg = self.verified(Tool::Ffmpeg).await?;
            leading.extend([OsString::from("--ffmpeg-location"), ffmpeg.into_os_string()]);
            // After `--no-js-runtimes`, so that this runtime is the only one yt-dlp may use.
            if let Some(runtime) = self.verified_js_runtime().await {
                let value = js_runtime_value(&runtime)?;
                leading.extend([OsString::from("--js-runtimes"), value]);
            }
        }
        spawn(program, &leading, invocation).map_err(|source| SidecarError::Start { tool, source })
    }

    /// The downloaded version of `tool` when there is one and it still matches its SHA-256;
    /// otherwise the bundled binary, checked against its pin. A downloaded file that was removed
    /// or altered is never run: the bundled one takes over.
    async fn verified(&self, tool: Tool) -> Result<PathBuf, SidecarError> {
        let downloaded = self
            .downloaded
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get(&tool)
            .cloned();
        if let Some(downloaded) = downloaded {
            match verified_program(downloaded.program, &downloaded.sha256, tool).await {
                Ok(program) => return Ok(program),
                Err(error) => {
                    tracing::warn!(%tool, error = %error, "downloaded version refused, bundled one used");
                }
            }
        }
        let pin = self
            .pins
            .sha256(tool)
            .ok_or(SidecarError::NotPinned { tool })?;
        verified_program(self.program(tool), pin, tool).await
    }

    /// The JavaScript runtime when one was given and its file still matches its SHA-256. A
    /// runtime removed (Settings → Storage) or altered is not used, and yt-dlp runs without one.
    async fn verified_js_runtime(&self) -> Option<PathBuf> {
        let runtime = self
            .js_runtime
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()?;
        match sha256_of(runtime.program.clone()).await {
            Ok(actual) if actual == runtime.sha256 => Some(runtime.program),
            Ok(_) => {
                tracing::warn!("JavaScript runtime refused: SHA-256 does not match its pin");
                None
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                tracing::info!("JavaScript runtime removed; yt-dlp runs without one");
                None
            }
            Err(error) => {
                tracing::warn!(error = %error, "JavaScript runtime not checked; yt-dlp runs without one");
                None
            }
        }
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
fn spawn(
    program: PathBuf,
    leading: &[OsString],
    invocation: &Invocation,
) -> io::Result<Box<dyn ChildWrapper>> {
    let mut command = Command::new(program);
    command
        .args(leading)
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

/// How the tool ended, why it said it failed, and what it printed besides its progress.
struct Exit {
    status: ExitStatus,
    unreadable_input: bool,
    link_problem: Option<LinkProblem>,
    stdout: String,
}

/// Reads both outputs line by line until the tool closes them, then waits for its exit. Both are
/// always read, so that a full pipe never blocks the tool.
async fn follow(
    child: &mut dyn ChildWrapper,
    tool: Tool,
    on_progress: &mut (impl FnMut(Step) + Send),
) -> io::Result<Exit> {
    let mut stdout = lines(child.stdout().take())?;
    let mut stderr = lines(child.stderr().take())?;
    let mut progress = Progress::new(tool, on_progress);
    let mut printed = String::new();
    let mut stderr_tail = VecDeque::with_capacity(STDERR_TAIL);
    let mut unreadable_input = false;
    let mut link_problem = None;
    let (mut stdout_open, mut stderr_open) = (true, true);

    while stdout_open || stderr_open {
        tokio::select! {
            line = next_line(&mut stdout), if stdout_open => match line? {
                None => stdout_open = false,
                Some(line) if progress.read_stdout(&line) => {}
                Some(line) => keep_printed(&mut printed, &line)?,
            },
            line = next_line(&mut stderr), if stderr_open => match line? {
                None => stderr_open = false,
                Some(line) if progress.read_stderr(&line) => {}
                Some(line) => {
                    unreadable_input |= tool
                        .unreadable_input_messages()
                        .iter()
                        .any(|message| line.contains(message));
                    if tool == Tool::YtDlp {
                        link_problem = link_problem.or_else(|| LinkProblem::from_line(&line));
                    }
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
        // Standard error names the files and links, so it is logged at debug level only
        // (ARCHITECTURE §11).
        tracing::debug!(%tool, %status, stderr = ?stderr_tail, "sidecar failed");
    }
    Ok(Exit {
        status,
        unreadable_input,
        link_problem,
        stdout: printed,
    })
}

/// A tool's description of a link is a few megabytes at most; more is not a description.
const MAX_PRINTED: usize = 64 * 1024 * 1024;

fn keep_printed(printed: &mut String, line: &str) -> io::Result<()> {
    if printed.len() + line.len() >= MAX_PRINTED {
        return Err(io::Error::other("the sidecar printed too much"));
    }
    printed.push_str(line);
    printed.push('\n');
    Ok(())
}

/// Reads each tool's own progress lines and reports a step whose percentage only grows: a
/// size estimate that shrinks never moves the bar back.
struct Progress<'a, F> {
    reader: Reader,
    reported: u8,
    on_progress: &'a mut F,
}

enum Reader {
    Ffmpeg(FfmpegProgress),
    YtDlp(YtDlpProgress),
    None,
}

impl<'a, F: FnMut(Step)> Progress<'a, F> {
    fn new(tool: Tool, on_progress: &'a mut F) -> Self {
        let reader = match tool {
            Tool::Ffmpeg => Reader::Ffmpeg(FfmpegProgress::default()),
            Tool::YtDlp => Reader::YtDlp(YtDlpProgress::default()),
            Tool::Qpdf => Reader::None,
        };
        Self {
            reader,
            reported: 0,
            on_progress,
        }
    }

    /// True when the line was progress, to be kept out of what the tool printed. FFmpeg's whole
    /// standard output is progress.
    fn read_stdout(&mut self, line: &str) -> bool {
        let (is_progress, step) = match &mut self.reader {
            Reader::Ffmpeg(ffmpeg) => (true, ffmpeg.read_stdout(line).map(Step::percent)),
            Reader::YtDlp(yt_dlp) => (is_yt_dlp_line(line), yt_dlp.read(line)),
            Reader::None => (false, None),
        };
        if let Some(mut step) = step {
            if let Some(percent) = step.percent {
                self.reported = self.reported.max(percent);
                step.percent = Some(self.reported);
            }
            (self.on_progress)(step);
        }
        is_progress
    }

    /// FFmpeg gives the total duration on standard error, which is also kept for the log; yt-dlp
    /// may write its progress there.
    fn read_stderr(&mut self, line: &str) -> bool {
        match &mut self.reader {
            Reader::Ffmpeg(ffmpeg) => {
                ffmpeg.read_stderr(line);
                false
            }
            Reader::YtDlp(_) => self.read_stdout(line),
            Reader::None => false,
        }
    }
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
    fn a_shrinking_size_estimate_never_moves_the_bar_back() {
        let mut percents = Vec::new();
        let mut on_progress = |step: Step| percents.extend(step.percent);
        let mut progress = Progress::new(Tool::YtDlp, &mut on_progress);
        for (downloaded, estimate) in [(50, 100), (60, 200), (180, 200)] {
            progress.read_stdout(&format!(
                r#"socle-progress {{"status": "downloading", "downloaded_bytes": {downloaded}, "total_bytes_estimate": {estimate}}}"#
            ));
        }
        assert_eq!(percents, [50, 50, 90]);
    }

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
