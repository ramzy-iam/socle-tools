use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use anyhow::Context;
use serde::{Deserialize, Serialize};
use socle_engine::media_download;
use socle_sidecar::Tool;
use socle_store::settings::SettingsFile;
use socle_store::{cache, database};
use tauri::{App, Manager, State};
use ts_rs::TS;

use crate::components::ComponentUpdates;
use crate::settings::{self, SettingsState};

/// Clearing a category that can never be removed (the app itself).
pub const STORAGE_NOT_REMOVABLE: &str = "storage-not-removable";
/// A measuring or clearing step could not run; sent when the thread panicked or a folder could
/// not be emptied.
pub const STORAGE_FAILED: &str = "storage-failed";
/// Entries of the working folder older than this are deleted at start-up.
const UNFINISHED_KEEP: Duration = Duration::from_secs(7 * 24 * 60 * 60);

/// The categories the Storage screen shows, in its order. Their ids are the interface's
/// `StorageCategoryId`; they never change once released.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum StorageCategoryId {
    Components,
    Temporary,
    Logs,
    JobHistory,
    AssistantActivity,
    Essential,
}

/// One category and the space it uses. `bytes` is `u64` to match the interface's `number`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct StorageCategory {
    pub id: StorageCategoryId,
    #[ts(type = "number")]
    pub bytes: u64,
    pub removable: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct StorageUsage {
    pub categories: Vec<StorageCategory>,
}

/// The paths each category measures or clears. Kept in managed state so the commands touch only
/// the folders `start` resolved (ARCHITECTURE §11), never a path the interface sends.
#[derive(Debug, Clone)]
pub struct StoragePaths {
    components: PathBuf,
    temporary: PathBuf,
    logs: PathBuf,
    /// Unfinished downloads, the app's own pieces for a download that is running or to resume.
    working: PathBuf,
    /// The running executable; its bundled programs sit next to it.
    executable: PathBuf,
    settings: PathBuf,
    database: PathBuf,
}

impl StoragePaths {
    /// The app's temporary files folder, emptied at each start and from Settings.
    pub fn temporary(&self) -> &Path {
        &self.temporary
    }

    /// The downloaded components (`components/<name>/<version>/`), in the data folder.
    pub fn components(&self) -> &Path {
        &self.components
    }
}

pub fn start(app: &App) -> anyhow::Result<()> {
    let paths = app.path();
    let config = paths.app_config_dir().context("no config folder")?;
    let data = paths.app_data_dir().context("no data folder")?;
    let logs = paths.app_log_dir().context("no logs folder")?;
    // On Windows the cache folder is the app's local data folder, shared with the webview's
    // data and the logs: only this sub-folder is ever emptied.
    let cache_folder = paths
        .app_cache_dir()
        .context("no cache folder")?
        .join("temporary");
    tracing::debug!(folder = ?cache_folder, "temporary files folder");
    fs::create_dir_all(&config).context("cannot create the config folder")?;
    fs::create_dir_all(&data).context("cannot create the data folder")?;

    let settings =
        SettingsFile::load(&config.join("settings.json")).context("cannot load settings")?;
    settings::apply_theme(app.handle(), settings.settings().theme);
    // Managed before anything else can fail, so a start-up failure dialog can use the saved
    // language.
    app.manage(SettingsState::new(settings));
    let database =
        database::open(&data.join("socle-tools.db")).context("cannot open the database")?;

    // Left-over temporary files only take space: a failure here must not stop the app.
    if let Err(error) = cache::clean(&cache_folder) {
        tracing::warn!(error = %error, "cache folder not fully cleaned");
    }

    // Unfinished downloads live in their own folder so the person never sees the pieces; pieces
    // older than 7 days are deleted, since resuming them is no longer worth the space.
    let working_folder = data.join("unfinished-downloads");
    fs::create_dir_all(&working_folder).context("cannot create the unfinished downloads folder")?;
    if let Err(error) = clean_old_downloads(&working_folder, UNFINISHED_KEEP) {
        tracing::warn!(error = %error, "unfinished downloads not fully cleaned");
    }
    media_download::set_working_folder(working_folder.clone());

    let executable = std::env::current_exe().context("cannot find the running executable")?;
    app.manage(StoragePaths {
        components: data.join("components"),
        temporary: cache_folder,
        logs,
        working: working_folder,
        executable,
        settings: config.join("settings.json"),
        database: data.join("socle-tools.db"),
    });

    app.manage(Mutex::new(database));
    Ok(())
}

/// The space used by each category, measured now.
fn measure(paths: &StoragePaths) -> StorageUsage {
    StorageUsage {
        categories: vec![
            category(
                StorageCategoryId::Components,
                folder_size(&paths.components),
            ),
            category(
                StorageCategoryId::Temporary,
                folder_size(&paths.temporary) + folder_size(&paths.working),
            ),
            category(StorageCategoryId::Logs, folder_size(&paths.logs)),
            // The job-history and assistant-activity tables arrive with JOB-07 and MCP-05;
            // nothing is stored on disk yet, so they are empty.
            category(StorageCategoryId::JobHistory, 0),
            category(StorageCategoryId::AssistantActivity, 0),
            category(StorageCategoryId::Essential, essential_size(paths)),
        ],
    }
}

fn category(id: StorageCategoryId, bytes: u64) -> StorageCategory {
    StorageCategory {
        id,
        bytes,
        removable: !matches!(id, StorageCategoryId::Essential),
    }
}

/// The app itself: the running executable and the programs bundled next to it, plus the settings
/// file and the database. Only these files are measured, never the whole folder of the
/// executable, which on Linux is a shared one such as `/usr/bin`.
fn essential_size(paths: &StoragePaths) -> u64 {
    let bundled: u64 = match paths.executable.parent() {
        Some(folder) => Tool::ALL
            .iter()
            .map(|tool| {
                file_size(&folder.join(format!(
                    "{}{}",
                    tool.binary(),
                    std::env::consts::EXE_SUFFIX
                )))
            })
            .sum(),
        None => 0,
    };
    file_size(&paths.executable) + bundled + file_size(&paths.settings) + file_size(&paths.database)
}

/// The size of a folder's contents in bytes, without following links. A file that disappears
/// while measuring is skipped; an absent folder counts as zero.
fn folder_size(folder: &Path) -> u64 {
    let Ok(entries) = fs::read_dir(folder) else {
        return 0;
    };
    let mut total = 0;
    for entry in entries {
        let Ok(entry) = entry else { continue };
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        // `DirEntry::file_type` does not follow links: a link is counted as neither file nor
        // folder, so measuring never leaves the folder.
        if file_type.is_dir() {
            total += folder_size(&entry.path());
        } else if file_type.is_file() {
            total += entry.metadata().map(|metadata| metadata.len()).unwrap_or(0);
        }
    }
    total
}

/// The size of one file in bytes; a missing file counts as zero.
fn file_size(file: &Path) -> u64 {
    fs::metadata(file)
        .map(|metadata| metadata.len())
        .unwrap_or(0)
}

/// Empties a folder without following links, keeping the folder itself.
fn clear_folder(folder: &Path) -> io::Result<()> {
    cache::clean(folder)
}

/// Removes the entries of the working folder older than `older_than`: pieces a download wrote
/// more than 7 days ago are not worth resuming. Nothing is running at start-up, so every old
/// entry can go.
fn clean_old_downloads(folder: &Path, older_than: Duration) -> io::Result<()> {
    let now = SystemTime::now();
    for entry in fs::read_dir(folder)? {
        let entry = entry?;
        let modified = entry.metadata()?.modified()?;
        if now
            .duration_since(modified)
            .is_ok_and(|age| age >= older_than)
        {
            cache::remove_entry(&entry)?;
        }
    }
    Ok(())
}

/// Empties the working folder except the pieces of the downloads whose stems are in `running`:
/// a piece is a name that starts with `<stem>.`. The engine gives the stems in use now, so a
/// running download is never cleared out from under it.
fn clear_working_folder(folder: &Path, running: &[String]) -> io::Result<()> {
    fs::create_dir_all(folder)?;
    for entry in fs::read_dir(folder)? {
        let entry = entry?;
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if running.iter().any(|stem| {
            name.strip_prefix(stem.as_str())
                .is_some_and(|rest| rest.starts_with('.'))
        }) {
            continue;
        }
        cache::remove_entry(&entry)?;
    }
    Ok(())
}

/// Removes the old log files and keeps the newest, which the logger holds open: its daily name
/// (`socle-tools.<date>.log`) follows the logger's clock, so it is found by its last write.
fn clear_logs(folder: &Path) -> io::Result<()> {
    let mut entries = Vec::new();
    for entry in fs::read_dir(folder)? {
        let entry = entry?;
        let modified = entry.metadata()?.modified()?;
        entries.push((modified, entry));
    }
    entries.sort_by_key(|(modified, _)| *modified);
    entries.pop();
    for (_, entry) in entries {
        cache::remove_entry(&entry)?;
    }
    Ok(())
}

/// Clears one category and maps any failure to the code the interface reads. `forget_components`
/// runs after the downloaded components are gone, so the download part goes back to the bundled
/// version and is fetched again at the watcher's next wake (DL-10).
fn clear_category(
    paths: &StoragePaths,
    forget_components: &dyn Fn(),
    category: StorageCategoryId,
) -> Result<(), String> {
    let cleared = match category {
        StorageCategoryId::Components => {
            clear_folder(&paths.components).map(|()| forget_components())
        }
        StorageCategoryId::Temporary => clear_folder(&paths.temporary)
            .and_then(|()| clear_working_folder(&paths.working, &media_download::claimed_stems())),
        StorageCategoryId::Logs => clear_logs(&paths.logs),
        // The job-history and assistant-activity tables arrive with JOB-07 and MCP-05; there is
        // nothing to clear yet.
        StorageCategoryId::JobHistory | StorageCategoryId::AssistantActivity => return Ok(()),
        StorageCategoryId::Essential => {
            tracing::warn!("essential storage cannot be cleared");
            return Err(STORAGE_NOT_REMOVABLE.to_owned());
        }
    };
    cleared.map_err(|error| {
        tracing::warn!(category = ?category, error = %error, "storage category not cleared");
        STORAGE_FAILED.to_owned()
    })
}

/// Every category "Free up space" clears, in the order the screen shows them.
const REMOVABLE: [StorageCategoryId; 5] = [
    StorageCategoryId::Components,
    StorageCategoryId::Temporary,
    StorageCategoryId::Logs,
    StorageCategoryId::JobHistory,
    StorageCategoryId::AssistantActivity,
];

/// Clears every removable category; the first failure stops and is reported.
fn clear_all(paths: &StoragePaths, forget_components: &dyn Fn()) -> Result<(), String> {
    for category in REMOVABLE {
        clear_category(paths, forget_components, category)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn get_storage_usage(state: State<'_, StoragePaths>) -> Result<StorageUsage, String> {
    let paths = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || measure(&paths))
        .await
        .map_err(|error| {
            tracing::error!(error = %error, "storage not measured");
            STORAGE_FAILED.to_owned()
        })
}

#[tauri::command]
pub async fn clear_storage(
    state: State<'_, StoragePaths>,
    updates: State<'_, Arc<ComponentUpdates>>,
    category: StorageCategoryId,
) -> Result<StorageUsage, String> {
    let paths = state.inner().clone();
    let updates = Arc::clone(&updates);
    tauri::async_runtime::spawn_blocking(move || {
        clear_category(&paths, &|| updates.forget(), category)?;
        Ok(measure(&paths))
    })
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "storage not cleared");
        STORAGE_FAILED.to_owned()
    })?
}

#[tauri::command]
pub async fn free_up_space(
    state: State<'_, StoragePaths>,
    updates: State<'_, Arc<ComponentUpdates>>,
) -> Result<StorageUsage, String> {
    let paths = state.inner().clone();
    let updates = Arc::clone(&updates);
    tauri::async_runtime::spawn_blocking(move || {
        clear_all(&paths, &|| updates.forget())?;
        Ok(measure(&paths))
    })
    .await
    .map_err(|error| {
        tracing::error!(error = %error, "storage not cleared");
        STORAGE_FAILED.to_owned()
    })?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_paths(root: &Path) -> StoragePaths {
        StoragePaths {
            components: root.join("components"),
            temporary: root.join("temporary"),
            logs: root.join("logs"),
            working: root.join("working"),
            executable: root.join("app").join("socle-tools"),
            settings: root.join("settings.json"),
            database: root.join("socle-tools.db"),
        }
    }

    fn write_file(path: &Path, bytes: usize) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).unwrap();
        }
        fs::write(path, vec![b'x'; bytes]).unwrap();
    }

    /// A log written an hour ago, so the one written next is the newest whatever the clock's
    /// resolution.
    fn write_old_log(path: &Path, bytes: usize) {
        write_file(path, bytes);
        let an_hour_ago = std::time::SystemTime::now() - std::time::Duration::from_secs(3600);
        fs::File::options()
            .write(true)
            .open(path)
            .unwrap()
            .set_modified(an_hour_ago)
            .unwrap();
    }

    fn bundled(paths: &StoragePaths, tool: Tool) -> PathBuf {
        let name = format!("{}{}", tool.binary(), std::env::consts::EXE_SUFFIX);
        paths.executable.parent().unwrap().join(name)
    }

    fn bytes(usage: &StorageUsage, id: StorageCategoryId) -> u64 {
        usage
            .categories
            .iter()
            .find(|category| category.id == id)
            .unwrap()
            .bytes
    }

    #[test]
    fn storage_lists_every_category_with_its_size_and_the_essential_part_as_not_removable() {
        let folder = tempfile::tempdir().unwrap();
        let paths = test_paths(folder.path());
        write_file(&paths.components.join("comp.bin"), 3);
        write_file(&paths.temporary.join("temp.bin"), 5);
        write_file(&paths.working.join("unfinished.part"), 9);
        write_file(&paths.logs.join("old.log"), 7);
        write_file(&paths.logs.join("socle-tools.today.log"), 11);
        write_file(&paths.executable, 13);
        write_file(&bundled(&paths, Tool::Ffmpeg), 23);
        // Another program in the same folder, as in `/usr/bin`, is not the app's.
        write_file(&paths.executable.with_file_name("other-program"), 1000);
        write_file(&paths.settings, 17);
        write_file(&paths.database, 19);

        let usage = measure(&paths);

        let ids: Vec<StorageCategoryId> = usage.categories.iter().map(|c| c.id).collect();
        assert_eq!(
            ids,
            [
                StorageCategoryId::Components,
                StorageCategoryId::Temporary,
                StorageCategoryId::Logs,
                StorageCategoryId::JobHistory,
                StorageCategoryId::AssistantActivity,
                StorageCategoryId::Essential,
            ]
        );
        assert_eq!(bytes(&usage, StorageCategoryId::Components), 3);
        // Temporary counts the cache folder and the unfinished downloads folder together.
        assert_eq!(bytes(&usage, StorageCategoryId::Temporary), 14);
        assert_eq!(bytes(&usage, StorageCategoryId::Logs), 18);
        assert_eq!(bytes(&usage, StorageCategoryId::JobHistory), 0);
        assert_eq!(bytes(&usage, StorageCategoryId::AssistantActivity), 0);
        assert_eq!(bytes(&usage, StorageCategoryId::Essential), 72);
        for category in &usage.categories {
            let removable = category.id != StorageCategoryId::Essential;
            assert_eq!(category.removable, removable, "{:?}", category.id);
        }
    }

    #[test]
    fn clearing_a_category_deletes_only_that_category_and_updates_its_size() {
        let folder = tempfile::tempdir().unwrap();
        let paths = test_paths(folder.path());
        write_file(&paths.components.join("comp.bin"), 3);
        write_file(&paths.temporary.join("temp.bin"), 5);
        write_file(&paths.working.join("unfinished.part"), 7);
        write_file(&paths.logs.join("old.log"), 7);
        write_file(&paths.logs.join("socle-tools.today.log"), 11);

        clear_category(&paths, &|| {}, StorageCategoryId::Temporary).unwrap();

        assert!(!paths.temporary.join("temp.bin").exists());
        assert!(!paths.working.join("unfinished.part").exists());
        assert!(paths.components.join("comp.bin").exists());
        assert!(paths.logs.join("old.log").exists());

        let usage = measure(&paths);
        assert_eq!(bytes(&usage, StorageCategoryId::Temporary), 0);
        assert_eq!(bytes(&usage, StorageCategoryId::Components), 3);

        assert_eq!(
            clear_category(&paths, &|| {}, StorageCategoryId::Essential).unwrap_err(),
            STORAGE_NOT_REMOVABLE
        );
    }

    #[test]
    fn clearing_components_forgets_the_download_part_check() {
        let folder = tempfile::tempdir().unwrap();
        let paths = test_paths(folder.path());
        write_file(&paths.components.join("comp.bin"), 3);
        let forgotten = std::cell::Cell::new(false);

        clear_category(
            &paths,
            &|| forgotten.set(true),
            StorageCategoryId::Components,
        )
        .unwrap();

        assert!(!paths.components.join("comp.bin").exists());
        assert!(forgotten.get());
    }

    #[test]
    fn free_up_space_clears_every_removable_category_and_reports_the_space_recovered() {
        let folder = tempfile::tempdir().unwrap();
        let paths = test_paths(folder.path());
        write_file(&paths.components.join("comp.bin"), 3);
        write_file(&paths.temporary.join("temp.bin"), 5);
        write_old_log(&paths.logs.join("socle-tools.yesterday.log"), 7);
        let today = paths.logs.join("socle-tools.today.log");
        write_file(&today, 11);
        write_file(&paths.executable, 13);
        write_file(&paths.settings, 17);
        write_file(&paths.database, 19);

        let before = measure(&paths);
        let reclaimable: u64 = before
            .categories
            .iter()
            .filter(|category| category.removable)
            .map(|category| category.bytes)
            .sum();
        assert_eq!(reclaimable, 26);

        clear_all(&paths, &|| {}).unwrap();

        assert!(!paths.components.join("comp.bin").exists());
        assert!(!paths.temporary.join("temp.bin").exists());
        assert!(!paths.logs.join("socle-tools.yesterday.log").exists());
        // The logger holds today's file open: it is kept.
        assert!(today.exists());
        assert!(paths.executable.exists());
        assert!(paths.settings.exists());
        assert!(paths.database.exists());

        let after = measure(&paths);
        let remaining: u64 = after
            .categories
            .iter()
            .filter(|category| category.removable)
            .map(|category| category.bytes)
            .sum();
        assert_eq!(remaining, 11);
        assert_eq!(bytes(&after, StorageCategoryId::Essential), 49);
    }

    #[test]
    fn clearing_never_follows_a_link_to_a_file_outside_the_app_folders() {
        let folder = tempfile::tempdir().unwrap();
        let paths = test_paths(folder.path());
        let outside = tempfile::tempdir().unwrap();
        let target = outside.path().join("keep.txt");
        fs::write(&target, "keep me").unwrap();

        let link = paths.temporary.join("link.txt");
        if !link_file(&target, &link) {
            // Creating a link needs a privilege on Windows that a normal account may not have.
            return;
        }

        clear_folder(&paths.temporary).unwrap();

        assert_eq!(fs::read_to_string(&target).unwrap(), "keep me");
        assert!(!link.exists());
    }

    #[test]
    fn clearing_temporary_keeps_the_pieces_of_a_running_download() {
        let folder = tempfile::tempdir().unwrap();
        let paths = test_paths(folder.path());
        write_file(&paths.working.join(".socle-download-abc.f123.mp4"), 5);
        write_file(&paths.working.join(".socle-download-xyz.part"), 7);

        clear_working_folder(&paths.working, &[".socle-download-abc".to_owned()]).unwrap();

        assert!(paths.working.join(".socle-download-abc.f123.mp4").exists());
        assert!(!paths.working.join(".socle-download-xyz.part").exists());
    }

    #[test]
    fn old_unfinished_pieces_are_deleted_at_startup() {
        let folder = tempfile::tempdir().unwrap();
        let paths = test_paths(folder.path());
        let old = paths.working.join(".socle-download-old.part");
        write_file(&old, 7);

        // A zero age limit deletes everything, as if every piece were older than 7 days.
        clean_old_downloads(&paths.working, Duration::ZERO).unwrap();
        assert!(!old.exists());

        // A fresh piece stays under the real 7-day limit.
        let fresh = paths.working.join(".socle-download-fresh.part");
        write_file(&fresh, 7);
        clean_old_downloads(&paths.working, UNFINISHED_KEEP).unwrap();
        assert!(fresh.exists());
    }

    #[cfg(windows)]
    fn link_file(target: &Path, link: &Path) -> bool {
        std::os::windows::fs::symlink_file(target, link).is_ok()
    }

    #[cfg(unix)]
    fn link_file(target: &Path, link: &Path) -> bool {
        std::os::unix::fs::symlink(target, link).is_ok()
    }
}
