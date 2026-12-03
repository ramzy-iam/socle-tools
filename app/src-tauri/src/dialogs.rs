use std::path::PathBuf;

use rfd::AsyncFileDialog;
use tauri::Window;

/// Opens the system file picker over the app window; an empty list when the user cancels.
#[tauri::command]
pub async fn pick_files(window: Window) -> Vec<PathBuf> {
    let picked = AsyncFileDialog::new()
        .set_parent(&window)
        .pick_files()
        .await;
    picked
        .unwrap_or_default()
        .iter()
        .map(|file| file.path().to_path_buf())
        .collect()
}

/// Opens the system folder picker over the app window; nothing when the user cancels.
#[tauri::command]
pub async fn pick_folder(window: Window) -> Option<PathBuf> {
    let picked = AsyncFileDialog::new()
        .set_parent(&window)
        .pick_folder()
        .await;
    picked.map(|folder| folder.path().to_path_buf())
}
