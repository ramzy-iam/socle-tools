use fluent_bundle::{FluentArgs, FluentBundle, FluentResource};
use unic_langid::LanguageIdentifier;

include!(concat!(env!("OUT_DIR"), "/locales.rs"));

const SOURCE_LANGUAGE: &str = "en";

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
    [language, SOURCE_LANGUAGE]
        .into_iter()
        .find_map(|code| format(code, key, args))
        .unwrap_or_else(|| key.to_owned())
}

fn format(language: &str, key: &str, args: Option<&FluentArgs>) -> Option<String> {
    let (_, source) = LOCALES.iter().find(|(code, _)| *code == language)?;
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
            let bundle_has = |key| format(language, key, Some(&args)).is_some();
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
}
