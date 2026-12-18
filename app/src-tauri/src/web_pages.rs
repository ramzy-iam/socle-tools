use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

/// The project's own pages are the only addresses the app opens in the browser: the source code,
/// the download page (UPD-07) and a new problem report (FEED-04).
const PROJECT_PAGES: &str = "https://github.com/ramzy-iam/socle-tools";
pub const PAGE_NOT_OPENED: &str = "page-not-opened";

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
