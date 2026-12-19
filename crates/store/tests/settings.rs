// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::{Value, json};
use socle_store::settings::{SCHEMA_VERSION, SettingsChanges, SettingsError, SettingsFile, Theme};

const LANGUAGES: &[&str] = &["en", "fr"];

fn settings_path(folder: &Path) -> PathBuf {
    folder.join("settings.json")
}

fn read_json(path: &Path) -> Value {
    serde_json::from_str(&fs::read_to_string(path).unwrap()).unwrap()
}

fn changes(value: Value) -> SettingsChanges {
    serde_json::from_value(value).unwrap()
}

#[test]
fn first_launch_creates_settings_with_defaults_and_schema_version() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());

    let file = SettingsFile::load(&path).unwrap();

    let settings = file.settings();
    assert_eq!(settings.schema_version, SCHEMA_VERSION);
    assert_eq!(settings.language, None);
    assert_eq!(settings.theme, Theme::System);
    assert_eq!(settings.output_folder, None);
    assert!(!settings.welcome_seen);
    assert!(!settings.sidebar_collapsed);
    assert_eq!(read_json(&path)["schema_version"], json!(SCHEMA_VERSION));
}

#[test]
fn older_settings_file_is_migrated_without_losing_choices() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());
    // A file from before versioning: no schema version and only some of today's fields.
    fs::write(
        &path,
        r#"{ "language": "fr", "theme": "dark", "welcome_seen": true }"#,
    )
    .unwrap();

    let file = SettingsFile::load(&path).unwrap();

    let settings = file.settings();
    assert_eq!(settings.language.as_deref(), Some("fr"));
    assert_eq!(settings.theme, Theme::Dark);
    assert!(settings.welcome_seen);
    assert!(!settings.sidebar_collapsed);
    assert_eq!(settings.schema_version, SCHEMA_VERSION);
    let saved = read_json(&path);
    assert_eq!(saved["schema_version"], json!(SCHEMA_VERSION));
    assert_eq!(saved["language"], json!("fr"));
}

#[test]
fn changes_are_saved_and_read_back() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());
    let output = tempfile::tempdir().unwrap();
    let mut file = SettingsFile::load(&path).unwrap();

    file.update(
        changes(json!({
            "language": "fr",
            "theme": "light",
            "output_folder": output.path(),
            "sidebar_collapsed": true,
        })),
        LANGUAGES,
    )
    .unwrap();

    let reloaded = SettingsFile::load(&path).unwrap();
    let settings = reloaded.settings();
    assert_eq!(settings.language.as_deref(), Some("fr"));
    assert_eq!(settings.theme, Theme::Light);
    assert_eq!(settings.output_folder.as_deref(), Some(output.path()));
    assert!(settings.sidebar_collapsed);
    assert!(!settings.welcome_seen);
}

#[test]
fn welcome_seen_after_get_started_survives_a_restart_and_later_changes() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());
    let mut file = SettingsFile::load(&path).unwrap();
    assert!(!file.settings().welcome_seen);

    file.update(changes(json!({ "welcome_seen": true })), LANGUAGES)
        .unwrap();
    file.update(changes(json!({ "theme": "dark" })), LANGUAGES)
        .unwrap();

    let restarted = SettingsFile::load(&path).unwrap();
    assert!(restarted.settings().welcome_seen);
    assert_eq!(read_json(&path)["welcome_seen"], json!(true));
}

#[test]
fn dl_01_the_download_reminder_is_remembered_once_shown() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());
    let mut file = SettingsFile::load(&path).unwrap();
    assert!(!file.settings().download_reminder_seen);

    file.update(
        changes(json!({ "download_reminder_seen": true })),
        LANGUAGES,
    )
    .unwrap();

    let restarted = SettingsFile::load(&path).unwrap();
    assert!(restarted.settings().download_reminder_seen);
}

#[test]
fn dl_02_the_last_component_check_survives_a_restart() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());
    let mut file = SettingsFile::load(&path).unwrap();
    assert_eq!(file.settings().components_checked_at, None);

    file.record_components_check(1_800_000_000).unwrap();

    let restarted = SettingsFile::load(&path).unwrap();
    assert_eq!(
        restarted.settings().components_checked_at,
        Some(1_800_000_000)
    );
}

#[test]
fn dl_10_forgetting_the_components_check_clears_the_saved_time() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());
    let mut file = SettingsFile::load(&path).unwrap();
    file.record_components_check(1_800_000_000).unwrap();

    file.forget_components_check().unwrap();

    assert_eq!(file.settings().components_checked_at, None);
    let restarted = SettingsFile::load(&path).unwrap();
    assert_eq!(restarted.settings().components_checked_at, None);
}

#[test]
fn null_resets_a_choice_and_an_absent_field_keeps_it() {
    let folder = tempfile::tempdir().unwrap();
    let mut file = SettingsFile::load(&settings_path(folder.path())).unwrap();
    file.update(
        changes(json!({ "language": "fr", "theme": "dark" })),
        LANGUAGES,
    )
    .unwrap();

    let settings = file
        .update(changes(json!({ "language": null })), LANGUAGES)
        .unwrap();

    assert_eq!(settings.language, None);
    assert_eq!(settings.theme, Theme::Dark);
}

#[test]
fn unknown_language_is_refused_and_nothing_is_written() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());
    let mut file = SettingsFile::load(&path).unwrap();
    let before = fs::read_to_string(&path).unwrap();

    let error = file
        .update(
            changes(json!({ "language": "xx", "theme": "dark" })),
            LANGUAGES,
        )
        .unwrap_err();

    assert_eq!(error.code(), "settings-language-unknown");
    assert_eq!(fs::read_to_string(&path).unwrap(), before);
    assert_eq!(file.settings().theme, Theme::System);
}

#[test]
fn output_folder_that_is_not_an_existing_absolute_folder_is_refused() {
    let folder = tempfile::tempdir().unwrap();
    let mut file = SettingsFile::load(&settings_path(folder.path())).unwrap();
    let a_file = folder.path().join("not-a-folder.txt");
    fs::write(&a_file, "x").unwrap();

    for refused in [
        json!("relative/folder"),
        json!(folder.path().join("missing")),
        json!(a_file),
    ] {
        let error = file
            .update(changes(json!({ "output_folder": refused })), LANGUAGES)
            .unwrap_err();
        assert!(matches!(error, SettingsError::OutputFolderInvalid));
        assert_eq!(error.code(), "settings-output-folder-invalid");
    }
}

#[test]
fn settings_file_from_a_newer_version_is_read_but_never_overwritten() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());
    let newer = r#"{ "schema_version": 99, "theme": "dark", "added_later": true }"#;
    fs::write(&path, newer).unwrap();

    let mut file = SettingsFile::load(&path).unwrap();
    assert_eq!(file.settings().theme, Theme::Dark);

    let error = file
        .update(changes(json!({ "theme": "light" })), LANGUAGES)
        .unwrap_err();

    assert_eq!(error.code(), "settings-newer-version");
    assert_eq!(fs::read_to_string(&path).unwrap(), newer);
}

#[test]
fn unreadable_settings_file_is_kept_aside_and_defaults_are_used() {
    let folder = tempfile::tempdir().unwrap();
    let path = settings_path(folder.path());
    fs::write(&path, "{ not json").unwrap();

    let file = SettingsFile::load(&path).unwrap();

    assert_eq!(file.settings().theme, Theme::System);
    assert_eq!(
        fs::read_to_string(folder.path().join("settings.broken.json")).unwrap(),
        "{ not json"
    );
    assert_eq!(read_json(&path)["schema_version"], json!(SCHEMA_VERSION));
}

#[test]
fn saving_leaves_no_partial_file() {
    let folder = tempfile::tempdir().unwrap();
    let mut file = SettingsFile::load(&settings_path(folder.path())).unwrap();

    file.update(changes(json!({ "welcome_seen": true })), LANGUAGES)
        .unwrap();

    let names: Vec<_> = fs::read_dir(folder.path())
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(names, ["settings.json"]);
}
