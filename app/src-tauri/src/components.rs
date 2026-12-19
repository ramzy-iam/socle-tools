use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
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
/// and every problem goes to the log. Returns the handle the commands and the engine's retry
/// callback read; `None` when updates cannot run at all.
pub fn start(app: &App, runner: Runner, bundled: Option<&str>) -> Option<Arc<ComponentUpdates>> {
    let Some(bundled) = bundled.and_then(|version| Version::parse(version).ok()) else {
        tracing::error!("the bundled yt-dlp has no valid version; updates are off");
        return None;
    };
    let folder = app.state::<StoragePaths>().components().to_path_buf();
    let components = match Components::new(folder, TARGET) {
        Ok(components) => components,
        Err(error) => {
            tracing::error!(error = %chain(error), "component updates are off");
            return None;
        }
    };
    let in_use = use_installed(&components, &runner, &bundled);
    let last_check = app.state::<SettingsState>().components_checked_at();
    let updates = Arc::new(ComponentUpdates {
        app: app.handle().clone(),
        state: Mutex::new(State {
            components,
            runner,
            bundled,
            in_use,
            last_check,
        }),
    });
    app.manage(updates.clone());
    let watcher = updates.clone();
    let spawned = thread::Builder::new()
        .name("component-updates".to_owned())
        .spawn(move || watch(watcher));
    if let Err(error) = spawned {
        tracing::error!(error = %error, "component updates not started");
    }
    Some(updates)
}

/// The watcher: wakes every hour and fetches the manifest when the last check is a day old.
fn watch(updates: Arc<ComponentUpdates>) {
    loop {
        updates.check_if_due();
        thread::sleep(WAKE_INTERVAL);
    }
}

/// The state the watcher and the commands share, behind one mutex (DL-10). The network stays in
/// `socle_net` (`Components`); this type only orchestrates it.
pub struct ComponentUpdates {
    app: AppHandle,
    state: Mutex<State>,
}

struct State {
    components: Components,
    runner: Runner,
    bundled: Version,
    in_use: Version,
    last_check: Option<u64>,
}

impl ComponentUpdates {
    /// One hourly wake of the watcher: fetches the manifest only when the last check is a day
    /// old, exactly as before.
    fn check_if_due(&self) {
        let now = unix_now();
        let mut state = lock(&self.state);
        if check_due(now, state.last_check, metered_connection()) {
            self.update(&mut state, now);
        }
    }

    /// One manifest check right away, whatever the daily schedule (still never on a metered
    /// connection). Returns true when a newer version is now in use, so that a download that
    /// failed for an unknown reason can be tried once more (DL-10).
    pub fn check_now(&self) -> bool {
        if metered_connection() {
            return false;
        }
        let now = unix_now();
        let mut state = lock(&self.state);
        self.update(&mut state, now)
    }

    /// Called when Settings → Storage clears the downloaded components: back to the bundled
    /// version, and the last check is forgotten in memory and in settings, so the watcher
    /// fetches again at its next wake (within an hour). The runner already falls back to the
    /// bundled binary when the downloaded file is missing, so nothing else is needed.
    pub fn forget(&self) {
        let mut state = lock(&self.state);
        state.forget();
        self.app.state::<SettingsState>().forget_components_check();
    }

    /// The version of the download part in use now, shown in Settings → About.
    pub fn version_in_use(&self) -> String {
        lock(&self.state).in_use.to_string()
    }

    /// One check of the manifest. The runner switches to a new version only once it is verified
    /// and in place, and the older one is removed only after that. `on_fetched` records the
    /// check once the manifest arrived, so a fetch that could not reach the server is retried at
    /// the next wake, not a day later.
    fn update(&self, state: &mut State, now: u64) -> bool {
        let mut fetched = false;
        let on_fetched = || {
            fetched = true;
            self.app
                .state::<SettingsState>()
                .record_components_check(now);
        };
        let result = state.components.update(YT_DLP, &state.in_use, on_fetched);
        if fetched {
            state.last_check = Some(now);
        }
        match result {
            Ok(Some(installed)) => {
                state
                    .runner
                    .use_downloaded(Tool::YtDlp, installed.program, installed.sha256);
                state.components.remove_older(YT_DLP, &installed.version);
                state.in_use = installed.version;
                true
            }
            Ok(None) => false,
            Err(error) => {
                tracing::warn!(error = %chain(error), "yt-dlp not updated; the current one stays");
                false
            }
        }
    }
}

impl State {
    /// Back to the bundled version, and no last check: the watcher fetches again at its next wake.
    fn forget(&mut self) {
        self.in_use = self.bundled.clone();
        self.last_check = None;
    }
}

/// Gives the runner the downloaded yt-dlp when its signed manifest still checks and it is newer
/// than the bundled one (an app update may bring a newer one), and removes older versions.
/// Returns the version in use.
fn use_installed(components: &Components, runner: &Runner, bundled: &Version) -> Version {
    let installed = components.installed(YT_DLP).unwrap_or_else(|error| {
        tracing::warn!(error = %chain(error), "downloaded yt-dlp ignored");
        None
    });
    let in_use = match installed {
        Some(installed) if installed.version > *bundled => {
            tracing::info!(version = %installed.version, "downloaded yt-dlp in use");
            runner.use_downloaded(Tool::YtDlp, installed.program, installed.sha256);
            installed.version
        }
        _ => bundled.clone(),
    };
    components.remove_older(YT_DLP, &in_use);
    in_use
}

/// The error with its causes, which `Display` alone leaves out.
pub(crate) fn chain(error: NetError) -> String {
    format!("{:#}", anyhow::Error::new(error))
}

/// The watcher never panics while it holds its lock, so a poisoned lock still holds consistent
/// data: it is used rather than turned into a second failure.
fn lock(state: &Mutex<State>) -> MutexGuard<'_, State> {
    state.lock().unwrap_or_else(PoisonError::into_inner)
}

fn unix_now() -> u64 {
    // A clock before 1970 only makes the check due.
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs())
}

#[cfg(test)]
mod tests {
    use socle_sidecar::Pins;

    use super::*;

    #[test]
    fn forgetting_returns_to_the_bundled_version_and_forgets_the_last_check() {
        let folder = tempfile::tempdir().unwrap();
        let components = Components::new(folder.path().to_path_buf(), TARGET).unwrap();
        let runner = Runner::new(folder.path().to_path_buf(), Pins::bundled().unwrap());
        let bundled = Version::parse("2026.11.23").unwrap();
        let mut state = State {
            components,
            runner,
            bundled: bundled.clone(),
            in_use: Version::parse("2026.12.01").unwrap(),
            last_check: Some(1_800_000_000),
        };

        state.forget();

        assert_eq!(state.in_use, bundled);
        assert_eq!(state.last_check, None);
    }
}
