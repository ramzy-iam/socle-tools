// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

use std::fs;
use std::io;
use std::path::Path;
use std::sync::{Arc, Mutex};

use rusqlite::Connection;
use socle_store::database;
use socle_store::settings::SettingsFile;
use tracing_subscriber::filter::LevelFilter;

struct CapturedWriter(Arc<Mutex<Vec<u8>>>);

impl io::Write for CapturedWriter {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

fn logs_at_info_level(run: impl FnOnce()) -> String {
    let captured = Arc::new(Mutex::new(Vec::new()));
    let writer = Arc::clone(&captured);
    let subscriber = tracing_subscriber::fmt()
        .with_max_level(LevelFilter::INFO)
        .with_ansi(false)
        .with_writer(move || CapturedWriter(Arc::clone(&writer)))
        .finish();
    tracing::subscriber::with_default(subscriber, run);
    String::from_utf8(captured.lock().unwrap().clone()).unwrap()
}

fn write_newer_database(path: &Path) {
    let connection = Connection::open(path).unwrap();
    connection.pragma_update(None, "user_version", 99).unwrap();
}

#[test]
fn logs_at_info_level_contain_no_paths() {
    let folder = tempfile::tempdir().unwrap();
    let unreadable = folder.path().join("unreadable");
    let older = folder.path().join("older");
    fs::create_dir(&unreadable).unwrap();
    fs::create_dir(&older).unwrap();
    fs::write(unreadable.join("settings.json"), "{ not json").unwrap();
    fs::write(older.join("settings.json"), r#"{ "theme": "dark" }"#).unwrap();
    let database_path = folder.path().join("socle-tools.db");
    write_newer_database(&database_path);

    let logs = logs_at_info_level(|| {
        SettingsFile::load(&unreadable.join("settings.json")).unwrap();
        SettingsFile::load(&older.join("settings.json")).unwrap();
        database::open(&database_path).unwrap();
    });

    assert!(logs.contains("settings file could not be read"));
    assert!(logs.contains("settings migrated"));
    assert!(logs.contains("newer database kept aside"));
    let folder_name = folder.path().file_name().unwrap().to_string_lossy();
    for path_part in [
        folder_name.as_ref(),
        "unreadable",
        "older",
        "settings.json",
        "settings.broken.json",
        "socle-tools.db",
        "socle-tools.newer.db",
    ] {
        assert!(!logs.contains(path_part), "{path_part:?} found in: {logs}");
    }
}
