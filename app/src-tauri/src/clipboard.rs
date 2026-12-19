use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt;

const CLIPBOARD_UNREADABLE: &str = "clipboard-unreadable";

/// The text on the clipboard, for the Paste button of Download video. Read here rather than with
/// `navigator.clipboard`, which WebKit on macOS answers with its own "Paste" bubble instead of
/// the text. A clipboard that holds no text, or cannot be read, is `clipboard-unreadable`.
#[tauri::command]
pub fn read_clipboard_text(app: AppHandle) -> Result<String, String> {
    app.clipboard().read_text().map_err(|error| {
        tracing::warn!(error = %error, "clipboard not read");
        CLIPBOARD_UNREADABLE.to_owned()
    })
}
