use std::path::PathBuf;
use std::sync::Arc;

use anyhow::Context;
use serde::Serialize;
use socle_engine::files::FileKind;
use socle_engine::operation::{Operation, Resource};
use socle_engine::registry::Registry;
use socle_engine::{media_download, pdfium, sidecar};
use socle_sidecar::{Pins, Runner, Tool};
use tauri::{App, Manager, State};
use ts_rs::TS;

use crate::{components, js_runtime};

#[derive(Debug, Serialize, TS)]
pub struct ToolInfo {
    id: &'static str,
    accepts: &'static [FileKind],
    #[ts(type = "unknown")]
    options_schema: serde_json::Value,
    resource: Resource,
}

impl ToolInfo {
    fn new(operation: &dyn Operation) -> Self {
        Self {
            id: operation.id(),
            accepts: operation.accepts(),
            options_schema: operation.options_schema().to_value(),
            resource: operation.resource(),
        }
    }
}

/// The folder `tauri.build.conf.json` bundles the libraries under, and `pnpm fetch-deps` fills.
const LIBRARIES: &str = "libraries";
/// The folder `pnpm fetch-deps` places the sidecars in.
const BINARIES: &str = "binaries";

/// A duplicate operation id stops the start-up: the id is also the MCP tool name.
pub fn start(app: &App) -> anyhow::Result<()> {
    pdfium::set_library_folder(library_folder(app)?);
    let pins = Pins::bundled().context("cannot read the sidecar pins")?;
    let bundled_yt_dlp = pins.version(Tool::YtDlp).map(str::to_owned);
    let runner = runner(pins)?;
    if let Some(updates) = components::start(app, runner.clone(), bundled_yt_dlp.as_deref()) {
        // The engine knows nothing about the network, so it is given this callback: a download
        // that failed for an unknown reason asks whether a newer download part is now in use,
        // then tries the same download once more in the same job (DL-10).
        media_download::set_update_check(Box::new(move || updates.check_now()));
    }
    js_runtime::start(app, runner.clone());
    sidecar::set_runner(runner);
    let registry = Registry::builtin().context("cannot list the operations")?;
    // Shared with the job queue (`jobs::start`).
    app.manage(Arc::new(registry));
    Ok(())
}

/// Only builds made with `tauri.build.conf.json` carry the libraries; `pnpm tauri dev` reads the
/// folder `pnpm fetch-deps` filled.
fn library_folder(app: &App) -> anyhow::Result<PathBuf> {
    if cfg!(debug_assertions) {
        return Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(LIBRARIES));
    }
    let resources = app
        .path()
        .resource_dir()
        .context("cannot find the app's resources folder")?;
    Ok(resources.join(LIBRARIES))
}

/// `pnpm tauri dev` runs the sidecars `pnpm fetch-deps` placed; an installed app, the ones Tauri's
/// `externalBin` puts next to its executable (ARCHITECTURE §6.2).
fn runner(pins: Pins) -> anyhow::Result<Runner> {
    if cfg!(debug_assertions) {
        let folder = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(BINARIES);
        return Ok(Runner::fetched(folder, pins));
    }
    let executable = std::env::current_exe().context("cannot find the running executable")?;
    let folder = executable
        .parent()
        .context("the running executable has no folder")?;
    Ok(Runner::new(folder.to_path_buf(), pins))
}

#[tauri::command]
pub fn list_tools(registry: State<'_, Arc<Registry>>) -> Vec<ToolInfo> {
    tool_infos(&registry)
}

fn tool_infos(registry: &Registry) -> Vec<ToolInfo> {
    registry.operations().map(ToolInfo::new).collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use socle_engine::job::JobContext;
    use socle_engine::operation::{Item, OpError, RunFuture};

    use super::*;

    struct Sample;

    impl Operation for Sample {
        fn id(&self) -> &'static str {
            "sample_convert"
        }

        fn accepts(&self) -> &'static [FileKind] {
            &[FileKind::Jpeg, FileKind::Heic]
        }

        fn options_schema(&self) -> schemars::Schema {
            schemars::json_schema!({
                "type": "object",
                "properties": { "quality": { "type": "integer", "default": 85 } }
            })
        }

        fn check_options(&self, _options: &serde_json::Value) -> Result<(), OpError> {
            Ok(())
        }

        fn resource(&self) -> Resource {
            Resource::Cpu
        }

        fn run<'a>(
            &'a self,
            _item: Item,
            _options: serde_json::Value,
            _ctx: &'a JobContext,
        ) -> RunFuture<'a> {
            Box::pin(async { Ok(Vec::new()) })
        }
    }

    #[test]
    fn build_config_bundles_the_libraries_folder_the_app_reads() {
        let config_path = concat!(env!("CARGO_MANIFEST_DIR"), "/tauri.build.conf.json");
        let config: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(config_path).unwrap()).unwrap();

        let resources = config["bundle"]["resources"].as_object().unwrap();

        assert_eq!(
            resources[&format!("{LIBRARIES}/*")],
            json!(format!("{LIBRARIES}/"))
        );
    }

    #[test]
    fn registered_operation_is_listed_with_its_id_kinds_and_options_schema() {
        let registry = Registry::new(vec![Box::new(Sample)]).unwrap();

        let listed = serde_json::to_value(tool_infos(&registry)).unwrap();

        assert_eq!(
            listed,
            json!([{
                "id": "sample_convert",
                "accepts": ["jpeg", "heic"],
                "options_schema": {
                    "type": "object",
                    "properties": { "quality": { "type": "integer", "default": 85 } }
                },
                "resource": "cpu"
            }])
        );
    }
}
