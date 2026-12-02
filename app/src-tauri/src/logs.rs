use std::fs;
use std::path::Path;

use anyhow::Context;
use tauri::{App, AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;
use tracing_appender::rolling::{RollingFileAppender, Rotation};
use tracing_subscriber::filter::LevelFilter;

const KEPT_FILES: usize = 7;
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
}
