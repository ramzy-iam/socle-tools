use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

/// The project's own pages are the only addresses the app opens in the browser: the source code,
/// the download page (UPD-07) and a new problem report (FEED-04).
const PROJECT_PAGES: &str = "https://github.com/ramzy-iam/socle-tools";
pub const PAGE_NOT_OPENED: &str = "page-not-opened";

/// Where a report goes for someone without a GitHub account (FEED-05). Installed versions keep it,
/// so it stays active even if Socle moves to its own domain.
const SUPPORT_EMAIL: &str = "socle@heyramzy.com";

/// Opens one of the project's pages in the default browser. Any other address is refused, so the
/// interface cannot be used to open an arbitrary link or program.
#[tauri::command]
pub fn open_project_page(app: AppHandle, url: String) -> Result<(), String> {
    if !is_project_page(&url) {
        tracing::warn!("an address outside the project's pages was refused");
        return Err(PAGE_NOT_OPENED.to_owned());
    }
    app.opener().open_url(&url, None::<&str>).map_err(|error| {
        tracing::warn!(error = %error, "project page not opened");
        PAGE_NOT_OPENED.to_owned()
    })
}

/// Opens the email app on a new message to the support address, with the subject and body the
/// interface translated. Only this address can be written to; nothing is sent until the user sends it.
#[tauri::command]
pub fn open_email_report(app: AppHandle, subject: String, body: String) -> Result<(), String> {
    app.opener()
        .open_url(email_report_url(&subject, &body), None::<&str>)
        .map_err(|error| {
            tracing::warn!(error = %error, "email report not opened");
            PAGE_NOT_OPENED.to_owned()
        })
}

fn email_report_url(subject: &str, body: &str) -> String {
    format!(
        "mailto:{SUPPORT_EMAIL}?subject={}&body={}",
        percent_encoded(subject),
        percent_encoded(body)
    )
}

/// Every byte but the unreserved characters of RFC 3986 is escaped, so a subject or body can never
/// add a recipient or a header to the message.
fn percent_encoded(text: &str) -> String {
    text.bytes()
        .map(|byte| match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                char::from(byte).to_string()
            }
            _ => format!("%{byte:02X}"),
        })
        .collect()
}

/// The project address itself, or a path or query under it, with no space or control character.
fn is_project_page(url: &str) -> bool {
    let Some(rest) = url.strip_prefix(PROJECT_PAGES) else {
        return false;
    };
    let under = rest.is_empty() || rest.starts_with('/') || rest.starts_with('?');
    under && !url.chars().any(|c| c.is_whitespace() || c.is_control())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn feed_05_the_email_report_goes_to_the_support_address_with_its_text_escaped() {
        let url = email_report_url(
            "Socle Tools 0.1.0",
            "Version: 0.1.0\nError code: job-failed&cc=x",
        );

        assert_eq!(
            url,
            "mailto:socle@heyramzy.com?subject=Socle%20Tools%200.1.0\
             &body=Version%3A%200.1.0%0AError%20code%3A%20job-failed%26cc%3Dx"
        );
    }

    #[test]
    fn only_the_projects_own_pages_are_opened() {
        assert!(is_project_page(PROJECT_PAGES));
        assert!(is_project_page(
            "https://github.com/ramzy-iam/socle-tools/releases/latest"
        ));
        assert!(is_project_page(
            "https://github.com/ramzy-iam/socle-tools/issues/new?template=bug_report.yml"
        ));
        for refused in [
            "https://github.com/ramzy-iam/socle-tools-fake",
            "https://github.com/ramzy-iam/socle-tools.evil.example",
            "https://example.org/ramzy-iam/socle-tools",
            "file:///C:/Windows/System32/calc.exe",
            "https://github.com/ramzy-iam/socle-tools/ x",
        ] {
            assert!(!is_project_page(refused), "{refused}");
        }
    }
}
