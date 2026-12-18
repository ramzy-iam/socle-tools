use std::collections::BTreeSet;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use socle_sidecar::{Invocation, Step, Tool, YT_DLP_TOTAL_PREFIX};
use tokio_util::sync::CancellationToken;
use ts_rs::TS;

use crate::files::FileKind;
use crate::job::{CANCELLED, JobContext, Progress};
use crate::lock;
use crate::operation::{
    Item, OPTIONS_INVALID, OpError, Operation, Resource, RunFuture, parse_options,
};
use crate::output::PARTIAL_PREFIX;
use crate::queue::JOB_FAILED;
use crate::sidecar;

const ID: &str = "media_download";

/// A link no site yt-dlp knows, an address that is not a web page, or a page with no video.
pub const LINK_UNSUPPORTED: &str = "link-unsupported";
/// A video that is private, needs an account, was removed or is blocked where the person is.
pub const LINK_PRIVATE: &str = "link-private";
/// No connection, or the connection broke.
pub const NETWORK_ERROR: &str = "network-error";
/// yt-dlp failed for a reason it did not name.
pub const DOWNLOAD_FAILED: &str = "download-failed";
/// The site needs the JavaScript runtime to read the video, and none is installed.
pub const JS_RUNTIME_NEEDED: &str = "js-runtime-needed";
/// The site refused to send the video for now (HTTP 403).
pub const DOWNLOAD_REFUSED: &str = "download-refused";

/// Longer than any web address a site gives for one video.
const MAX_LINK_LENGTH: usize = 4096;
/// yt-dlp gives up on a silent connection after 20 seconds and retries; an analysis that takes
/// this long has no connection worth waiting for.
const ANALYSIS_TIMEOUT: Duration = Duration::from_secs(120);
/// Thumbnails are a few hundred kilobytes; a larger file is not shown rather than sent whole to
/// the interface.
const MAX_THUMBNAIL_BYTES: u64 = 2 * 1024 * 1024;
const THUMBNAIL_NAME: &str = "thumbnail";
/// Printed by yt-dlp once the file is complete, to name the output after the video.
const TITLE_PREFIX: &str = "socle-title ";
/// File names this long stay well inside every system's limits, with the folder and a number.
const MAX_NAME_CHARS: usize = 80;
/// The name of a video without a usable title.
const UNTITLED: &str = "video";

/// MP4 in the best quality up to 1080p: separate picture and sound in MP4 and M4A first, which
/// are merged without re-encoding, then a single MP4 file, then any format, made MP4 afterwards.
/// A height the site does not give counts as fitting (`<=?`). A video offered only above 1080p
/// gets its lowest quality, as the screen recommends.
const BEST_UP_TO_1080: &str = "bv*[height<=?1080][ext=mp4]+ba[ext=m4a]/b[height<=?1080][ext=mp4]/bv*[height<=?1080]+ba/b[height<=?1080]/wv*+ba/w";

/// The best sound, whatever container the site gives, made MP3 afterwards.
const BEST_AUDIO: &str = "ba/b";

/// The quality to download: the best up to 1080p, the sound only, or one height the video offers.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Quality {
    Best1080,
    AudioOnly,
    /// A picture height the video offers, as its `DownloadQuality.id`.
    Height(u32),
}

impl Quality {
    fn from_id(id: &str) -> Result<Self, OpError> {
        match id {
            "best-1080" => Ok(Self::Best1080),
            "audio-only" => Ok(Self::AudioOnly),
            _ => height_from_id(id).map(Self::Height),
        }
    }

    /// The id that names this quality in the options and the partial files, so that a retry of
    /// the same choice resumes the same download.
    fn id(&self) -> String {
        match self {
            Self::Best1080 => "best-1080".to_owned(),
            Self::AudioOnly => "audio-only".to_owned(),
            Self::Height(height) => height.to_string(),
        }
    }

    fn format_selector(&self) -> String {
        match self {
            Self::Best1080 => BEST_UP_TO_1080.to_owned(),
            Self::AudioOnly => BEST_AUDIO.to_owned(),
            Self::Height(height) => height_selector(*height),
        }
    }

    /// The container the download ends in.
    fn extension(&self) -> &'static str {
        match self {
            Self::Best1080 | Self::Height(_) => "mp4",
            Self::AudioOnly => "mp3",
        }
    }
}

/// The height as digits between 144 and 4320; anything else is `options-invalid`.
fn height_from_id(id: &str) -> Result<u32, OpError> {
    if id.is_empty() || !id.bytes().all(|byte| byte.is_ascii_digit()) {
        return Err(OpError::new(OPTIONS_INVALID));
    }
    match id.parse::<u32>() {
        Ok(height) if (144..=4320).contains(&height) => Ok(height),
        _ => Err(OpError::new(OPTIONS_INVALID)),
    }
}

/// A picture of exactly that height, MP4 first, with the best sound, merged into MP4 without
/// re-encoding; a single file the site gives at that height is the fallback.
fn height_selector(height: u32) -> String {
    format!("bv*[height={height}][ext=mp4]+ba[ext=m4a]/bv*[height={height}]+ba/b[height={height}]")
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema, TS)]
#[serde(default, deny_unknown_fields)]
// The TypeScript type describes what the interface sends, where every field may be left out.
pub struct MediaDownloadOptions {
    /// `best-1080` (the default), `audio-only`, or the id of a height the video offers (`"720"`).
    #[ts(optional = nullable)]
    pub quality: String,
}

impl Default for MediaDownloadOptions {
    fn default() -> Self {
        Self {
            quality: "best-1080".to_owned(),
        }
    }
}

/// What a link shows before it is downloaded, and the qualities it offers.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct DownloadInfo {
    pub url: String,
    pub title: String,
    /// The site's address without `www.` (`youtube.com`), else yt-dlp's name for it.
    pub site: String,
    /// `None` for a live stream or a site that does not say.
    pub duration_seconds: Option<f64>,
    /// The picture as a `data:` URL, since the interface never loads remote content; `None` when
    /// the site gives none or it is not a JPEG, PNG or WebP picture.
    pub thumbnail: Option<String>,
    /// False for a link with sound only.
    pub has_video: bool,
    /// One per picture height the video offers, highest first.
    pub qualities: Vec<DownloadQuality>,
}

/// One height a video offers, or its sound, with the size of what downloading it would give.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct DownloadQuality {
    /// The height as text (`"1080"`), stable for DL-05's options; `"audio-only"` for the sound.
    pub id: String,
    /// `None` for the sound only, which has no picture.
    pub height: Option<u32>,
    /// The container of the result: MP4 for a video, MP3 for the sound only.
    pub format: &'static str,
    /// Estimated from what the site says, in bytes; `None` when it does not say.
    #[ts(type = "number | null")]
    pub size_bytes: Option<u64>,
}

pub struct MediaDownload;

/// The app's own folder for unfinished downloads (`<app data>/unfinished-downloads`), given once
/// at start the way the runner and the PDFium folder are. yt-dlp downloads, resumes and merges
/// its pieces here and moves only the finished file into the destination, so a person never sees
/// the pieces.
static WORKING_FOLDER: OnceLock<PathBuf> = OnceLock::new();

/// Tells the engine where unfinished downloads live. The app calls it once at start; a later
/// call is ignored, since the first folder may already hold pieces to resume.
pub fn set_working_folder(folder: PathBuf) {
    if WORKING_FOLDER.set(folder).is_err() {
        tracing::debug!("download working folder already set");
    }
}

/// The folder yt-dlp keeps its pieces in; a download with none set fails like a missing runner.
fn working_folder() -> Result<&'static Path, OpError> {
    WORKING_FOLDER.get().map(PathBuf::as_path).ok_or_else(|| {
        tracing::error!(operation = ID, "download working folder not set");
        OpError::new(JOB_FAILED)
    })
}

/// Tells the engine whether a newer download part is now in use. The app sets it once at start
/// (DL-10): the engine knows nothing about the network, so a download that failed for an unknown
/// reason asks this callback and is tried once more in the same job.
static UPDATE_CHECK: OnceLock<Box<dyn Fn() -> bool + Send + Sync>> = OnceLock::new();

pub fn set_update_check(check: Box<dyn Fn() -> bool + Send + Sync>) {
    if UPDATE_CHECK.set(check).is_err() {
        tracing::debug!("download update check already set");
    }
}

impl Operation for MediaDownload {
    fn id(&self) -> &'static str {
        ID
    }

    fn accepts(&self) -> &'static [FileKind] {
        &[]
    }

    fn options_schema(&self) -> schemars::Schema {
        schemars::schema_for!(MediaDownloadOptions)
    }

    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError> {
        validated(options).map(drop)
    }

    fn resource(&self) -> Resource {
        Resource::Network
    }

    fn takes_links(&self) -> bool {
        true
    }

    fn run<'a>(
        &'a self,
        item: Item,
        options: serde_json::Value,
        ctx: &'a JobContext,
    ) -> RunFuture<'a> {
        Box::pin(async move {
            let quality = validated(&options)?;
            let link = check_link(&item.path)?;
            let destination = ctx.destination();
            let working = working_folder()?;
            let claim = PartsClaim::new(parts_stem(link, quality));
            let invocation = download_invocation(link, destination, working, claim.stem(), quality);
            ctx.report(Progress::Percent(0));
            let first = capture_download(&invocation, working, claim.stem(), ctx).await;
            let printed = match first {
                Ok(printed) => printed,
                // A download that failed for a reason the part did not name is tried once more
                // after a newer download part is installed (DL-10): the callback checks the
                // manifest and returns true when the version in use changed. The same stem
                // resumes the pieces already downloaded.
                Err(error) if retry_after_update(error.code) => {
                    if update_check().await {
                        capture_download(&invocation, working, claim.stem(), ctx).await?
                    } else {
                        return Err(error);
                    }
                }
                Err(error) => return Err(error),
            };
            let extension = quality.extension();
            let downloaded = destination.join(format!("{}.{extension}", claim.stem()));
            if !downloaded.is_file() {
                tracing::error!(operation = ID, "the download is not where yt-dlp was told");
                return Err(OpError::new(JOB_FAILED));
            }
            let output =
                ctx.adopt_output(&downloaded, &file_name(&printed_title(&printed)), extension)?;
            remove_parts(working, claim.stem(), None);
            ctx.report(Progress::Percent(100));
            Ok(vec![output])
        })
    }
}

/// Runs one download invocation, turning the runner's steps into the item's progress. A
/// cancelled run leaves nothing behind; a failed one keeps its partial files so a retry resumes
/// them.
async fn capture_download(
    invocation: &Invocation,
    working: &Path,
    stem: &str,
    ctx: &JobContext,
) -> Result<String, OpError> {
    match sidecar::capture(ID, invocation.clone(), ctx.cancellation(), |step| {
        ctx.report(download_progress(step));
    })
    .await
    {
        Ok(printed) => Ok(printed),
        Err(error) => {
            if error.code == CANCELLED {
                remove_parts(working, stem, None);
            }
            Err(error)
        }
    }
}

/// Whether a download that failed with `code` is worth trying once more after an update check
/// (DL-10): only an unknown failure, never a cancelled, unsupported, private, network,
/// js-runtime-needed or refused one.
fn retry_after_update(code: &str) -> bool {
    code == DOWNLOAD_FAILED
}

/// Asks the app whether a newer download part is now in use, off the async runtime (the check
/// fetches the manifest). No callback set, or a check that could not run, means no retry.
async fn update_check() -> bool {
    let Some(check) = UPDATE_CHECK.get() else {
        return false;
    };
    tokio::task::spawn_blocking(check)
        .await
        .unwrap_or_else(|error| {
            tracing::warn!(error = %error, "download update check did not run");
            false
        })
}

/// An `http` or `https` address with a host, without spaces or control characters. The guard
/// checks the scheme again before yt-dlp starts.
pub fn check_link(path: &Path) -> Result<&str, OpError> {
    let refuse = || {
        tracing::debug!("link refused");
        Err(OpError::new(LINK_UNSUPPORTED))
    };
    let Some(link) = path.to_str() else {
        return refuse();
    };
    let lowercase = link.to_ascii_lowercase();
    let Some(rest) = lowercase
        .strip_prefix("https://")
        .or_else(|| lowercase.strip_prefix("http://"))
    else {
        return refuse();
    };
    let has_host = rest
        .split(['/', '?', '#'])
        .next()
        .is_some_and(|host| !host.is_empty());
    let clean = !link
        .chars()
        .any(|letter| letter.is_whitespace() || letter.is_control());
    if !has_host || !clean || link.len() > MAX_LINK_LENGTH {
        return refuse();
    }
    Ok(link)
}

/// Reads the options and checks the quality the interface sends against what a download can be:
/// the best up to 1080p, the sound only, or a height the video offers, as digits between 144 and
/// 4320. Anything else is `options-invalid`.
fn validated(options: &serde_json::Value) -> Result<Quality, OpError> {
    let options: MediaDownloadOptions = parse_options(options)?;
    Quality::from_id(&options.quality)
}

/// Asks yt-dlp what is behind a link: title, duration, picture and the formats offered. Nothing
/// is downloaded but the description and the thumbnail, which yt-dlp writes in a folder of its
/// own inside `temporary`, removed afterwards.
pub async fn analyze_link(url: &str, temporary: &Path) -> Result<DownloadInfo, OpError> {
    let link = check_link(Path::new(url))?;
    let folder = analysis_folder(temporary)?;
    let invocation = Invocation::new(Tool::YtDlp)
        .arg("--dump-single-json")
        .arg("--no-simulate")
        .arg("--skip-download")
        .arg("--write-thumbnail")
        .arg("--paths")
        .folder(folder.path())
        .arg("--output")
        .arg(format!("{THUMBNAIL_NAME}.%(ext)s"))
        .link(link);
    // Dropping the run on time-out kills yt-dlp; nothing else cancels an analysis.
    let cancellation = CancellationToken::new();
    let run = sidecar::capture(ID, invocation, &cancellation, drop);
    let Ok(described) = tokio::time::timeout(ANALYSIS_TIMEOUT, run).await else {
        tracing::info!(operation = ID, "link analysis timed out");
        return Err(OpError::new(NETWORK_ERROR));
    };
    let described = described?;
    let link = link.to_owned();
    let info = tokio::task::spawn_blocking(move || {
        let thumbnail = read_thumbnail(folder.path());
        download_info(link, &described, thumbnail)
    })
    .await
    .map_err(|error| {
        tracing::error!(operation = ID, error = %error, "link description not read");
        OpError::new(JOB_FAILED)
    })??;
    Ok(info)
}

fn analysis_folder(temporary: &Path) -> Result<tempfile::TempDir, OpError> {
    fs::create_dir_all(temporary)
        .and_then(|()| {
            tempfile::Builder::new()
                .prefix("link-")
                .tempdir_in(temporary)
        })
        .map_err(|error| {
            tracing::warn!(error = %error, "temporary folder for a link not created");
            OpError::new(JOB_FAILED)
        })
}

/// The download's pieces go to `working` (`--paths temp:`), and only the finished `<stem>.<ext>`
/// is moved into `destination` (`--paths`), where the output rules rename it. The stem is the
/// same for the same link and quality, so that a retry finds the partial files and resumes. The
/// best video or a chosen height merges picture and sound with the app's FFmpeg and turns any
/// other container into MP4 (`--remux-video`); the sound only downloads the best audio and turns
/// it into MP3 at 192 kb/s with the same FFmpeg. The result is always `<stem>` with the
/// quality's extension.
fn download_invocation(
    link: &str,
    destination: &Path,
    working: &Path,
    stem: &str,
    quality: Quality,
) -> Invocation {
    let invocation = Invocation::new(Tool::YtDlp)
        .arg("--format")
        .arg(quality.format_selector());
    let invocation = match quality {
        Quality::Best1080 | Quality::Height(_) => invocation
            // H.264 and AAC first, which QuickTime plays, unlike the AV1, VP9 and Opus yt-dlp
            // prefers by default even inside MP4; a site with no H.264 at that height still gives
            // its best format.
            .arg("--format-sort")
            .arg(socle_sidecar::YT_DLP_FORMAT_SORT)
            .arg("--merge-output-format")
            .arg("mp4")
            .arg("--remux-video")
            .arg("mp4"),
        Quality::AudioOnly => invocation
            .arg("--extract-audio")
            .arg("--audio-format")
            .arg("mp3")
            .arg("--audio-quality")
            .arg("192K"),
    };
    invocation
        .arg("--no-mtime")
        .arg("--print")
        .arg(format!("after_move:{TITLE_PREFIX}%(title)j"))
        .arg("--print")
        .arg(format!(
            "before_dl:{YT_DLP_TOTAL_PREFIX}%(filesize,filesize_approx)j"
        ))
        .arg("--paths")
        .folder(destination)
        .arg("--paths")
        .folder_with_prefix("temp:", working)
        .arg("--output")
        .arg(format!("{stem}.%(ext)s"))
        .link(link)
}

/// Turns the runner's step into the engine's progress for a download: a percentage with its
/// speed and time left, or finishing while the pieces are being put together.
fn download_progress(step: Step) -> Progress {
    match step.percent {
        None => Progress::Finishing,
        Some(percent) => Progress::Downloading {
            percent,
            speed_bps: step.speed_bps,
            eta_seconds: step.eta_seconds,
        },
    }
}

/// `.socle-download-<hash>`: hidden, and the same for the same link and quality.
fn parts_stem(link: &str, quality: Quality) -> String {
    let digest = Sha256::digest(format!("{link}\n{}", quality.id()));
    let hash: String = digest[..8]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    format!("{PARTIAL_PREFIX}download-{hash}")
}

/// The partial files a download is writing. Two downloads of the same link and quality at once
/// would write the same files: the second gets a name of its own and does not resume.
struct PartsClaim {
    stem: String,
}

static CLAIMED: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());
static SECOND_DOWNLOADS: AtomicU64 = AtomicU64::new(1);

impl PartsClaim {
    fn new(stem: String) -> Self {
        let mut claimed = lock(&CLAIMED);
        let stem = if claimed.contains(&stem) {
            format!(
                "{stem}-{}",
                SECOND_DOWNLOADS.fetch_add(1, Ordering::Relaxed)
            )
        } else {
            stem
        };
        claimed.insert(stem.clone());
        Self { stem }
    }

    fn stem(&self) -> &str {
        &self.stem
    }
}

impl Drop for PartsClaim {
    fn drop(&mut self) {
        lock(&CLAIMED).remove(&self.stem);
    }
}

/// The stems of the downloads running now, so that the Storage screen keeps their pieces while
/// it clears the working folder. Every piece is a name that starts with `<stem>.`.
pub fn claimed_stems() -> Vec<String> {
    lock(&CLAIMED).iter().cloned().collect()
}

/// Removes the files yt-dlp wrote for `stem` (partial files, picture and sound before merging),
/// except `keep`. Only names starting with the hidden stem are touched.
fn remove_parts(folder: &Path, stem: &str, keep: Option<&Path>) {
    let entries = match fs::read_dir(folder) {
        Ok(entries) => entries,
        Err(error) => {
            tracing::warn!(error = %error, "download folder not read to remove partial files");
            return;
        }
    };
    let prefix = format!("{stem}.");
    for entry in entries.filter_map(Result::ok) {
        let path = entry.path();
        let is_part = entry.file_name().to_string_lossy().starts_with(&prefix);
        if !is_part || Some(path.as_path()) == keep {
            continue;
        }
        if let Err(error) = fs::remove_file(&path)
            && error.kind() != ErrorKind::NotFound
        {
            tracing::warn!(error = %error, "partial download not removed");
        }
    }
}

/// The title yt-dlp printed as JSON once the file was complete.
fn printed_title(printed: &str) -> String {
    printed
        .lines()
        .find_map(|line| line.strip_prefix(TITLE_PREFIX))
        .and_then(|json| serde_json::from_str::<String>(json).ok())
        .unwrap_or_default()
}

/// A title made safe as a file name on every system: no character a system refuses, no
/// leading dot that would hide it, no name Windows keeps for devices, at most 80 characters.
fn file_name(title: &str) -> String {
    let cleaned: String = title
        .chars()
        .map(|letter| match letter {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => ' ',
            letter if letter.is_control() => ' ',
            letter => letter,
        })
        .collect();
    let words: Vec<&str> = cleaned.split_whitespace().collect();
    let joined: String = words.join(" ").chars().take(MAX_NAME_CHARS).collect();
    let name = joined.trim_matches(|letter: char| letter == '.' || letter == ' ');
    if name.is_empty() {
        return UNTITLED.to_owned();
    }
    if is_windows_device_name(name) {
        return format!("{name} {UNTITLED}");
    }
    name.to_owned()
}

fn is_windows_device_name(name: &str) -> bool {
    let base = name
        .split('.')
        .next()
        .unwrap_or_default()
        .to_ascii_uppercase();
    let numbered = |prefix: &str| {
        base.strip_prefix(prefix)
            .is_some_and(|number| number.len() == 1 && number.as_bytes()[0].is_ascii_digit())
    };
    matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL") || numbered("COM") || numbered("LPT")
}

/// The picture yt-dlp wrote, as a `data:` URL, if it is small and a kind the webview shows. A
/// thumbnail that cannot be read only leaves the picture out: the link is still analysed.
fn read_thumbnail(folder: &Path) -> Option<String> {
    let entries = fs::read_dir(folder).ok()?;
    let path = entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .find(|path| path.file_stem().is_some_and(|stem| stem == THUMBNAIL_NAME))?;
    let size = fs::metadata(&path).ok()?.len();
    if size > MAX_THUMBNAIL_BYTES {
        tracing::debug!(size, "thumbnail too large to show");
        return None;
    }
    let bytes = fs::read(&path).ok()?;
    let mime = match infer::get(&bytes)?.mime_type() {
        mime @ ("image/jpeg" | "image/png" | "image/webp") => mime,
        _ => return None,
    };
    Some(format!("data:{mime};base64,{}", STANDARD.encode(&bytes)))
}

/// The part of yt-dlp's description of a link the app reads.
#[derive(Deserialize)]
struct Described {
    #[serde(rename = "_type")]
    kind: Option<String>,
    title: Option<String>,
    duration: Option<f64>,
    webpage_url_domain: Option<String>,
    extractor_key: Option<String>,
    vcodec: Option<String>,
    #[serde(default)]
    formats: Vec<Format>,
}

#[derive(Deserialize)]
struct Format {
    ext: Option<String>,
    height: Option<f64>,
    vcodec: Option<String>,
    acodec: Option<String>,
    filesize: Option<f64>,
    filesize_approx: Option<f64>,
    /// Kilobits per second.
    tbr: Option<f64>,
}

impl Format {
    /// yt-dlp writes `none` for a stream a format does not have; an unknown codec may be there.
    fn has_video(&self) -> bool {
        self.vcodec.as_deref() != Some("none")
    }

    fn has_audio(&self) -> bool {
        self.acodec.as_deref() != Some("none")
    }

    /// H.264 for a picture, AAC for a sound alone: what `YT_DLP_FORMAT_SORT` puts first.
    fn plays_everywhere(&self) -> bool {
        let codec = if self.has_video() {
            self.vcodec.as_deref()
        } else {
            self.acodec.as_deref()
        };
        codec.is_some_and(|codec| {
            ["avc1", "h264", "mp4a", "aac"]
                .iter()
                .any(|prefix| codec.starts_with(prefix))
        })
    }

    fn is_mp4(&self) -> bool {
        matches!(self.ext.as_deref(), Some("mp4" | "m4a"))
    }

    fn size(&self, duration: Option<f64>) -> Option<f64> {
        self.filesize
            .or(self.filesize_approx)
            .or_else(|| Some(self.tbr? * duration? * 1000.0 / 8.0))
    }
}

fn download_info(
    url: String,
    described: &str,
    thumbnail: Option<String>,
) -> Result<DownloadInfo, OpError> {
    let described: Described = serde_json::from_str(described).map_err(|error| {
        tracing::warn!(operation = ID, error = %error, "link description not understood");
        OpError::new(DOWNLOAD_FAILED)
    })?;
    // A channel or a playlist even with `--no-playlist`: not one video.
    if described
        .kind
        .as_deref()
        .is_some_and(|kind| kind != "video")
    {
        return Err(OpError::new(LINK_UNSUPPORTED));
    }
    let has_video = if described.formats.is_empty() {
        described.vcodec.as_deref() != Some("none")
    } else {
        described.formats.iter().any(Format::has_video)
    };
    let site = described
        .webpage_url_domain
        .map(|domain| domain.trim_start_matches("www.").to_owned())
        .or(described.extractor_key)
        .unwrap_or_default();
    Ok(DownloadInfo {
        url,
        title: described.title.unwrap_or_default(),
        site,
        duration_seconds: described.duration,
        thumbnail,
        has_video,
        qualities: qualities(&described.formats, described.duration),
    })
}

/// Each height with a picture, highest first, sized like the format the download would pick:
/// MP4 first, the highest bit rate, plus the best sound when the picture comes without one. The
/// sound only is last, sized like the best audio format.
fn qualities(formats: &[Format], duration: Option<f64>) -> Vec<DownloadQuality> {
    let mut heights: Vec<u32> = formats
        .iter()
        .filter(|format| format.has_video())
        .filter_map(|format| format.height)
        .filter(|height| *height >= 1.0 && *height <= f64::from(u16::MAX))
        .map(|height| height as u32)
        .collect();
    heights.sort_unstable_by(|left, right| right.cmp(left));
    heights.dedup();
    let audio = best(
        formats
            .iter()
            .filter(|format| !format.has_video() && format.has_audio()),
    );
    let mut qualities: Vec<DownloadQuality> = heights
        .into_iter()
        .map(|height| {
            let video = best(formats.iter().filter(|format| {
                format.has_video() && format.height.is_some_and(|value| value as u32 == height)
            }));
            let size = video.and_then(|video| {
                let sound = if video.has_audio() {
                    Some(0.0)
                } else {
                    audio.and_then(|audio| audio.size(duration))
                };
                Some(video.size(duration)? + sound?)
            });
            DownloadQuality {
                id: height.to_string(),
                height: Some(height),
                format: "mp4",
                size_bytes: size.map(|bytes| bytes.round() as u64),
            }
        })
        .collect();
    qualities.push(DownloadQuality {
        id: "audio-only".to_owned(),
        height: None,
        format: "mp3",
        size_bytes: audio
            .and_then(|audio| audio.size(duration))
            .map(|bytes| bytes.round() as u64),
    });
    qualities
}

/// H.264 or AAC first, then MP4 or M4A, as the download prefers them, then the highest bit rate.
fn best<'a>(formats: impl Iterator<Item = &'a Format>) -> Option<&'a Format> {
    formats.max_by(|left, right| {
        let rank = |format: &Format| {
            (
                format.plays_everywhere(),
                format.is_mp4(),
                format.tbr.unwrap_or(0.0),
            )
        };
        let (left, right) = (rank(left), rank(right));
        left.0
            .cmp(&right.0)
            .then(left.1.cmp(&right.1))
            .then(left.2.total_cmp(&right.2))
    })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn quality_options_accept_the_default_a_height_and_audio_only() {
        assert_eq!(validated(&json!({})), Ok(Quality::Best1080));
        assert_eq!(
            validated(&json!({ "quality": "audio-only" })),
            Ok(Quality::AudioOnly)
        );
        assert_eq!(
            validated(&json!({ "quality": "2160" })),
            Ok(Quality::Height(2160))
        );
        assert_eq!(
            validated(&json!({ "quality": "144" })),
            Ok(Quality::Height(144))
        );
        assert_eq!(
            validated(&json!({ "quality": "4320" })),
            Ok(Quality::Height(4320))
        );
    }

    #[test]
    fn options_refusing_a_non_numeric_or_out_of_range_height() {
        for quality in [
            "0", "143", "4321", "abc", "", "720p", "+720", "-720", " 720", "7 20", "1080.0", "best",
        ] {
            assert_eq!(
                validated(&json!({ "quality": quality })),
                Err(OpError::new(OPTIONS_INVALID)),
                "{quality:?} was accepted"
            );
        }
        assert_eq!(
            validated(&json!({ "quality": 2160 })),
            Err(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            validated(&json!({ "format": "webm" })),
            Err(OpError::new(OPTIONS_INVALID))
        );
        assert_eq!(
            validated(&json!({ "quality": "720", "format": "webm" })),
            Err(OpError::new(OPTIONS_INVALID))
        );
    }

    #[test]
    fn only_http_and_https_addresses_with_a_host_are_links() {
        for link in [
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "http://vimeo.com/76979871",
            "HTTPS://x.com/user/status/1",
        ] {
            assert_eq!(check_link(Path::new(link)), Ok(link));
        }
        for text in [
            "file:///C:/Windows/win.ini",
            "C:\\Users\\amina\\video.mp4",
            "-o",
            "https://",
            "https:///path",
            "https://example.org/a b",
            "https://example.org/\nb",
            "ftp://example.org/a",
        ] {
            assert_eq!(
                check_link(Path::new(text)),
                Err(OpError::new(LINK_UNSUPPORTED)),
                "{text}"
            );
        }
    }

    #[test]
    fn a_download_asks_for_mp4_up_to_1080p_into_a_hidden_name_and_its_link_last() {
        let folder = std::env::temp_dir();
        let working = std::env::temp_dir();
        let stem = parts_stem("https://example.org/v", Quality::Best1080);
        let invocation = format!(
            "{:?}",
            download_invocation(
                "https://example.org/v",
                &folder,
                &working,
                &stem,
                Quality::Best1080
            )
        );

        assert!(invocation.contains("[height<=?1080][ext=mp4]+ba[ext=m4a]"));
        assert!(invocation.contains(r#"Text("--merge-output-format"), Text("mp4")"#));
        assert!(invocation.contains(&format!(r#"Text("{stem}.%(ext)s")"#)));
        assert!(invocation.ends_with(r#"Text("--"), Link("https://example.org/v")] }"#));
        assert!(stem.starts_with(".socle-download-"));
    }

    #[test]
    fn a_download_puts_its_pieces_in_the_working_folder_and_prints_the_total() {
        let destination = std::env::temp_dir();
        let working = std::env::temp_dir();
        let stem = parts_stem("https://example.org/v", Quality::Best1080);
        let invocation = format!(
            "{:?}",
            download_invocation(
                "https://example.org/v",
                &destination,
                &working,
                &stem,
                Quality::Best1080
            )
        );

        // The finished file goes to the destination, the pieces to `temp:<working>`.
        assert_eq!(
            invocation.matches(r#"Text("--paths")"#).count(),
            2,
            "{invocation}"
        );
        assert!(invocation.contains("Folder("), "{invocation}");
        assert!(
            invocation.contains(r#"PrefixedFolder { prefix: "temp:"#),
            "{invocation}"
        );
        // The total is printed before the download, so the bar covers picture and sound.
        assert!(invocation.contains(&format!(
            r#"Text("--print"), Text("before_dl:{YT_DLP_TOTAL_PREFIX}%(filesize,filesize_approx)j")"#
        )));
    }

    #[test]
    fn a_chosen_height_asks_for_that_height_as_mp4() {
        let folder = std::env::temp_dir();
        let working = std::env::temp_dir();
        let stem = parts_stem("https://example.org/v", Quality::Height(720));
        let invocation = format!(
            "{:?}",
            download_invocation(
                "https://example.org/v",
                &folder,
                &working,
                &stem,
                Quality::Height(720)
            )
        );

        assert!(invocation.contains(
            r#"Text("--format"), Text("bv*[height=720][ext=mp4]+ba[ext=m4a]/bv*[height=720]+ba/b[height=720]")"#
        ));
        assert!(invocation.contains(r#"Text("--merge-output-format"), Text("mp4")"#));
        assert!(invocation.contains(r#"Text("--remux-video"), Text("mp4")"#));
        assert!(!invocation.contains("--extract-audio"));
        assert_eq!(Quality::Height(720).extension(), "mp4");
        assert_eq!(
            parts_stem("https://example.org/v", Quality::Height(720)),
            stem
        );
    }

    #[test]
    fn an_audio_only_download_asks_for_the_best_audio_as_an_mp3() {
        let folder = std::env::temp_dir();
        let working = std::env::temp_dir();
        let stem = parts_stem("https://example.org/v", Quality::AudioOnly);
        let invocation = format!(
            "{:?}",
            download_invocation(
                "https://example.org/v",
                &folder,
                &working,
                &stem,
                Quality::AudioOnly
            )
        );

        assert!(invocation.contains(r#"Text("--format"), Text("ba/b")"#));
        assert!(invocation.contains(r#"Text("--extract-audio")"#));
        assert!(invocation.contains(r#"Text("--audio-format"), Text("mp3")"#));
        assert!(invocation.contains(r#"Text("--audio-quality"), Text("192K")"#));
        assert!(!invocation.contains("--merge-output-format"));
        assert_eq!(Quality::AudioOnly.extension(), "mp3");
    }

    #[test]
    fn the_same_link_and_quality_resume_the_same_partial_files() {
        let link = "https://example.org/v";
        assert_eq!(
            parts_stem(link, Quality::Best1080),
            parts_stem(link, Quality::Best1080)
        );
        assert_ne!(
            parts_stem(link, Quality::Best1080),
            parts_stem("https://example.org/w", Quality::Best1080)
        );
        assert_ne!(
            parts_stem(link, Quality::Best1080),
            parts_stem(link, Quality::Height(1080)),
            "different qualities must not share partial files"
        );
        let first = PartsClaim::new(parts_stem(link, Quality::Best1080));
        let second = PartsClaim::new(parts_stem(link, Quality::Best1080));
        assert_ne!(first.stem(), second.stem(), "two downloads at once");
    }

    #[test]
    fn titles_become_safe_file_names() {
        assert_eq!(file_name("A walk by the sea"), "A walk by the sea");
        assert_eq!(
            file_name("Été à la mer 🌊 / test:1"),
            "Été à la mer 🌊 test 1"
        );
        assert_eq!(file_name("..hidden.."), "hidden");
        assert_eq!(file_name("  "), "video");
        assert_eq!(file_name("CON"), "CON video");
        assert_eq!(file_name("com1.txt"), "com1.txt video");
        assert_eq!(file_name(&"a".repeat(200)).chars().count(), 80);
        assert_eq!(printed_title("socle-title \"\\u00c9t\\u00e9\"\n"), "Été");
        assert_eq!(printed_title(""), "");
    }

    #[test]
    fn a_video_download_prefers_h264_and_aac_so_quicktime_plays_it() {
        let folder = std::env::temp_dir();
        let working = std::env::temp_dir();
        for quality in [Quality::Best1080, Quality::Height(720)] {
            let stem = parts_stem("https://example.org/v", quality);
            let invocation = format!(
                "{:?}",
                download_invocation("https://example.org/v", &folder, &working, &stem, quality)
            );
            assert!(
                invocation.contains(r#"Text("--format-sort"), Text("vcodec:h264,acodec:aac")"#)
            );
        }
        let stem = parts_stem("https://example.org/v", Quality::AudioOnly);
        let audio = format!(
            "{:?}",
            download_invocation(
                "https://example.org/v",
                &folder,
                &working,
                &stem,
                Quality::AudioOnly
            )
        );
        assert!(!audio.contains("--format-sort"));
    }

    #[test]
    fn a_height_is_sized_like_its_h264_format_not_a_larger_av1_one() {
        let described = json!({
            "_type": "video",
            "duration": 10.0,
            "formats": [
                { "ext": "m4a", "vcodec": "none", "acodec": "mp4a.40.2", "filesize": 100_000 },
                { "ext": "mp4", "height": 1080, "vcodec": "av01.0.08M.08", "acodec": "none", "filesize": 3_000_000, "tbr": 3000 },
                { "ext": "mp4", "height": 1080, "vcodec": "avc1.640028", "acodec": "none", "filesize": 2_000_000, "tbr": 2000 }
            ]
        });

        let info = download_info(
            "https://youtu.be/x".to_owned(),
            &described.to_string(),
            None,
        )
        .unwrap();

        assert_eq!(info.qualities[0].size_bytes, Some(2_100_000));
    }

    #[test]
    fn the_qualities_list_each_height_with_an_estimated_size() {
        let described = json!({
            "_type": "video",
            "title": "Clip",
            "duration": 10.0,
            "webpage_url_domain": "www.youtube.com",
            "formats": [
                { "ext": "m4a", "vcodec": "none", "acodec": "mp4a.40.2", "filesize": 100_000 },
                { "ext": "webm", "vcodec": "none", "acodec": "opus", "filesize": 90_000, "tbr": 160 },
                { "ext": "mp4", "height": 1080, "vcodec": "avc1", "acodec": "none", "filesize": 2_000_000 },
                { "ext": "webm", "height": 1080, "vcodec": "vp9", "acodec": "none", "filesize": 1_500_000, "tbr": 2000 },
                { "ext": "mp4", "height": 2160, "vcodec": "avc1", "acodec": "none", "tbr": 8000 },
                { "ext": "mp4", "height": 360, "vcodec": "avc1", "acodec": "mp4a.40.2", "filesize_approx": 300_000 },
                { "ext": "mhtml", "vcodec": "none", "acodec": "none" }
            ]
        });

        let info = download_info(
            "https://youtu.be/x".to_owned(),
            &described.to_string(),
            None,
        )
        .unwrap();

        assert_eq!(info.site, "youtube.com");
        assert!(info.has_video);
        let sizes: Vec<(Option<u32>, Option<u64>)> = info
            .qualities
            .iter()
            .map(|quality| (quality.height, quality.size_bytes))
            .collect();
        assert_eq!(
            sizes,
            [
                (Some(2160), Some(10_100_000)),
                (Some(1080), Some(2_100_000)),
                (Some(360), Some(300_000)),
                (None, Some(100_000))
            ]
        );
    }

    #[test]
    fn the_quality_list_shows_each_offered_height_highest_first_then_audio_only() {
        let described: Described = serde_json::from_str(include_str!(
            "../../../fixtures/sidecar/yt-dlp-describe.json"
        ))
        .unwrap();
        let listed = qualities(&described.formats, described.duration);

        assert_eq!(
            listed
                .iter()
                .map(|quality| quality.height)
                .collect::<Vec<_>>(),
            [
                Some(2160),
                Some(1440),
                Some(1080),
                Some(720),
                Some(480),
                None
            ]
        );
        assert_eq!(
            listed
                .iter()
                .map(|quality| quality.id.as_str())
                .collect::<Vec<_>>(),
            ["2160", "1440", "1080", "720", "480", "audio-only"]
        );
        assert_eq!(
            listed
                .iter()
                .map(|quality| quality.format)
                .collect::<Vec<_>>(),
            ["mp4", "mp4", "mp4", "mp4", "mp4", "mp3"]
        );
    }

    #[test]
    fn a_quality_the_video_does_not_offer_is_not_listed() {
        let described = json!({
            "_type": "video",
            "title": "Clip",
            "duration": 10.0,
            "webpage_url_domain": "www.example.org",
            "formats": [
                { "ext": "mp4", "height": 720, "vcodec": "avc1", "acodec": "none", "filesize": 1_000_000 },
                { "ext": "mp4", "height": 360, "vcodec": "avc1", "acodec": "mp4a.40.2", "filesize": 300_000 }
            ]
        });
        let info = download_info(
            "https://example.org/watch?v=1".to_owned(),
            &described.to_string(),
            None,
        )
        .unwrap();

        let heights: Vec<Option<u32>> = info
            .qualities
            .iter()
            .map(|quality| quality.height)
            .collect();
        assert_eq!(heights, [Some(720), Some(360), None]);
    }

    #[test]
    fn a_link_with_sound_only_has_no_video_and_a_playlist_is_not_one_video() {
        let sound = json!({ "title": "Song", "formats": [
            { "ext": "mp3", "vcodec": "none", "acodec": "mp3" }
        ] });
        let info = download_info(String::new(), &sound.to_string(), None).unwrap();
        assert!(!info.has_video);
        assert_eq!(info.qualities.len(), 1);
        assert_eq!(info.qualities[0].id, "audio-only");
        assert_eq!(info.qualities[0].height, None);

        let playlist = json!({ "_type": "playlist", "title": "Channel", "entries": [] });
        assert_eq!(
            download_info(String::new(), &playlist.to_string(), None),
            Err(OpError::new(LINK_UNSUPPORTED))
        );
    }

    #[test]
    fn remove_parts_removes_a_stems_pieces_from_the_working_folder_and_keeps_the_rest() {
        let folder = tempfile::tempdir().unwrap();
        let stem = ".socle-download-abc";
        for name in [format!("{stem}.f123.mp4"), format!("{stem}.part")] {
            fs::write(folder.path().join(&name), b"x").unwrap();
        }
        let finished = folder.path().join(format!("{stem}.mp4"));
        fs::write(&finished, b"x").unwrap();
        let other = folder.path().join(".socle-download-xyz.part");
        fs::write(&other, b"x").unwrap();

        remove_parts(folder.path(), stem, Some(&finished));

        assert!(!folder.path().join(format!("{stem}.f123.mp4")).exists());
        assert!(!folder.path().join(format!("{stem}.part")).exists());
        assert!(finished.exists(), "the finished file is kept");
        assert!(other.exists(), "another download's pieces are kept");
    }

    #[test]
    fn only_an_unknown_failure_is_retried_after_an_update_check() {
        assert!(retry_after_update(DOWNLOAD_FAILED));
        for code in [
            CANCELLED,
            LINK_UNSUPPORTED,
            LINK_PRIVATE,
            NETWORK_ERROR,
            JS_RUNTIME_NEEDED,
            DOWNLOAD_REFUSED,
            JOB_FAILED,
        ] {
            assert!(!retry_after_update(code), "{code}");
        }
    }

    #[tokio::test]
    async fn the_update_check_runs_the_callback_once_and_reports_a_newer_part() {
        let calls = std::sync::Arc::new(std::sync::atomic::AtomicU32::new(0));
        let counted = std::sync::Arc::clone(&calls);
        set_update_check(Box::new(move || {
            counted.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            true
        }));

        assert!(update_check().await);
        assert_eq!(calls.load(std::sync::atomic::Ordering::SeqCst), 1);
    }
}
