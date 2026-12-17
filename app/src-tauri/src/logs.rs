use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use anyhow::Context;
use tauri::{App, AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;
use tracing_appender::rolling::{RollingFileAppender, Rotation};
use tracing_subscriber::filter::LevelFilter;

const KEPT_FILES: usize = 7;
/// How many of the newest log lines a report can copy.
const MAX_LINES: usize = 200;
pub const FOLDER_UNAVAILABLE: &str = "folder-unavailable";

/// Writes the logs to daily files in the logs folder. Paths are logged only at debug level, so
/// they never reach a release build's files.
pub fn start(app: &App) -> anyhow::Result<()> {
    let paths = app.path();
    let folder = paths.app_log_dir().context("no logs folder")?;
    fs::create_dir_all(&folder).context("cannot create the logs folder")?;

    let appender = appender(&folder)?;
    let (writer, guard) = tracing_appender::non_blocking(appender);
    let subscriber = tracing_subscriber::fmt()
        .with_max_level(level())
        .with_ansi(false)
        .with_writer(writer)
        .finish();
    tracing::subscriber::set_global_default(subscriber).context("cannot start writing the logs")?;
    // Dropping the guard stops the writer thread and loses the lines still buffered.
    app.manage(guard);

    tracing::debug!(
        config = ?paths.app_config_dir(),
        data = ?paths.app_data_dir(),
        logs = ?folder,
        "app folders"
    );
    Ok(())
}

fn appender(folder: &Path) -> anyhow::Result<RollingFileAppender> {
    RollingFileAppender::builder()
        .rotation(Rotation::DAILY)
        .filename_prefix("socle-tools")
        .filename_suffix("log")
        .max_log_files(KEPT_FILES)
        .build(folder)
        .context("cannot open the log file")
}

fn level() -> LevelFilter {
    if cfg!(debug_assertions) {
        return LevelFilter::DEBUG;
    }
    LevelFilter::INFO
}

#[tauri::command]
pub fn open_logs_folder(app: AppHandle) -> Result<(), String> {
    let folder = app.path().app_log_dir().map_err(|error| {
        tracing::warn!(error = %error, "logs folder unknown");
        FOLDER_UNAVAILABLE.to_owned()
    })?;
    app.opener()
        .open_path(folder.to_string_lossy(), None::<&str>)
        .map_err(|error| {
            // The opener's message can name the folder, so it stays at debug level.
            tracing::debug!(error = %error, "logs folder not opened");
            tracing::warn!("logs folder not opened");
            FOLDER_UNAVAILABLE.to_owned()
        })
}

/// The last lines of the newest log file, ready to paste into a report. Logs carry no file
/// contents (FND-10), so nothing is filtered. A missing folder or file means there is nothing
/// to copy yet and reads as an empty string.
#[tauri::command]
pub fn recent_logs(app: AppHandle) -> Result<String, String> {
    let folder = app.path().app_log_dir().map_err(|error| {
        tracing::warn!(error = %error, "logs folder unknown");
        FOLDER_UNAVAILABLE.to_owned()
    })?;
    read_recent_lines(&folder).map_err(|error| {
        tracing::warn!(error = %error, "recent logs not read");
        FOLDER_UNAVAILABLE.to_owned()
    })
}

fn read_recent_lines(folder: &Path) -> anyhow::Result<String> {
    let Some(path) = newest_log(folder)? else {
        return Ok(String::new());
    };
    let text = match fs::read_to_string(&path) {
        Ok(text) => text,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(String::new()),
        Err(error) => return Err(error).context("cannot read the newest log file"),
    };
    Ok(last_lines(&text, MAX_LINES))
}

/// The newest log is the one tracing_appender names with the greatest (latest) date; its file
/// names sort by date, so the greatest file name is the newest.
fn newest_log(folder: &Path) -> anyhow::Result<Option<PathBuf>> {
    let entries = match fs::read_dir(folder) {
        Ok(entries) => entries,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error).context("cannot list the logs folder"),
    };
    let mut newest: Option<PathBuf> = None;
    for entry in entries {
        let entry = entry.context("cannot read an entry of the logs folder")?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let is_newer = match &newest {
            Some(current) => path.file_name() > current.file_name(),
            None => true,
        };
        if is_newer {
            newest = Some(path);
        }
    }
    Ok(newest)
}

fn last_lines(text: &str, limit: usize) -> String {
    let count = text.lines().count();
    if count <= limit {
        return text.to_owned();
    }
    let mut lines: Vec<&str> = text.lines().collect();
    lines.split_off(lines.len() - limit).join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn logs_keep_at_most_seven_files() {
        let folder = tempfile::tempdir().unwrap();
        for day in 1..=9 {
            fs::write(
                folder
                    .path()
                    .join(format!("socle-tools.2020-01-0{day}.log")),
                "",
            )
            .unwrap();
        }

        appender(folder.path()).unwrap();

        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), KEPT_FILES);
    }

    #[test]
    fn recent_logs_returns_the_last_lines_of_the_newest_log() {
        let folder = tempfile::tempdir().unwrap();
        fs::write(
            folder.path().join("socle-tools.2020-01-01.log"),
            "old line\n".repeat(300),
        )
        .unwrap();
        let lines: Vec<String> = (1..=205).map(|line| format!("newest {line}")).collect();
        fs::write(
            folder.path().join("socle-tools.2020-01-02.log"),
            lines.join("\n"),
        )
        .unwrap();

        let result = read_recent_lines(folder.path()).unwrap();

        assert_eq!(result, lines[lines.len() - MAX_LINES..].join("\n"));
    }

    #[test]
    fn recent_logs_returns_an_empty_string_when_the_logs_folder_is_missing() {
        let folder = tempfile::tempdir().unwrap();
        let missing = folder.path().join("no-such-folder");

        assert_eq!(read_recent_lines(&missing).unwrap(), "");
    }
}
