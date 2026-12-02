use fluent_bundle::FluentArgs;
use rfd::{MessageButtons, MessageDialog, MessageLevel};

use crate::locales;

/// Shows why the app could not start, in the system language, with the technical details the
/// user can send when reporting it. The settings may be what failed, so they are not read here.
pub fn report(error: &anyhow::Error) {
    let details = format!("{error:#}");
    tracing::error!(error = %details, "start-up failed");

    let system_locale = sys_locale::get_locale();
    let language = locales::language_for(system_locale.as_deref());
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
