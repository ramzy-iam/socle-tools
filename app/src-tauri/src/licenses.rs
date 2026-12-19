use std::path::PathBuf;

use tauri::path::BaseDirectory;
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

/// The name `tauri.build.conf.json` bundles the generated notices under.
const THIRD_PARTY_LICENSES: &str = "THIRD_PARTY_LICENSES.txt";
const TOOL_MISSING: &str = "tool-missing";

/// Opens the third-party licences bundled with the app. The path is fixed here: the interface
/// only asks for the file to be opened.
#[tauri::command]
pub fn open_third_party_licenses(app: AppHandle) -> Result<(), String> {
    let path = bundled_notices(&app)?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|error| {
            // The opener's message can name the install folder, so it stays at debug level.
            tracing::debug!(error = %error, "third-party licences not opened");
            tracing::warn!("third-party licences not opened");
            TOOL_MISSING.to_owned()
        })
}

fn bundled_notices(app: &AppHandle) -> Result<PathBuf, String> {
    let path = app
        .path()
        .resolve(THIRD_PARTY_LICENSES, BaseDirectory::Resource)
        .map_err(|error| {
            tracing::warn!(error = %error, "resources folder unknown");
            TOOL_MISSING.to_owned()
        })?;
    if !path.is_file() {
        // Only builds made with tauri.build.conf.json carry the notices; `pnpm tauri dev` does not.
        tracing::warn!("third-party licences not bundled");
        return Err(TOOL_MISSING.to_owned());
    }
    Ok(path)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    #[test]
    fn build_config_bundles_the_notices_under_the_name_the_command_opens() {
        let config_path = concat!(env!("CARGO_MANIFEST_DIR"), "/tauri.build.conf.json");
        let config: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(config_path).unwrap()).unwrap();

        let resources = config["bundle"]["resources"].as_object().unwrap();

        assert!(
            resources
                .values()
                .any(|bundled_as| bundled_as == THIRD_PARTY_LICENSES)
        );
    }
}
