use std::fs;
use std::sync::Mutex;

use anyhow::Context;
use socle_store::settings::SettingsFile;
use socle_store::{cache, database};
use tauri::{App, Manager};

use crate::settings::{self, SettingsState};

pub fn start(app: &App) -> anyhow::Result<()> {
    let paths = app.path();
    let config = paths.app_config_dir().context("no config folder")?;
    let data = paths.app_data_dir().context("no data folder")?;
    // On Windows the cache folder is the app's local data folder, shared with the webview's
    // data and the logs: only this sub-folder is ever emptied.
    let cache_folder = paths
        .app_cache_dir()
        .context("no cache folder")?
        .join("temporary");
    tracing::debug!(folder = ?cache_folder, "temporary files folder");
    fs::create_dir_all(&config).context("cannot create the config folder")?;
    fs::create_dir_all(&data).context("cannot create the data folder")?;

    let settings =
        SettingsFile::load(&config.join("settings.json")).context("cannot load settings")?;
    settings::apply_theme(app.handle(), settings.settings().theme);
    // Managed before anything else can fail, so a start-up failure dialog can use the saved
    // language.
    app.manage(SettingsState::new(settings));
    let database =
        database::open(&data.join("socle-tools.db")).context("cannot open the database")?;

    // Left-over temporary files only take space: a failure here must not stop the app.
    if let Err(error) = cache::clean(&cache_folder) {
        tracing::warn!(error = %error, "cache folder not fully cleaned");
    }

    app.manage(Mutex::new(database));
    Ok(())
}
