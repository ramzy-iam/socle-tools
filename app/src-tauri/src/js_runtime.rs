use std::io;
use std::ops::ControlFlow;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use socle_engine::job::CANCELLED;
use socle_engine::output::DISK_FULL;
use socle_net::{JsRuntime, NetError};
use socle_sidecar::{Runner, TARGET};
use tauri::{App, AppHandle, Manager, State};
use ts_rs::TS;

use crate::bindings;
use crate::components::chain;
use crate::storage::StoragePaths;

/// The JavaScript runtime could not be downloaded or put in place.
pub const COMPONENT_DOWNLOAD_FAILED: &str = "component-download-failed";
/// The download, or the program inside it, does not match its SHA-256; it was deleted.
pub const COMPONENT_DAMAGED: &str = "component-damaged";
/// The interface redraws its bar a few times a second at most.
const PROGRESS_INTERVAL: Duration = Duration::from_millis(250);

/// The JavaScript runtime some sites need (DL-03), as the interface shows it before asking.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct JsRuntimeStatus {
    /// Set once installed; empty again once Settings → Storage removed it.
    pub installed_version: Option<String>,
    /// The size of the download, shown before asking.
    #[ts(type = "number")]
    pub download_bytes: u64,
    /// The space it takes once installed.
    #[ts(type = "number")]
    pub installed_bytes: u64,
}

/// Sent while the runtime downloads, a few times a second, and once complete.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct JsRuntimeProgress {
    #[ts(type = "number")]
    pub received_bytes: u64,
    #[ts(type = "number")]
    pub total_bytes: u64,
}

/// Installs the runtime when the person agrees, one install at a time, and gives it to the runner.
pub struct JsRuntimeInstaller {
    /// `None` when no release is pinned for this system; the commands then fail.
    runtime: Option<JsRuntime>,
    runner: Runner,
    installing: Mutex<()>,
    cancel: AtomicBool,
}

/// Gives the runner the runtime already installed, if any; the runner checks its SHA-256 before
/// every start, so a file removed or altered since is simply not used.
pub fn start(app: &App, runner: Runner) {
    let folder = app.state::<StoragePaths>().components().to_path_buf();
    let runtime = match JsRuntime::new(&folder, TARGET) {
        Ok(runtime) => Some(runtime),
        Err(error) => {
            tracing::error!(error = %chain(error), "JavaScript runtime unavailable");
            None
        }
    };
    if let Some(installed) = runtime.as_ref().and_then(JsRuntime::installed) {
        tracing::info!(version = %installed.version, "JavaScript runtime in use");
        runner.use_js_runtime(installed.program, installed.sha256);
    }
    app.manage(Arc::new(JsRuntimeInstaller {
        runtime,
        runner,
        installing: Mutex::new(()),
        cancel: AtomicBool::new(false),
    }));
}

impl JsRuntimeInstaller {
    fn runtime(&self) -> Result<&JsRuntime, String> {
        self.runtime
            .as_ref()
            .ok_or_else(|| COMPONENT_DOWNLOAD_FAILED.to_owned())
    }

    /// A second call waits for the first, then finds the runtime installed.
    fn install(
        &self,
        mut on_progress: impl FnMut(JsRuntimeProgress),
    ) -> Result<JsRuntimeStatus, String> {
        let runtime = self.runtime()?;
        let _one_at_a_time = self
            .installing
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        self.cancel.store(false, Ordering::SeqCst);
        let total_bytes = runtime.download_bytes();
        let mut last_sent: Option<Instant> = None;
        let installed = runtime
            .install(&mut |received_bytes| {
                if self.cancel.load(Ordering::SeqCst) {
                    return ControlFlow::Break(());
                }
                let due = received_bytes == total_bytes
                    || last_sent.is_none_or(|sent| sent.elapsed() >= PROGRESS_INTERVAL);
                if due {
                    last_sent = Some(Instant::now());
                    on_progress(JsRuntimeProgress {
                        received_bytes,
                        total_bytes,
                    });
                }
                ControlFlow::Continue(())
            })
            .map_err(error_code)?;
        self.runner
            .use_js_runtime(installed.program, installed.sha256);
        Ok(status(runtime))
    }
}

fn status(runtime: &JsRuntime) -> JsRuntimeStatus {
    JsRuntimeStatus {
        installed_version: runtime
            .installed()
            .map(|installed| installed.version.to_string()),
        download_bytes: runtime.download_bytes(),
        installed_bytes: runtime.installed_bytes(),
    }
}

/// The code the interface reads; the reason goes to the log.
fn error_code(error: NetError) -> String {
    let code = match &error {
        NetError::Cancelled => return CANCELLED.to_owned(),
        NetError::HashMismatch { .. }
        | NetError::Archive(_)
        | NetError::UnexpectedArchive { .. } => COMPONENT_DAMAGED,
        NetError::File { source, .. } if source.kind() == io::ErrorKind::StorageFull => DISK_FULL,
        _ => COMPONENT_DOWNLOAD_FAILED,
    };
    tracing::warn!(error = %chain(error), "JavaScript runtime not installed");
    code.to_owned()
}

#[tauri::command]
pub fn get_js_runtime(
    installer: State<'_, Arc<JsRuntimeInstaller>>,
) -> Result<JsRuntimeStatus, String> {
    installer.runtime().map(status)
}

/// Downloads and installs the runtime, sending `js-runtime-progress`; called only once the person
/// agreed. The analysis of the link, asked again afterwards, no longer reports it as needed.
#[tauri::command]
pub async fn install_js_runtime(
    app: AppHandle,
    installer: State<'_, Arc<JsRuntimeInstaller>>,
) -> Result<JsRuntimeStatus, String> {
    let installer = Arc::clone(&installer);
    tauri::async_runtime::spawn_blocking(move || {
        installer.install(|progress| {
            if let Err(error) = bindings::emit(&app, progress) {
                tracing::warn!(error = %error, "runtime progress not sent to the interface");
            }
        })
    })
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "JavaScript runtime install stopped");
        COMPONENT_DOWNLOAD_FAILED.to_owned()
    })?
}

/// Stops the install under way, which then fails with `cancelled`; what arrived is kept, so the
/// next install resumes.
#[tauri::command]
pub fn cancel_js_runtime_install(installer: State<'_, Arc<JsRuntimeInstaller>>) {
    installer.cancel.store(true, Ordering::SeqCst);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn install_failures_become_plain_codes() {
        let damaged = NetError::HashMismatch {
            component: "deno".to_owned(),
            version: "2.9.8".to_owned(),
        };
        let disk_full = NetError::File {
            action: "write a partial download",
            source: io::Error::from(io::ErrorKind::StorageFull),
        };
        let offline = NetError::Status {
            url: "https://example.org/deno.zip".to_owned(),
            status: 503,
        };

        assert_eq!(error_code(damaged), COMPONENT_DAMAGED);
        assert_eq!(error_code(disk_full), DISK_FULL);
        assert_eq!(error_code(offline), COMPONENT_DOWNLOAD_FAILED);
        assert_eq!(error_code(NetError::Cancelled), CANCELLED);
    }
}
