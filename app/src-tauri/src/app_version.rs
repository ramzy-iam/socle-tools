use std::sync::Arc;

use tauri::State;

use crate::components::ComponentUpdates;

/// The version About shows. It is the one Cargo builds the app with (`version.workspace = true`),
/// and Tauri's own package info reads the same value because `tauri.conf.json` names no version.
#[tauri::command]
pub fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_owned()
}

/// The version of the download part in use, shown under the app version in Settings → About
/// (DL-10). It is the bundled one until an update was installed, or after Storage cleared the
/// downloaded components.
#[tauri::command]
pub fn download_support_version(updates: State<'_, Arc<ComponentUpdates>>) -> String {
    updates.version_in_use()
}

/// The system a report names, as "os arch" (for example "windows x86_64"). It comes from the
/// standard library, never from the user agent the webview would send.
#[tauri::command]
pub fn system_info() -> String {
    format!("{} {}", std::env::consts::OS, std::env::consts::ARCH)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    /// Tauri uses `CARGO_PKG_VERSION` when `tauri.conf.json` names no version; guard against a
    /// `version` added there that would make About disagree with the installed app.
    #[test]
    fn the_tauri_config_names_the_same_version_as_the_command() {
        let config_path = concat!(env!("CARGO_MANIFEST_DIR"), "/tauri.conf.json");
        let config: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(config_path).unwrap()).unwrap();

        let configured = config.get("version").and_then(serde_json::Value::as_str);

        assert!(configured.is_none_or(|version| version == app_version()));
    }

    #[test]
    fn returns_the_version_cargo_builds_the_app_with() {
        assert_eq!(app_version(), env!("CARGO_PKG_VERSION"));
    }
}
