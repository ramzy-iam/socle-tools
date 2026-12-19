use fluent_bundle::FluentArgs;
use rfd::{MessageButtons, MessageDialog, MessageLevel};
use tauri::{App, Manager};

use crate::locales;
use crate::settings::SettingsState;

/// Shows why the app could not start, with the technical details the user can send when
/// reporting it. The text is in the language saved in Settings when they were loaded before the
/// failure, else in the system language.
pub fn report(app: &App, error: &anyhow::Error) {
    let details = format!("{error:#}");
    tracing::error!(error = %details, "start-up failed");

    let saved = app
        .try_state::<SettingsState>()
        .and_then(|state| state.language());
    let system_locale = sys_locale::get_locale();
    let language = locales::user_language(saved.as_deref(), system_locale.as_deref());
    let mut args = FluentArgs::new();
    args.set("details", details);

    MessageDialog::new()
        .set_level(MessageLevel::Error)
        .set_title(locales::text(language, "startup-failed-title", None))
        .set_description(locales::text(
            language,
            "startup-failed-message",
            Some(&args),
        ))
        .set_buttons(MessageButtons::Ok)
        .show();
}
