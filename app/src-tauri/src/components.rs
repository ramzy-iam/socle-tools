use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use socle_net::{Components, NetError, Version, check_due, metered_connection};
use socle_sidecar::{Runner, TARGET, Tool};
use tauri::{App, AppHandle, Manager};

use crate::settings::SettingsState;
use crate::storage::StoragePaths;

/// yt-dlp's name in the component manifest and in the data folder.
const YT_DLP: &str = Tool::YtDlp.binary();
/// How often the watcher looks whether a check is due. A check that could not reach the server
/// is tried again after this, not a day later.
const WAKE_INTERVAL: Duration = Duration::from_secs(60 * 60);

/// Keeps yt-dlp up to date in the background (ARCHITECTURE §6.3, §10.3): uses the downloaded
/// version when it is newer than the bundled one, then checks the signed manifest at most once a
/// day. Never blocks the interface and never fails the start: the bundled yt-dlp always works,
/// and every problem goes to the log.
pub fn start(app: &App, runner: Runner, bundled: Option<&str>) {
    let Some(bundled) = bundled.and_then(|version| Version::parse(version).ok()) else {
        tracing::error!("the bundled yt-dlp has no valid version; updates are off");
        return;
    };
    let folder = app.state::<StoragePaths>().components().to_path_buf();
    let components = match Components::new(folder, TARGET) {
        Ok(components) => components,
        Err(error) => {
            tracing::error!(error = %chain(error), "component updates are off");
            return;
        }
    };
    let app = app.handle().clone();
    let spawned = thread::Builder::new()
        .name("component-updates".to_owned())
        .spawn(move || watch(&app, &components, &runner, bundled));
    if let Err(error) = spawned {
        tracing::error!(error = %error, "component updates not started");
    }
}

fn watch(app: &AppHandle, components: &Components, runner: &Runner, bundled: Version) {
    let settings = app.state::<SettingsState>();
    let mut in_use = use_installed(components, runner, bundled);
    let mut last_check = settings.components_checked_at();
    loop {
        let now = unix_now();
        if check_due(now, last_check, metered_connection()) {
            let on_fetched = || {
                last_check = Some(now);
                settings.record_components_check(now);
            };
            if let Some(version) = update(components, runner, &in_use, on_fetched) {
                in_use = version;
            }
        }
        thread::sleep(WAKE_INTERVAL);
    }
}

/// Gives the runner the downloaded yt-dlp when its signed manifest still checks and it is newer
/// than the bundled one (an app update may bring a newer one), and removes older versions.
/// Returns the version in use.
fn use_installed(components: &Components, runner: &Runner, bundled: Version) -> Version {
    let installed = components.installed(YT_DLP).unwrap_or_else(|error| {
        tracing::warn!(error = %chain(error), "downloaded yt-dlp ignored");
        None
    });
    let in_use = match installed {
        Some(installed) if installed.version > bundled => {
            tracing::info!(version = %installed.version, "downloaded yt-dlp in use");
            runner.use_downloaded(Tool::YtDlp, installed.program, installed.sha256);
            installed.version
        }
        _ => bundled,
    };
    components.remove_older(YT_DLP, &in_use);
    in_use
}

/// One check of the manifest. The runner switches to a new version only once it is verified
/// and in place, and the older one is removed only after that.
fn update(
    components: &Components,
    runner: &Runner,
    in_use: &Version,
    on_fetched: impl FnOnce(),
) -> Option<Version> {
    match components.update(YT_DLP, in_use, on_fetched) {
        Ok(Some(installed)) => {
            runner.use_downloaded(Tool::YtDlp, installed.program, installed.sha256);
            components.remove_older(YT_DLP, &installed.version);
            Some(installed.version)
        }
        Ok(None) => None,
        Err(error) => {
            tracing::warn!(error = %chain(error), "yt-dlp not updated; the current one stays");
            None
        }
    }
}

/// The error with its causes, which `Display` alone leaves out.
pub(crate) fn chain(error: NetError) -> String {
    format!("{:#}", anyhow::Error::new(error))
}

fn unix_now() -> u64 {
    // A clock before 1970 only makes the check due.
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs())
}
