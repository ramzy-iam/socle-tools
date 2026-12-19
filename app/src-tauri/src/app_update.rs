use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use serde::Serialize;
use tauri::{App, AppHandle, Manager, State};
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};
use ts_rs::TS;

use crate::bindings;
use crate::settings::SettingsState;

/// The update server could not be read; the reason goes to the log.
pub const UPDATE_CHECK_FAILED: &str = "update-check-failed";
/// The update could not be downloaded; the reason goes to the log.
pub const UPDATE_DOWNLOAD_FAILED: &str = "update-download-failed";
/// The update's signature does not match the key built into the app; nothing is installed.
pub const UPDATE_SIGNATURE_INVALID: &str = "update-signature-invalid";

/// How often the app checks for an update while it runs.
const CHECK_INTERVAL: Duration = Duration::from_secs(24 * 60 * 60);
/// The first check waits for the window to be up, so the interface is ready to hear the event.
const STARTUP_DELAY: Duration = Duration::from_secs(5);

/// An update the interface can show: its version, what is new, its size, and whether this
/// installation can apply it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct AppUpdate {
    pub version: String,
    pub notes: Option<String>,
    #[ts(type = "number | null")]
    pub size_bytes: Option<u64>,
    pub installable: bool,
}

/// Sent while the update downloads, a few times a second, and once complete.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct AppUpdateProgress {
    #[ts(type = "number")]
    pub received_bytes: u64,
    #[ts(type = "number")]
    pub total_bytes: u64,
}

/// The update found by the last check and its downloaded bytes, kept between the commands. The
/// updater verifies the signature itself, before the bytes are returned or installed.
#[derive(Default)]
pub struct AppUpdateState {
    update: Mutex<Option<Update>>,
    bytes: Mutex<Option<Vec<u8>>>,
}

/// Starts the scheduled check: once at start-up, then every 24 hours while the app runs, never on
/// a metered connection. Never blocks the start-up and never fails it: an update is an offer, and
/// every problem goes to the log.
pub fn start(app: &App) {
    app.manage(Arc::new(AppUpdateState::default()));
    let app = app.handle().clone();
    let spawned = std::thread::Builder::new()
        .name("app-updates".to_owned())
        .spawn(move || watch(&app));
    if let Err(error) = spawned {
        tracing::error!(error = %error, "app update checks not started");
    }
}

fn watch(app: &AppHandle) {
    std::thread::sleep(STARTUP_DELAY);
    loop {
        if !socle_net::metered_connection() {
            announce_if_new(app);
        }
        std::thread::sleep(CHECK_INTERVAL);
    }
}

/// One check, announced when it found a version the person has not dismissed.
fn announce_if_new(app: &AppHandle) {
    let state = Arc::clone(&app.state::<Arc<AppUpdateState>>());
    match tauri::async_runtime::block_on(check(app, &state)) {
        Ok(Some(update)) => {
            let dismissed = app.state::<SettingsState>().dismissed_update_version();
            if !should_announce(&update.version, dismissed.as_deref()) {
                return;
            }
            if let Err(error) = bindings::emit(app, update) {
                tracing::warn!(error = %error, "update availability not sent to the interface");
            }
        }
        Ok(None) => {}
        Err(code) => {
            tracing::warn!(code = %code, "app update check failed");
        }
    }
}

/// Whether a found version should be announced: not when it is the one the person dismissed.
fn should_announce(version: &str, dismissed: Option<&str>) -> bool {
    Some(version) != dismissed
}

/// Checks the endpoint for an update, keeps it for a later download, and returns what the
/// interface shows. `None` means the installed version is the latest.
async fn check(app: &AppHandle, state: &Arc<AppUpdateState>) -> Result<Option<AppUpdate>, String> {
    let updater = app.updater().map_err(|error| {
        tracing::warn!(error = %error, "update check could not start");
        UPDATE_CHECK_FAILED.to_owned()
    })?;
    let update = updater.check().await.map_err(|error| {
        tracing::warn!(error = %error, "update check failed");
        UPDATE_CHECK_FAILED.to_owned()
    })?;
    let Some(update) = update else {
        return Ok(None);
    };
    let app_update = describe(&update, installable());
    *state.update.lock().unwrap_or_else(PoisonError::into_inner) = Some(update);
    Ok(Some(app_update))
}

fn describe(update: &Update, installable: bool) -> AppUpdate {
    AppUpdate {
        version: update.version.clone(),
        notes: update.body.clone(),
        size_bytes: size_from_json(&update.raw_json, &update.target),
        installable,
    }
}

/// The size a release announces for the current target, from its raw manifest; `None` when the
/// entry carries no `size`.
fn size_from_json(raw_json: &serde_json::Value, target: &str) -> Option<u64> {
    raw_json
        .get("platforms")?
        .get(target)?
        .get("size")?
        .as_u64()
}

/// Whether the update can be installed in place: everywhere except a Linux build that is not an
/// AppImage. A `.deb` install is updated through its package manager, so the interface offers the
/// download page instead.
fn installable_on(os: &str, appimage_set: bool) -> bool {
    os != "linux" || appimage_set
}

fn installable() -> bool {
    installable_on(std::env::consts::OS, std::env::var_os("APPIMAGE").is_some())
}

fn kept_update(state: &Arc<AppUpdateState>) -> Result<Update, String> {
    state
        .update
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .clone()
        .ok_or_else(|| UPDATE_DOWNLOAD_FAILED.to_owned())
}

/// The code the interface reads; the reason goes to the log.
fn error_code(error: UpdaterError) -> String {
    let code = if is_signature_error(&error) {
        UPDATE_SIGNATURE_INVALID
    } else {
        UPDATE_DOWNLOAD_FAILED
    };
    tracing::warn!(error = %error, "update not downloaded or installed");
    code.to_owned()
}

fn is_signature_error(error: &UpdaterError) -> bool {
    matches!(
        error,
        UpdaterError::Minisign(_)
            | UpdaterError::SignatureUtf8(_)
            | UpdaterError::Base64(_)
            | UpdaterError::SignedVersionMismatch { .. }
            | UpdaterError::MissingSignedVersion
    )
}

/// Checks for an update and keeps it, so a later Update click can download it.
#[tauri::command]
pub async fn check_app_update(
    app: AppHandle,
    state: State<'_, Arc<AppUpdateState>>,
) -> Result<Option<AppUpdate>, String> {
    check(&app, &state).await
}

/// Downloads the update kept by the last check, sending `app-update-progress`; its signature is
/// verified before the bytes are kept. The bytes are kept in state for `install_app_update`.
#[tauri::command]
pub async fn download_app_update(
    app: AppHandle,
    state: State<'_, Arc<AppUpdateState>>,
) -> Result<(), String> {
    let update = kept_update(&state)?;
    let app_for_progress = app.clone();
    // The updater reports each chunk's length, so the received bytes are added up here.
    let mut received: u64 = 0;
    let bytes = update
        .download(
            |chunk_len, total| {
                received += chunk_len as u64;
                let Some(total_bytes) = total else {
                    return;
                };
                if let Err(error) = bindings::emit(
                    &app_for_progress,
                    AppUpdateProgress {
                        received_bytes: received,
                        total_bytes,
                    },
                ) {
                    tracing::warn!(error = %error, "update progress not sent to the interface");
                }
            },
            || {},
        )
        .await
        .map_err(error_code)?;
    *state.bytes.lock().unwrap_or_else(PoisonError::into_inner) = Some(bytes);
    Ok(())
}

/// Installs the downloaded update, then restarts. The updater verifies the signature again before
/// touching anything; a package that does not match is never installed.
#[tauri::command]
pub async fn install_app_update(
    app: AppHandle,
    state: State<'_, Arc<AppUpdateState>>,
) -> Result<(), String> {
    let update = kept_update(&state)?;
    let bytes = state
        .bytes
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .clone()
        .ok_or_else(|| UPDATE_DOWNLOAD_FAILED.to_owned())?;
    // Installing rewrites files on disk and, on Windows, launches the installer and exits.
    tauri::async_runtime::spawn_blocking(move || update.install(&bytes))
        .await
        .map_err(|error| {
            tracing::error!(error = %error, "update install stopped");
            UPDATE_DOWNLOAD_FAILED.to_owned()
        })?
        .map_err(error_code)?;
    // The update is in place; restart to run it. `restart` never returns.
    app.restart()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn the_size_comes_from_the_platform_entry_and_is_none_when_absent() {
        let manifest = json!({
            "version": "0.2.0",
            "platforms": {
                "windows-x86_64": { "url": "https://example.org/w", "signature": "s", "size": 12_345 },
                "darwin-aarch64": { "url": "https://example.org/m", "signature": "s" }
            }
        });

        assert_eq!(size_from_json(&manifest, "windows-x86_64"), Some(12_345));
        assert_eq!(size_from_json(&manifest, "darwin-aarch64"), None);
        assert_eq!(size_from_json(&manifest, "linux-x86_64"), None);
    }

    #[test]
    fn only_a_linux_build_that_is_not_an_appimage_cannot_update_itself() {
        assert!(installable_on("windows", false));
        assert!(installable_on("macos", false));
        assert!(installable_on("linux", true));
        assert!(!installable_on("linux", false));
    }

    #[test]
    fn the_dismissed_version_is_not_announced_again() {
        assert!(should_announce("0.2.0", None));
        assert!(should_announce("0.2.0", Some("0.1.0")));
        assert!(!should_announce("0.2.0", Some("0.2.0")));
    }
}
