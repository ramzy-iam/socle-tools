use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use socle_engine::files::is_device;
use tauri::{DragDropEvent, Manager, Window, WindowEvent};

pub const PATH_NOT_ALLOWED: &str = "path-not-allowed";
const PATH_NOT_LOCAL: &str = "path-not-local";

/// The files and folders the user gave the app since it started: dropped on the window or picked
/// with the system dialogs. Rust records them itself, so a path the interface sends is only used
/// when the user gave it (ARCHITECTURE §12).
#[derive(Default)]
pub struct AllowedPaths {
    files: Mutex<HashSet<PathBuf>>,
    folders: Mutex<HashSet<PathBuf>>,
}

impl AllowedPaths {
    pub fn add_files(&self, paths: impl IntoIterator<Item = PathBuf>) {
        lock(&self.files).extend(paths);
    }

    pub fn add_folder(&self, folder: PathBuf) {
        lock(&self.folders).insert(folder);
    }

    pub fn is_file_allowed(&self, path: &Path) -> bool {
        lock(&self.files).contains(path)
    }

    /// Every path must have been given; one that was not refuses the whole list.
    pub fn check_files(&self, paths: &[PathBuf]) -> Result<(), String> {
        if paths.iter().all(|path| self.is_file_allowed(path)) {
            return Ok(());
        }
        tracing::warn!("refused: a file the user did not give");
        Err(PATH_NOT_ALLOWED.to_owned())
    }

    /// A device path is refused even when picked; a network share the user picked is accepted.
    pub fn check_folder(&self, folder: &Path) -> Result<(), String> {
        if is_device(folder) {
            return Err(PATH_NOT_LOCAL.to_owned());
        }
        if lock(&self.folders).contains(folder) {
            return Ok(());
        }
        tracing::warn!("refused: a folder the user did not pick");
        Err(PATH_NOT_ALLOWED.to_owned())
    }
}

/// Nothing panics while holding these locks, so a poisoned lock still holds a consistent set.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Records the files dropped on the window from the native event, before the interface hears of
/// them: its `classify_files` call goes through the same event loop, so it comes after.
pub fn record_drop(window: &Window, event: &WindowEvent) {
    if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
        window
            .state::<AllowedPaths>()
            .add_files(paths.iter().cloned());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dropped_or_picked_files_are_accepted_and_others_refused() {
        let allowed = AllowedPaths::default();
        let given = PathBuf::from("/home/amina/scan.pdf");
        allowed.add_files([given.clone()]);

        assert_eq!(allowed.check_files(std::slice::from_ref(&given)), Ok(()));
        let other = PathBuf::from("/home/amina/.ssh/id_ed25519");
        assert_eq!(
            allowed.check_files(&[given, other]).unwrap_err(),
            "path-not-allowed"
        );
    }

    #[test]
    fn picked_output_folder_is_accepted_and_others_refused() {
        let allowed = AllowedPaths::default();
        let picked = PathBuf::from("/home/amina/Results");
        allowed.add_folder(picked.clone());

        assert_eq!(allowed.check_folder(&picked), Ok(()));
        assert_eq!(
            allowed
                .check_folder(Path::new("/home/amina/Documents"))
                .unwrap_err(),
            "path-not-allowed"
        );
    }

    #[cfg(windows)]
    #[test]
    fn device_folder_is_refused_even_when_picked_and_a_network_share_is_accepted() {
        let allowed = AllowedPaths::default();
        let device = PathBuf::from(r"\\?\GLOBALROOT\Device\HarddiskVolume1");
        let share = PathBuf::from(r"\\server\share\Results");
        allowed.add_folder(device.clone());
        allowed.add_folder(share.clone());

        assert_eq!(allowed.check_folder(&device).unwrap_err(), "path-not-local");
        assert_eq!(allowed.check_folder(&share), Ok(()));
        let shared_file = PathBuf::from(r"\\server\share\scan.pdf");
        allowed.add_files([shared_file.clone()]);
        assert_eq!(allowed.check_files(&[shared_file]), Ok(()));
    }
}
