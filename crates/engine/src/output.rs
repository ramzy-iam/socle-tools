use std::collections::BTreeMap;
use std::ffi::{OsStr, OsString};
use std::fs::{self, File};
use std::io::{self, ErrorKind, Write};
use std::path::{Path, PathBuf};

use tempfile::{NamedTempFile, TempPath};

use crate::operation::{OpError, Output};

pub const OUTPUT_CREATE_FAILED: &str = "output-create-failed";
pub const OUTPUT_NAME_INVALID: &str = "output-name-invalid";
pub const FOLDER_UNAVAILABLE: &str = "folder-unavailable";
pub const DISK_FULL: &str = "disk-full";

// Partial files are hidden on macOS and Linux by the leading dot; the suffix tells a person who
// finds one after a crash what it is.
pub(crate) const PARTIAL_PREFIX: &str = ".socle-";
const PARTIAL_SUFFIX: &str = ".part";

/// Past `report-compressed (9999).pdf` the folder is treated as unusable rather than searched on.
const MAX_NUMBER: u32 = 9999;

/// A file an operation is writing for one item (ARCHITECTURE §5.2). It is written under a hidden
/// temporary name in the destination folder, the same volume as its final name, so that the
/// final rename is atomic. Only the queue gives it its final name, once the item has succeeded;
/// dropped before that (failure, cancel, panic), it is deleted.
pub struct OutputFile {
    partial: NamedTempFile,
    folder: PathBuf,
    name: OutputName,
    kept_original: bool,
    /// The folder this file lives in, when the operation made a new folder for its outputs. When
    /// the file is dropped without being committed, its guard removes that folder; a committed
    /// file disarms its guard so the folder stays.
    remove_on_drop: Option<FolderGuard>,
}

/// `<original>-<action>.<extension>`, with ` (n)` before the extension from the second one on.
struct OutputName {
    stem: OsString,
    extension: String,
}

impl OutputName {
    /// `<name>.<extension>`, for an output named after something other than an original.
    fn plain(name: &str, extension: &str) -> Self {
        Self {
            stem: OsString::from(name),
            extension: extension.to_owned(),
        }
    }

    fn new(original: &Path, action: &str, extension: &str) -> Result<Self, OpError> {
        let original_stem = original
            .file_stem()
            .ok_or_else(|| OpError::new(OUTPUT_NAME_INVALID))?;
        let mut stem = original_stem.to_os_string();
        stem.push("-");
        stem.push(action);
        Ok(Self {
            stem,
            extension: extension.to_owned(),
        })
    }

    fn numbered(&self, number: u32) -> OsString {
        let mut name = with_number(&self.stem, number);
        if !self.extension.is_empty() {
            name.push(".");
            name.push(&self.extension);
        }
        name
    }
}

/// `name`, or `name (2)`, `name (3)`… from the second one on.
fn with_number(name: &OsStr, number: u32) -> OsString {
    let mut out = name.to_os_string();
    if number > 1 {
        out.push(format!(" ({number})"));
    }
    out
}

impl OutputFile {
    /// `extension` is given without its dot; an empty one gives a name without extension.
    pub(crate) fn create(
        folder: &Path,
        original: &Path,
        action: &str,
        extension: &str,
    ) -> Result<Self, OpError> {
        let name = OutputName::new(original, action, extension)?;
        let partial = partial_name()
            .tempfile_in(folder)
            .map_err(|error| output_error(&error))?;
        Ok(Self {
            partial,
            folder: folder.to_path_buf(),
            name,
            kept_original: false,
            remove_on_drop: None,
        })
    }

    /// Like [`create`](Self::create), in a folder the operation made with
    /// [`OutputFolder::create`]: when the file is dropped without being committed, its guard
    /// removes the whole folder.
    fn create_in(
        folder: &Path,
        original: &Path,
        action: &str,
        extension: &str,
    ) -> Result<Self, OpError> {
        let mut file = Self::create(folder, original, action, extension)?;
        file.remove_on_drop = Some(FolderGuard::new(folder.to_path_buf()));
        Ok(file)
    }

    /// Notes that this output is a copy of the original, written because the operation could not
    /// make it smaller, so that the queue can say so.
    pub fn mark_kept_original(&mut self) {
        self.kept_original = true;
    }

    /// Flushes the file to disk, then renames it to the first free name without ever replacing a
    /// file: the rename itself refuses a name that exists, so two items wanting the same name at
    /// the same time get two different numbers.
    fn commit(mut self) -> Result<Output, OpError> {
        self.partial
            .as_file()
            .sync_all()
            .map_err(|error| output_error(&error))?;
        let size = self
            .partial
            .as_file()
            .metadata()
            .map_err(|error| output_error(&error))?
            .len();
        let mut partial = self.partial;
        for number in 1..=MAX_NUMBER {
            let path = self.folder.join(self.name.numbered(number));
            match partial.persist_noclobber(&path) {
                Ok(_) => {
                    if let Some(guard) = self.remove_on_drop.as_mut() {
                        guard.disarm();
                    }
                    return Ok(Output {
                        path,
                        size,
                        kept_original: self.kept_original,
                    });
                }
                Err(error) if error.error.kind() == ErrorKind::AlreadyExists => {
                    partial = error.file;
                }
                Err(error) => return Err(output_error(&error.error)),
            }
        }
        tracing::warn!("no free output name left");
        Err(OpError::new(OUTPUT_CREATE_FAILED))
    }
}

/// A folder an operation asked to create for its outputs (ARCHITECTURE §5.2). It is created
/// empty under a name that does not exist yet, and removed again — with everything written in it
/// — when the item that made it fails or is cancelled. Every file created in it carries its own
/// guard, so the folder stays only once every file got its final name.
pub struct OutputFolder {
    guard: FolderGuard,
    path: PathBuf,
    original: PathBuf,
}

/// Removes its folder when dropped armed; a committed file disarms its guard so the folder stays.
struct FolderGuard {
    path: PathBuf,
    armed: bool,
}

impl FolderGuard {
    fn new(path: PathBuf) -> Self {
        Self { path, armed: true }
    }

    fn disarm(&mut self) {
        self.armed = false;
    }
}

impl Drop for FolderGuard {
    fn drop(&mut self) {
        if self.armed {
            remove_folder(&self.path);
        }
    }
}

impl OutputFolder {
    pub(crate) fn create(destination: &Path, original: &Path, name: &str) -> Result<Self, OpError> {
        let path = unique_folder(destination, name)?;
        Ok(Self {
            guard: FolderGuard::new(path.clone()),
            path,
            original: original.to_path_buf(),
        })
    }

    /// A file inside the folder, named `<original>-<action>.<extension>` like any output and
    /// committed by the same rules. Dropped without a commit, it removes the folder.
    pub fn create_file(&self, action: &str, extension: &str) -> Result<OutputFile, OpError> {
        OutputFile::create_in(&self.path, &self.original, action, extension)
    }

    /// Keeps the folder once every file has been created: the files' own guards now decide.
    pub(crate) fn disarm(&mut self) {
        self.guard.disarm();
    }
}

/// Removes a folder and everything inside it, never following a link out of it.
fn remove_folder(path: &Path) {
    if let Err(error) = fs::remove_dir_all(path)
        && error.kind() != ErrorKind::NotFound
    {
        tracing::warn!(error = %error, "output folder not removed");
    }
}

/// The first free name for a new folder: `name`, then `name (2)`, `name (3)` up to `MAX_NUMBER`.
/// Chosen by `create_dir` itself, which fails when the name exists, so two items wanting the same
/// folder at the same time get two numbers and no name is reserved in advance.
fn unique_folder(destination: &Path, name: &str) -> Result<PathBuf, OpError> {
    for number in 1..=MAX_NUMBER {
        let path = destination.join(with_number(OsStr::new(name), number));
        match fs::create_dir(&path) {
            Ok(()) => return Ok(path),
            Err(error) if error.kind() == ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(output_error(&error)),
        }
    }
    tracing::warn!("no free output folder name left");
    Err(OpError::new(OUTPUT_CREATE_FAILED))
}

/// The output of a sidecar (ARCHITECTURE §5.2): a fresh hidden name in the destination folder
/// that does not exist yet, since FFmpeg refuses to write over a file and the runner refuses an
/// output that exists. The tool writes the file; [`written`](Self::written) then makes it an
/// [`OutputFile`] that the queue renames like any other. Dropped before that, the file the tool
/// may have written is deleted.
pub struct ReservedOutput {
    partial: TempPath,
    folder: PathBuf,
    name: OutputName,
}

impl ReservedOutput {
    pub(crate) fn reserve(
        folder: &Path,
        original: &Path,
        action: &str,
        extension: &str,
    ) -> Result<Self, OpError> {
        let name = OutputName::new(original, action, extension)?;
        fs::metadata(folder).map_err(|error| output_error(&error))?;
        let partial = partial_name()
            .make_in(folder, |path| match path.symlink_metadata() {
                Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
                Err(error) => Err(error),
                Ok(_) => Err(ErrorKind::AlreadyExists.into()),
            })
            .map_err(|error| output_error(&error))?
            .into_temp_path();
        Ok(Self {
            partial,
            folder: folder.to_path_buf(),
            name,
        })
    }

    /// Where the tool writes; give it to the runner as an output.
    pub fn path(&self) -> &Path {
        &self.partial
    }

    /// Once the tool has succeeded. Opened for writing so that the queue can flush it to disk;
    /// this is the tool's new file, never an original.
    pub fn written(self) -> Result<OutputFile, OpError> {
        tool_output(self.partial, self.folder, self.name)
    }
}

/// A file a sidecar wrote in `folder` under a hidden name the operation chose itself, so that a
/// later run finds it again (yt-dlp resumes a cut download from its partial file). It gets the
/// final name `<name>.<extension>` by the same no-clobber rename as any output; dropped before
/// that, it is deleted. Refused when the file is not directly in `folder` or not hidden: it can
/// then only be the tool's own file, never an original.
pub(crate) fn adopt(
    written: &Path,
    folder: &Path,
    name: &str,
    extension: &str,
) -> Result<OutputFile, OpError> {
    let hidden = written
        .file_name()
        .is_some_and(|file_name| file_name.to_string_lossy().starts_with(PARTIAL_PREFIX));
    if written.parent() != Some(folder) || !hidden {
        tracing::error!("an operation tried to adopt a file outside its hidden outputs");
        return Err(OpError::new(OUTPUT_CREATE_FAILED));
    }
    let partial = TempPath::try_from_path(written).map_err(|error| output_error(&error))?;
    tool_output(
        partial,
        folder.to_path_buf(),
        OutputName::plain(name, extension),
    )
}

fn tool_output(
    partial: TempPath,
    folder: PathBuf,
    name: OutputName,
) -> Result<OutputFile, OpError> {
    let file = File::options()
        .read(true)
        .write(true)
        .open(&partial)
        .map_err(|error| output_error(&error))?;
    Ok(OutputFile {
        partial: NamedTempFile::from_parts(file, partial),
        folder,
        name,
        kept_original: false,
        remove_on_drop: None,
    })
}

fn partial_name() -> tempfile::Builder<'static, 'static> {
    let mut builder = tempfile::Builder::new();
    builder.prefix(PARTIAL_PREFIX).suffix(PARTIAL_SUFFIX);
    builder
}

impl Write for OutputFile {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.partial.write(bytes)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.partial.flush()
    }
}

/// Gives every output of an item its final name, or none: when one cannot be renamed, the ones
/// already renamed are removed and the rest are deleted with their partial files.
pub(crate) fn commit_all(files: Vec<OutputFile>) -> Result<Vec<Output>, OpError> {
    let mut outputs = Vec::with_capacity(files.len());
    for file in files {
        match file.commit() {
            Ok(output) => outputs.push(output),
            Err(error) => {
                remove(&outputs);
                return Err(error);
            }
        }
    }
    Ok(outputs)
}

fn remove(outputs: &[Output]) {
    for output in outputs {
        if let Err(error) = fs::remove_file(&output.path) {
            tracing::warn!(error = %error, "output of a failed item not removed");
        }
    }
}

/// The error code of a failure to create, write or rename an output; operations use it for
/// their own writes too.
pub fn output_error(error: &io::Error) -> OpError {
    let code = match error.kind() {
        ErrorKind::NotFound | ErrorKind::NotADirectory => FOLDER_UNAVAILABLE,
        ErrorKind::InvalidFilename => OUTPUT_NAME_INVALID,
        ErrorKind::StorageFull | ErrorKind::QuotaExceeded => DISK_FULL,
        _ => OUTPUT_CREATE_FAILED,
    };
    tracing::debug!(error = %error, code, "output not written");
    OpError::new(code)
}

/// The folder an item's outputs go to: the folder chosen in Settings, or the original's own.
pub(crate) fn destination(
    output_folder: Option<&Path>,
    original: &Path,
) -> Result<PathBuf, OpError> {
    output_folder
        .or_else(|| original.parent())
        .map(Path::to_path_buf)
        .ok_or_else(|| OpError::new(FOLDER_UNAVAILABLE))
}

/// Refuses a job whose estimated outputs do not fit in the free space of their destination
/// folders. Blocks on the file system.
pub(crate) fn check_free_space(needs: Vec<(PathBuf, u64)>) -> Result<(), OpError> {
    let mut by_folder: BTreeMap<PathBuf, u64> = BTreeMap::new();
    for (folder, bytes) in needs {
        let total = by_folder.entry(folder).or_default();
        *total = total.saturating_add(bytes);
    }
    for (folder, needed) in by_folder {
        let available = fs4::available_space(&folder).map_err(|error| {
            tracing::debug!(folder = ?folder, error = %error, "free space not read");
            OpError::new(FOLDER_UNAVAILABLE)
        })?;
        if needed > available {
            tracing::info!(needed, available, "job refused: not enough free space");
            return Err(OpError::new(DISK_FULL));
        }
    }
    Ok(())
}
