use std::path::PathBuf;

use rfd::AsyncFileDialog;
use tauri::{State, Window};

use crate::allowed::AllowedPaths;

// Both commands never fail; Tauri requires an async command that borrows state to return a
// `Result`.

/// Opens the system file picker over the app window; an empty list when the user cancels. The
/// picked files are recorded as given by the user.
#[tauri::command]
pub async fn pick_files(
    window: Window,
    allowed: State<'_, AllowedPaths>,
) -> Result<Vec<PathBuf>, String> {
    let picked = AsyncFileDialog::new()
        .set_parent(&window)
        .pick_files()
        .await;
    let files: Vec<PathBuf> = picked
        .unwrap_or_default()
        .iter()
        .map(|file| file.path().to_path_buf())
        .collect();
    allowed.add_files(files.iter().cloned());
    Ok(files)
}

/// Opens the system folder picker over the app window; nothing when the user cancels. The picked
/// folder is recorded as one the user chose for results.
#[tauri::command]
pub async fn pick_folder(
    window: Window,
    allowed: State<'_, AllowedPaths>,
) -> Result<Option<PathBuf>, String> {
    let picked = AsyncFileDialog::new()
        .set_parent(&window)
        .pick_folder()
        .await;
    let folder = picked.map(|folder| folder.path().to_path_buf());
    if let Some(folder) = &folder {
        allowed.add_folder(folder.clone());
    }
    Ok(folder)
}
