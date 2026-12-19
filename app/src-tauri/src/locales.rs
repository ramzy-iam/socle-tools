use fluent_bundle::{FluentArgs, FluentBundle, FluentResource};
use unic_langid::LanguageIdentifier;

include!(concat!(env!("OUT_DIR"), "/locales.rs"));

const SOURCE_LANGUAGE: &str = "en";

/// The language saved in Settings when the app ships it, else the one matching the system, as the
/// interface picks it.
pub fn user_language(saved: Option<&str>, system_locale: Option<&str>) -> &'static str {
    let shipped = saved.and_then(|code| LANGUAGES.iter().find(|language| **language == code));
    match shipped {
        Some(language) => language,
        None => language_for(system_locale),
    }
}

/// The shipped language matching a system locale such as `fr-FR`, or English.
pub fn language_for(system_locale: Option<&str>) -> &'static str {
    let primary = system_locale
        .and_then(|locale| locale.split(['-', '_']).next())
        .map(str::to_lowercase);
    LANGUAGES
        .iter()
        .find(|code| Some(**code) == primary.as_deref())
        .copied()
        .unwrap_or(SOURCE_LANGUAGE)
}

/// The message in `language`, then in English when that language lacks it, then the key itself.
pub fn text(language: &str, key: &str, args: Option<&FluentArgs>) -> String {
    text_in(LOCALES, language, key, args)
}

fn text_in(
    locales: &[(&str, &str)],
    language: &str,
    key: &str,
    args: Option<&FluentArgs>,
) -> String {
    [language, SOURCE_LANGUAGE]
        .into_iter()
        .find_map(|code| format(locales, code, key, args))
        .unwrap_or_else(|| key.to_owned())
}

fn format(
    locales: &[(&str, &str)],
    language: &str,
    key: &str,
    args: Option<&FluentArgs>,
) -> Option<String> {
    let (_, source) = locales.iter().find(|(code, _)| *code == language)?;
    // A file with a syntax error still gives every message it could read; `check-locales`
    // reports the error itself.
    let resource =
        FluentResource::try_new((*source).to_owned()).unwrap_or_else(|(resource, _)| resource);
    let mut bundle = FluentBundle::new(vec![language.parse::<LanguageIdentifier>().ok()?]);
    // Dialogs show plain text: no direction marks around placeables.
    bundle.set_use_isolating(false);
    bundle.add_resource(resource).ok()?;

    let pattern = bundle.get_message(key)?.value()?;
    let mut errors = Vec::new();
    Some(
        bundle
            .format_pattern(pattern, args, &mut errors)
            .into_owned(),
    )
}

#[cfg(test)]
mod tests {
    use std::io;

    use socle_engine::files::{CLASSIFY_FAILED, FileError, TOO_MANY_PATHS};
    use socle_engine::registry::RegistryError;
    use socle_engine::{job, operation, queue};
    use socle_store::settings::SettingsError;

    use super::*;

    #[test]
    fn system_locale_picks_a_shipped_language_or_english() {
        assert_eq!(language_for(Some("fr-FR")), "fr");
        assert_eq!(language_for(Some("fr_CA")), "fr");
        assert_eq!(language_for(Some("EN-us")), "en");
        assert_eq!(language_for(Some("xx-YY")), "en");
        assert_eq!(language_for(None), "en");
    }

    #[test]
    fn startup_failure_texts_exist_in_every_language() {
        let mut args = FluentArgs::new();
        args.set("details", "cannot open the database");

        for language in LANGUAGES {
            let bundle_has = |key| format(LOCALES, language, key, Some(&args)).is_some();
            assert!(bundle_has("startup-failed-title"), "{language}: title");
            assert!(bundle_has("startup-failed-message"), "{language}: message");
        }
        assert!(
            text("fr", "startup-failed-message", Some(&args)).ends_with("cannot open the database")
        );
    }

    #[test]
    fn missing_message_falls_back_to_english_then_the_key() {
        assert_eq!(text("xx", "app-name", None), "Socle Tools");
        assert_eq!(text("fr", "no-such-key", None), "no-such-key");
    }

    #[test]
    fn key_in_english_and_missing_in_french_shows_the_english_text() {
        let locales = [
            ("en", "nav-home = Home\nnav-queue = Queue\n"),
            ("fr", "nav-queue = File d'attente\n"),
        ];

        assert_eq!(text_in(&locales, "fr", "nav-home", None), "Home");
        assert_eq!(text_in(&locales, "fr", "nav-queue", None), "File d'attente");
    }

    /// Every code Rust sends to the interface. The interface shows `error-<code>` only for codes
    /// in its `ERROR_CODES`, and `check-locales` fails on an `error-` message missing there, so a
    /// message found here is also one the interface shows.
    fn codes_sent_to_the_interface() -> Vec<&'static str> {
        let mut codes = vec![
            FileError::NotAbsolute.code(),
            FileError::NotLocal.code(),
            FileError::NotRegular.code(),
            FileError::Unreadable(io::Error::other("test")).code(),
            RegistryError::Duplicate("pdf_compress").code(),
            SettingsError::LanguageUnknown("xx".to_owned()).code(),
            SettingsError::OutputFolderInvalid.code(),
            SettingsError::NewerVersion(99).code(),
            SettingsError::Read(io::Error::other("test")).code(),
            TOO_MANY_PATHS,
            CLASSIFY_FAILED,
            crate::logs::FOLDER_UNAVAILABLE,
            crate::storage::STORAGE_NOT_REMOVABLE,
            crate::storage::STORAGE_FAILED,
            operation::OPTIONS_INVALID,
            job::CANCELLED,
            queue::UNKNOWN_TOOL,
            queue::FILE_KIND_NOT_ACCEPTED,
            queue::JOB_NO_FILES,
            queue::JOB_UNKNOWN,
            queue::JOB_FAILED,
            queue::OPERATION_PANICKED,
            queue::NOTHING_TO_RETRY,
            socle_engine::video_compress::VIDEO_TOO_LONG_FOR_PRESET,
        ];
        #[cfg(debug_assertions)]
        codes.push(socle_engine::test_wait::TEST_WAIT_FAILED);
        codes
    }

    #[test]
    fn engine_error_code_is_shown_with_its_message_in_every_language() {
        let mut args = FluentArgs::new();
        args.set("name", "report.pdf");

        for language in LANGUAGES {
            for code in codes_sent_to_the_interface() {
                let key = format!("error-{code}");
                assert!(
                    format(LOCALES, language, &key, Some(&args)).is_some(),
                    "{language} has no {key}"
                );
            }
        }
    }

    #[test]
    fn texts_rust_shows_use_the_saved_language_then_the_system_one() {
        assert_eq!(user_language(Some("fr"), Some("en-US")), "fr");
        assert_eq!(user_language(Some("en"), Some("fr-FR")), "en");
        assert_eq!(user_language(None, Some("fr-FR")), "fr");
        assert_eq!(user_language(Some("xx"), Some("fr-FR")), "fr");
        assert_eq!(user_language(None, None), "en");
    }
}
