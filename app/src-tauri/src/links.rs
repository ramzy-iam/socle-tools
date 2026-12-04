use socle_engine::media_download::{self, DownloadInfo};
use tauri::State;

use crate::storage::StoragePaths;

/// What a link shows before it is downloaded. yt-dlp goes online for it, never the app
/// (ARCHITECTURE §12); its thumbnail comes back as a `data:` URL, since the interface loads
/// nothing remote.
#[tauri::command]
pub async fn analyze_link(
    storage: State<'_, StoragePaths>,
    url: String,
) -> Result<DownloadInfo, String> {
    media_download::analyze_link(&url, storage.temporary())
        .await
        .map_err(|error| error.code.to_owned())
}
