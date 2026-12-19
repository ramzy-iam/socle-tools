use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;
use socle_store::settings::{Settings, SettingsChanges, SettingsFile, Theme};
use tauri::{AppHandle, State};
use ts_rs::TS;

use crate::allowed::AllowedPaths;
use crate::locales::LANGUAGES;

/// Returned when the settings lock was poisoned by a panic during an earlier save.
const SAVE_FAILED: &str = "settings-save-failed";

pub struct SettingsState {
    file: Mutex<SettingsFile>,
    system_language: Option<String>,
}

impl SettingsState {
    pub fn new(file: SettingsFile) -> Self {
        Self {
            file: Mutex::new(file),
            system_language: sys_locale::get_locale(),
        }
    }

    /// The language saved in Settings, if any. `None` too when an earlier panic poisoned the
    /// lock: the caller then follows the system language, as when nothing is saved.
    pub fn language(&self) -> Option<String> {
        let file = self.file.lock().ok()?;
        file.settings().language.clone()
    }

    /// The folder chosen for outputs; `None` puts them next to each original. Unlike the
    /// language, a poisoned lock is an error: guessing could write files where the user did not
    /// ask.
    pub fn output_folder(&self) -> Result<Option<PathBuf>, String> {
        let file = self.file.lock().map_err(|_| SAVE_FAILED.to_owned())?;
        Ok(file.settings().output_folder.clone())
    }

    /// When the component manifest was last fetched; `None` too when the lock was poisoned, so
    /// the check simply runs.
    pub fn components_checked_at(&self) -> Option<u64> {
        let file = self.file.lock().ok()?;
        file.settings().components_checked_at
    }

    /// The app update version the person dismissed with Later; `None` when nothing was dismissed
    /// or when the lock was poisoned, so the version is then announced again.
    pub fn dismissed_update_version(&self) -> Option<String> {
        let file = self.file.lock().ok()?;
        file.settings().dismissed_update_version.clone()
    }

    /// A failure only means the next start checks again: it is logged, never shown.
    pub fn record_components_check(&self, at: u64) {
        let Ok(mut file) = self.file.lock() else {
            tracing::warn!("component check time not saved: settings lock poisoned");
            return;
        };
        if let Err(error) = file.record_components_check(at) {
            tracing::warn!(error = %error, "component check time not saved");
        }
    }

    /// Forget when the component manifest was last fetched, so the watcher fetches it again at
    /// its next wake after Settings → Storage cleared the components (DL-10).
    pub fn forget_components_check(&self) {
        let Ok(mut file) = self.file.lock() else {
            tracing::warn!("component check time not forgotten: settings lock poisoned");
            return;
        };
        if let Err(error) = file.forget_components_check() {
            tracing::warn!(error = %error, "component check time not forgotten");
        }
    }
}

/// `system_language` stays apart from the saved `language`, so the interface never sends the
/// system language back as a choice.
#[derive(Debug, Serialize, TS)]
pub struct SettingsView {
    #[ts(type = "number")]
    schema_version: u64,
    language: Option<String>,
    system_language: Option<String>,
    theme: Theme,
    output_folder: Option<PathBuf>,
    welcome_seen: bool,
    sidebar_collapsed: bool,
    download_reminder_seen: bool,
    dismissed_update_version: Option<String>,
}

impl SettingsView {
    fn new(settings: &Settings, system_language: Option<String>) -> Self {
        Self {
            schema_version: settings.schema_version,
            language: settings.language.clone(),
            system_language,
            theme: settings.theme,
            output_folder: settings.output_folder.clone(),
            welcome_seen: settings.welcome_seen,
            sidebar_collapsed: settings.sidebar_collapsed,
            download_reminder_seen: settings.download_reminder_seen,
            dismissed_update_version: settings.dismissed_update_version.clone(),
        }
    }
}

#[tauri::command]
pub fn get_settings(state: State<'_, SettingsState>) -> Result<SettingsView, String> {
    let file = state.file.lock().map_err(|_| SAVE_FAILED.to_owned())?;
    Ok(SettingsView::new(
        file.settings(),
        state.system_language.clone(),
    ))
}

#[tauri::command]
pub fn set_settings(
    app: AppHandle,
    state: State<'_, SettingsState>,
    allowed: State<'_, AllowedPaths>,
    changes: SettingsChanges,
) -> Result<SettingsView, String> {
    check_output_folder(&allowed, &changes)?;
    let theme_changed = changes.theme.is_some();
    let mut file = state.file.lock().map_err(|_| SAVE_FAILED.to_owned())?;
    let settings = file.update(changes, LANGUAGES).map_err(|error| {
        tracing::warn!(error = %error, "settings not saved");
        error.code().to_owned()
    })?;
    if theme_changed {
        apply_theme(&app, settings.theme);
    }
    Ok(SettingsView::new(settings, state.system_language.clone()))
}

/// A new output folder must have been picked with the folder dialog; going back to "next to the
/// originals" needs no check.
fn check_output_folder(allowed: &AllowedPaths, changes: &SettingsChanges) -> Result<(), String> {
    match &changes.output_folder {
        Some(Some(folder)) => allowed.check_folder(folder),
        _ => Ok(()),
    }
}

/// The interface draws its own theme, but the title bar is the system's and follows the window
/// theme; on Windows the webview's `prefers-color-scheme` follows it too.
pub fn apply_theme(app: &AppHandle, theme: Theme) {
    app.set_theme(window_theme(theme));
}

/// `None` lets the window follow the operating system.
fn window_theme(theme: Theme) -> Option<tauri::Theme> {
    match theme {
        Theme::System => None,
        Theme::Light => Some(tauri::Theme::Light),
        Theme::Dark => Some(tauri::Theme::Dark),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn light_and_dark_force_the_window_theme_and_system_follows_the_os() {
        assert_eq!(window_theme(Theme::System), None);
        assert_eq!(window_theme(Theme::Light), Some(tauri::Theme::Light));
        assert_eq!(window_theme(Theme::Dark), Some(tauri::Theme::Dark));
    }

    #[test]
    fn settings_accept_only_an_output_folder_picked_with_the_folder_dialog() {
        let allowed = AllowedPaths::default();
        let picked = PathBuf::from("/home/amina/Results");
        allowed.add_folder(picked.clone());
        let change = |folder: Option<PathBuf>| SettingsChanges {
            output_folder: Some(folder),
            ..SettingsChanges::default()
        };

        assert_eq!(check_output_folder(&allowed, &change(Some(picked))), Ok(()));
        assert_eq!(check_output_folder(&allowed, &change(None)), Ok(()));
        assert_eq!(
            check_output_folder(&allowed, &change(Some(PathBuf::from("/etc")))).unwrap_err(),
            "path-not-allowed"
        );
    }
}
