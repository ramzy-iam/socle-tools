use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;
use ts_rs::TS;

/// A file with a lower version is migrated when loaded; one with a higher version is never written.
pub const SCHEMA_VERSION: u64 = 1;

const BROKEN_FILE_NAME: &str = "settings.broken.json";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    #[default]
    System,
    Light,
    Dark,
}

/// Every field has a default, so a file from an older version keeps its choices and gains the new fields.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub schema_version: u64,
    /// `None` follows the system language.
    pub language: Option<String>,
    pub theme: Theme,
    /// `None` writes outputs next to the original.
    pub output_folder: Option<PathBuf>,
    pub welcome_seen: bool,
    pub sidebar_collapsed: bool,
    /// The reminder about the platforms' terms, shown once on the first download (DL-01).
    pub download_reminder_seen: bool,
    /// When the component manifest was last fetched, in seconds since the Unix epoch (DL-02).
    /// Not a choice: the interface neither shows nor changes it.
    pub components_checked_at: Option<u64>,
    /// The app update version the person dismissed with Later, so it is not announced again
    /// until a newer one is published (UPD-01).
    pub dismissed_update_version: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            schema_version: SCHEMA_VERSION,
            language: None,
            theme: Theme::default(),
            output_folder: None,
            welcome_seen: false,
            sidebar_collapsed: false,
            download_reminder_seen: false,
            components_checked_at: None,
            dismissed_update_version: None,
        }
    }
}

/// An absent field keeps its value. For `language` and `output_folder`, an explicit `null`
/// resets the choice, hence the double options.
#[derive(Debug, Clone, Default, Deserialize, TS)]
// The double options get an explicit type: ts-rs would describe them as `string | null | null`.
#[ts(optional_fields = nullable)]
pub struct SettingsChanges {
    #[serde(default, deserialize_with = "present")]
    #[ts(optional, type = "string | null")]
    pub language: Option<Option<String>>,
    pub theme: Option<Theme>,
    #[serde(default, deserialize_with = "present")]
    #[ts(optional, type = "string | null")]
    pub output_folder: Option<Option<PathBuf>>,
    pub welcome_seen: Option<bool>,
    pub sidebar_collapsed: Option<bool>,
    pub download_reminder_seen: Option<bool>,
    /// The app update version dismissed with Later, so it is not announced again (UPD-01).
    pub dismissed_update_version: Option<String>,
}

fn present<'de, D, T>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::<T>::deserialize(deserializer).map(Some)
}

#[derive(Debug, thiserror::Error)]
pub enum SettingsError {
    #[error("language {0:?} is not available")]
    LanguageUnknown(String),
    #[error("the output folder is not an existing absolute folder")]
    OutputFolderInvalid,
    #[error("the settings file has schema {0}, newer than this app")]
    NewerVersion(u64),
    #[error("cannot read the settings file")]
    Read(#[source] io::Error),
    #[error("cannot write the settings file")]
    Write(#[source] io::Error),
    #[error("cannot encode the settings")]
    Encode(#[source] serde_json::Error),
}

impl SettingsError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::LanguageUnknown(_) => "settings-language-unknown",
            Self::OutputFolderInvalid => "settings-output-folder-invalid",
            Self::NewerVersion(_) => "settings-newer-version",
            Self::Read(_) | Self::Write(_) | Self::Encode(_) => "settings-save-failed",
        }
    }
}

#[derive(Debug)]
pub struct SettingsFile {
    path: PathBuf,
    settings: Settings,
    newer_version: Option<u64>,
}

impl SettingsFile {
    /// A file that cannot be parsed is kept aside as `settings.broken.json` and the defaults are used.
    pub fn load(path: &Path) -> Result<Self, SettingsError> {
        let text = match fs::read_to_string(path) {
            Ok(text) => text,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                return Self::create(path);
            }
            Err(error) => return Err(SettingsError::Read(error)),
        };

        let Some((version, settings)) = parse(&text) else {
            return Self::reset_broken(path);
        };

        if version > SCHEMA_VERSION {
            return Ok(Self {
                path: path.to_path_buf(),
                settings,
                newer_version: Some(version),
            });
        }

        let mut file = Self {
            path: path.to_path_buf(),
            settings,
            newer_version: None,
        };
        if version < SCHEMA_VERSION {
            file.settings.schema_version = SCHEMA_VERSION;
            write_atomically(path, &file.settings)?;
            tracing::info!(from = version, to = SCHEMA_VERSION, "settings migrated");
        }
        Ok(file)
    }

    pub fn settings(&self) -> &Settings {
        &self.settings
    }

    pub fn update(
        &mut self,
        changes: SettingsChanges,
        languages: &[&str],
    ) -> Result<&Settings, SettingsError> {
        if let Some(version) = self.newer_version {
            return Err(SettingsError::NewerVersion(version));
        }

        let mut next = self.settings.clone();
        if let Some(language) = changes.language {
            next.language = validate_language(language, languages)?;
        }
        if let Some(output_folder) = changes.output_folder {
            next.output_folder = validate_output_folder(output_folder)?;
        }
        if let Some(theme) = changes.theme {
            next.theme = theme;
        }
        if let Some(welcome_seen) = changes.welcome_seen {
            next.welcome_seen = welcome_seen;
        }
        if let Some(sidebar_collapsed) = changes.sidebar_collapsed {
            next.sidebar_collapsed = sidebar_collapsed;
        }
        if let Some(download_reminder_seen) = changes.download_reminder_seen {
            next.download_reminder_seen = download_reminder_seen;
        }
        if let Some(version) = changes.dismissed_update_version {
            next.dismissed_update_version = Some(version);
        }

        write_atomically(&self.path, &next)?;
        self.settings = next;
        Ok(&self.settings)
    }

    /// Saves when the component manifest was fetched, so that it is fetched at most once a day
    /// across restarts.
    pub fn record_components_check(&mut self, at: u64) -> Result<(), SettingsError> {
        if let Some(version) = self.newer_version {
            return Err(SettingsError::NewerVersion(version));
        }
        let mut next = self.settings.clone();
        next.components_checked_at = Some(at);
        write_atomically(&self.path, &next)?;
        self.settings = next;
        Ok(())
    }

    /// Forget when the component manifest was fetched (the components were cleared), so the
    /// watcher fetches it again at its next wake (DL-10).
    pub fn forget_components_check(&mut self) -> Result<(), SettingsError> {
        if let Some(version) = self.newer_version {
            return Err(SettingsError::NewerVersion(version));
        }
        let mut next = self.settings.clone();
        next.components_checked_at = None;
        write_atomically(&self.path, &next)?;
        self.settings = next;
        Ok(())
    }

    fn create(path: &Path) -> Result<Self, SettingsError> {
        let settings = Settings::default();
        write_atomically(path, &settings)?;
        Ok(Self {
            path: path.to_path_buf(),
            settings,
            newer_version: None,
        })
    }

    fn reset_broken(path: &Path) -> Result<Self, SettingsError> {
        let broken = path.with_file_name(BROKEN_FILE_NAME);
        fs::rename(path, &broken).map_err(SettingsError::Write)?;
        tracing::warn!("settings file could not be read; kept aside and defaults used");
        Self::create(path)
    }
}

/// A file without `schema_version` predates versioning and counts as version 0.
fn parse(text: &str) -> Option<(u64, Settings)> {
    let value: Value = serde_json::from_str(text).ok()?;
    let version = match value.get("schema_version") {
        None => 0,
        Some(version) => version.as_u64()?,
    };
    let settings = serde_json::from_value(value).ok()?;
    Some((version, settings))
}

fn validate_language(
    language: Option<String>,
    languages: &[&str],
) -> Result<Option<String>, SettingsError> {
    match language {
        Some(code) if !languages.contains(&code.as_str()) => {
            Err(SettingsError::LanguageUnknown(code))
        }
        other => Ok(other),
    }
}

fn validate_output_folder(folder: Option<PathBuf>) -> Result<Option<PathBuf>, SettingsError> {
    match folder {
        Some(path) if !(path.is_absolute() && path.is_dir()) => {
            Err(SettingsError::OutputFolderInvalid)
        }
        other => Ok(other),
    }
}

/// Written next to the target, then renamed over it, so a crash never leaves a half-written file.
fn write_atomically(path: &Path, settings: &Settings) -> Result<(), SettingsError> {
    let text = serde_json::to_string_pretty(settings).map_err(SettingsError::Encode)?;
    let partial = path.with_extension("json.partial");
    fs::write(&partial, text).map_err(SettingsError::Write)?;
    fs::rename(&partial, path).map_err(SettingsError::Write)
}
