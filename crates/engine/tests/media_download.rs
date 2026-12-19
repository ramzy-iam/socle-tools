// Helpers outside `#[test]` functions are not covered by `allow-unwrap-in-tests`; in tests a
// panic is the failure report.
#![allow(clippy::unwrap_used)]

#[allow(dead_code)]
mod common;
#[allow(dead_code)]
mod media;

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;

use common::{Recorder, wait_for_end};
use image::codecs::jpeg::JpegEncoder;
use image::{ExtendedColorType, ImageEncoder};
use media::{ffmpeg, files_in, phone_mov, probe, use_fetched_ffmpeg};
use serde_json::json;
use socle_engine::job::{ItemState, Job, JobEvent, JobOrigin, JobState, Progress};
use socle_engine::media_download::{
    LINK_PRIVATE, LINK_UNSUPPORTED, MediaDownload, NETWORK_ERROR, analyze_link, set_working_folder,
};
use socle_engine::queue::Queue;
use socle_engine::registry::Registry;

const TITLE: &str = "A walk by the sea";
const SECONDS: u32 = 3;
const WIDTH: u32 = 640;
const HEIGHT: u32 = 360;

/// A tiny video site on this computer, so that no test needs the network: a page describing its
/// video in JSON-LD, as many sites do, the video itself and its thumbnail.
struct Site {
    address: String,
    state: Arc<Mutex<SiteState>>,
}

#[derive(Default)]
struct SiteState {
    /// The connection breaks halfway through the video, and resuming is refused.
    cut: bool,
    /// The `Range` header of each request for the video.
    video_ranges: Vec<Option<String>>,
    /// Serves the video slowly, so a test can cancel while it downloads or see its progress.
    throttle: bool,
}

struct Pages {
    watch: String,
    audio_page: String,
    video: Vec<u8>,
    audio: Vec<u8>,
    thumbnail: Vec<u8>,
}

impl Site {
    fn start(video: Vec<u8>) -> Self {
        Self::start_site(video, Vec::new(), None)
    }

    /// A site that serves a sound only, with a JSON-LD `AudioObject` describing it.
    fn start_audio(audio: Vec<u8>) -> Self {
        Self::start_site(Vec::new(), audio, None)
    }

    /// A site whose page lists its video in an HTML5 `<video>` tag with a `width` and `height`,
    /// which is how yt-dlp learns the heights a generic site offers (JSON-LD carries one format
    /// only). DL-05 uses it to download a chosen height.
    fn start_html5(video: Vec<u8>, width: u32, height: u32) -> Self {
        Self::start_site(video, Vec::new(), Some((width, height)))
    }

    fn start_site(video: Vec<u8>, audio: Vec<u8>, html5: Option<(u32, u32)>) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        let watch = match html5 {
            Some((width, height)) => html5_page(&address, width, height),
            None => watch_page(&address),
        };
        let pages = Arc::new(Pages {
            watch,
            audio_page: audio_page(&address),
            video,
            audio,
            thumbnail: thumbnail(),
        });
        let state = Arc::new(Mutex::new(SiteState::default()));
        let shared = Arc::clone(&state);
        // Runs until the test process ends.
        thread::spawn(move || {
            for stream in listener.incoming() {
                let (pages, state) = (Arc::clone(&pages), Arc::clone(&shared));
                thread::spawn(move || answer(stream.unwrap(), &pages, &state));
            }
        });
        Self { address, state }
    }

    fn link(&self, path: &str) -> String {
        format!("{}{path}", self.address)
    }
}

fn watch_page(address: &str) -> String {
    let video = json!({
        "@context": "https://schema.org",
        "@type": "VideoObject",
        "name": TITLE,
        "duration": format!("PT{SECONDS}S"),
        "uploadDate": "2026-12-01",
        "thumbnailUrl": format!("{address}/thumbnail.jpg"),
        "contentUrl": format!("{address}/clip.mp4"),
    });
    format!(
        "<!DOCTYPE html><html><head><title>{TITLE}</title>\
         <script type=\"application/ld+json\">{video}</script></head><body></body></html>"
    )
}

/// A page that describes its video with an HTML5 `<video>` tag, whose `source` carries the
/// width and height yt-dlp reads into the format, so a chosen height can be selected.
fn html5_page(address: &str, width: u32, height: u32) -> String {
    format!(
        "<!DOCTYPE html><html><head><title>{TITLE}</title></head><body>\
         <video controls><source src=\"{address}/clip.mp4\" type=\"video/mp4\" \
         width=\"{width}\" height=\"{height}\"></video></body></html>"
    )
}

fn audio_page(address: &str) -> String {
    let audio = json!({
        "@context": "https://schema.org",
        "@type": "AudioObject",
        "name": TITLE,
        "duration": format!("PT{SECONDS}S"),
        "uploadDate": "2026-12-01",
        "contentUrl": format!("{address}/audio.m4a"),
    });
    format!(
        "<!DOCTYPE html><html><head><title>{TITLE}</title>\
         <script type=\"application/ld+json\">{audio}</script></head><body></body></html>"
    )
}

fn answer(stream: TcpStream, pages: &Pages, state: &Mutex<SiteState>) {
    let mut reader = BufReader::new(stream.try_clone().unwrap());
    let mut request = String::new();
    reader.read_line(&mut request).unwrap();
    let mut range = None;
    loop {
        let mut header = String::new();
        if reader.read_line(&mut header).unwrap() == 0 || header.trim().is_empty() {
            break;
        }
        let lowercase = header.to_ascii_lowercase();
        if let Some(value) = lowercase.strip_prefix("range:") {
            range = Some(value.trim().to_owned());
        }
    }
    let mut words = request.split_whitespace();
    let head = words.next() == Some("HEAD");
    let path = words.next().unwrap_or_default();
    let mut stream = stream;
    match path {
        "/watch" => send(&mut stream, head, "text/html", pages.watch.as_bytes()),
        "/audio" => send(&mut stream, head, "text/html", pages.audio_page.as_bytes()),
        "/no-video" => send(
            &mut stream,
            head,
            "text/html",
            b"<html><body>Hello</body></html>",
        ),
        "/thumbnail.jpg" => send(&mut stream, head, "image/jpeg", &pages.thumbnail),
        "/clip.mp4" => send_video(&mut stream, head, &pages.video, range, state),
        "/audio.m4a" => send(&mut stream, head, "audio/mp4", &pages.audio),
        _ => not_found(&mut stream),
    }
}

fn send(stream: &mut TcpStream, head: bool, kind: &str, body: &[u8]) {
    let headers = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    stream.write_all(headers.as_bytes()).unwrap();
    if !head {
        // yt-dlp may close the connection once it has what it needs.
        let _ = stream.write_all(body);
    }
}

fn not_found(stream: &mut TcpStream) {
    let response = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
    stream.write_all(response.as_bytes()).unwrap();
}

/// The whole video, or from the byte a `Range: bytes=<start>-` asks for.
fn send_video(
    stream: &mut TcpStream,
    head: bool,
    video: &[u8],
    range: Option<String>,
    state: &Mutex<SiteState>,
) {
    let (cut, throttle) = {
        let mut state = state.lock().unwrap();
        state.video_ranges.push(range.clone());
        (state.cut, state.throttle)
    };
    let start: Option<usize> = range
        .as_deref()
        .and_then(|range| range.strip_prefix("bytes="))
        .and_then(|range| range.split('-').next())
        .map(|start| start.parse().unwrap());
    match (cut, start) {
        (true, Some(_)) => not_found(stream),
        (true, None) => {
            let headers = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: video/mp4\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nConnection: close\r\n\r\n",
                video.len()
            );
            stream.write_all(headers.as_bytes()).unwrap();
            if !head {
                write_body(stream, &video[..video.len() / 2], throttle);
            }
        }
        (false, Some(start)) => {
            let headers = format!(
                "HTTP/1.1 206 Partial Content\r\nContent-Type: video/mp4\r\nContent-Length: {}\r\nContent-Range: bytes {start}-{}/{}\r\nAccept-Ranges: bytes\r\nConnection: close\r\n\r\n",
                video.len() - start,
                video.len() - 1,
                video.len()
            );
            stream.write_all(headers.as_bytes()).unwrap();
            if !head {
                write_body(stream, &video[start..], throttle);
            }
        }
        (false, None) if throttle => {
            let headers = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: video/mp4\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nConnection: close\r\n\r\n",
                video.len()
            );
            stream.write_all(headers.as_bytes()).unwrap();
            if !head {
                write_body(stream, video, true);
            }
        }
        (false, None) => send(stream, head, "video/mp4", video),
    }
}

/// The video body, in small chunks when `throttle` is set so a test can cancel mid-download or
/// see the download span several progress intervals.
fn write_body(stream: &mut TcpStream, body: &[u8], throttle: bool) {
    if !throttle {
        let _ = stream.write_all(body);
        return;
    }
    for chunk in body.chunks(8192) {
        if stream.write_all(chunk).is_err() {
            return;
        }
        thread::sleep(std::time::Duration::from_millis(40));
    }
}

/// The working folder the tests share, created once and kept for the whole process. The engine
/// holds it in a `OnceLock`, so every test's download writes its pieces there.
fn working_folder() -> &'static Path {
    static FOLDER: OnceLock<tempfile::TempDir> = OnceLock::new();
    FOLDER.get_or_init(|| tempfile::tempdir().unwrap()).path()
}

fn queue(recorder: &Recorder) -> Queue {
    use_fetched_ffmpeg();
    set_working_folder(working_folder().to_path_buf());
    let registry = Registry::new(vec![Box::new(MediaDownload)]).unwrap();
    Queue::new(Arc::new(registry), recorder.sink())
}

async fn download(queue: &Queue, link: &str, folder: &Path) -> Job {
    let job_id = queue
        .submit(
            "media_download",
            JobOrigin::User,
            vec![PathBuf::from(link)],
            json!({}),
            Some(folder.to_path_buf()),
        )
        .await
        .unwrap();
    wait_for_end(queue, &job_id).await
}

/// H.264 and AAC in the ISO container MP4 and MOV share, as a site serves them.
fn video_on_site(scratch: &Path) -> Vec<u8> {
    use_fetched_ffmpeg();
    fs::read(phone_mov(scratch, WIDTH, HEIGHT, 30, SECONDS)).unwrap()
}

/// The same sound only, as an M4A a site serves when its link has no picture.
fn audio_on_site(scratch: &Path) -> Vec<u8> {
    use_fetched_ffmpeg();
    let mov = phone_mov(scratch, WIDTH, HEIGHT, 30, SECONDS);
    let m4a = scratch.join("clip.m4a");
    let stderr = ffmpeg(&[
        "-i",
        mov.to_str().unwrap(),
        "-vn",
        "-c:a",
        "copy",
        m4a.to_str().unwrap(),
    ]);
    assert!(m4a.exists(), "the audio was not made: {stderr}");
    fs::read(&m4a).unwrap()
}

/// What FFmpeg says of an audio file's first sound stream.
struct AudioProbe {
    codec: String,
    bitrate_kbps: Option<u64>,
}

fn probe_audio(path: &Path) -> AudioProbe {
    let stderr = ffmpeg(&["-i", path.to_str().unwrap()]);
    let line = stderr
        .lines()
        .find(|line| line.contains(": Audio: "))
        .unwrap_or_else(|| panic!("no audio stream in {stderr}"));
    let (_, rest) = line.split_once(": Audio: ").unwrap();
    AudioProbe {
        codec: rest.split([' ', ',']).next().unwrap().to_owned(),
        bitrate_kbps: rest
            .split(" kb/s")
            .next()
            .unwrap()
            .rsplit([' ', ','])
            .next()
            .unwrap()
            .parse()
            .ok(),
    }
}

fn thumbnail() -> Vec<u8> {
    let pixels = vec![128; (WIDTH * HEIGHT * 3) as usize];
    let mut jpeg = Vec::new();
    JpegEncoder::new_with_quality(&mut jpeg, 80)
        .write_image(&pixels, WIDTH, HEIGHT, ExtendedColorType::Rgb8)
        .unwrap();
    jpeg
}

#[tokio::test]
async fn a_supported_link_shows_title_duration_and_thumbnail_then_downloads_an_mp4_up_to_1080p() {
    let scratch = tempfile::tempdir().unwrap();
    let video = video_on_site(scratch.path());
    let site = Site::start(video.clone());
    // Served in small chunks, so the download spans several progress intervals: from a local server
    // at full speed it could end inside the first one and send only 0%.
    site.state.lock().unwrap().throttle = true;
    let link = site.link("/watch");

    let info = analyze_link(&link, &scratch.path().join("temporary"))
        .await
        .unwrap();
    assert_eq!(info.title, TITLE);
    assert_eq!(info.duration_seconds, Some(f64::from(SECONDS)));
    assert_eq!(info.site, site.address.trim_start_matches("http://"));
    assert!(info.has_video);
    let thumbnail = info.thumbnail.unwrap();
    assert!(
        thumbnail.starts_with("data:image/jpeg;base64,"),
        "{thumbnail:.40}"
    );

    let downloads = tempfile::tempdir().unwrap();
    let recorder = Recorder::default();
    let job = download(&queue(&recorder), &link, downloads.path()).await;

    assert_eq!(job.state, JobState::Done, "{:?}", job.items[0].state);
    let output = &job.items[0].outputs[0].path;
    assert_eq!(output, &downloads.path().join(format!("{TITLE}.mp4")));
    assert_eq!(fs::read(output).unwrap(), video);
    let probed = probe(output);
    assert_eq!(probed.video, ["h264"]);
    assert_eq!(probed.audio, ["aac"]);
    assert_eq!(probed.height, HEIGHT);
    assert_eq!(files_in(downloads.path()), [format!("{TITLE}.mp4")]);
    let progress: Vec<Progress> = recorder
        .events()
        .into_iter()
        .filter_map(|(_, event)| match event {
            JobEvent::Progress(progress) => Some(progress),
            _ => None,
        })
        .flat_map(|progress| progress.items)
        .map(|item| item.progress)
        .collect();
    // Progress moves past 0 while the file downloads, or reaches the finishing step. No progress is
    // sent after an item's final state (ARCHITECTURE §5.3); `JobState::Done` above is what says it
    // finished.
    assert!(
        progress.iter().any(|step| match step {
            Progress::Percent(percent) | Progress::Downloading { percent, .. } => *percent > 0,
            Progress::Finishing => true,
            Progress::Unknown => false,
        }),
        "{progress:?}"
    );
    let percents: Vec<u8> = progress
        .iter()
        .filter_map(|step| match step {
            Progress::Percent(percent) | Progress::Downloading { percent, .. } => Some(*percent),
            Progress::Unknown | Progress::Finishing => None,
        })
        .collect();
    assert!(
        percents.windows(2).all(|pair| pair[0] <= pair[1]),
        "{percents:?}"
    );

    // A second download of the same link never replaces the first.
    let again = download(&queue(&recorder), &link, downloads.path()).await;
    assert_eq!(
        again.items[0].outputs[0].path,
        downloads.path().join(format!("{TITLE} (2).mp4"))
    );
}

#[tokio::test]
async fn a_chosen_height_downloads_that_height_as_mp4() {
    let scratch = tempfile::tempdir().unwrap();
    let video = fs::read(phone_mov(scratch.path(), 1280, 720, 30, SECONDS)).unwrap();
    let site = Site::start_html5(video, 1280, 720);
    let downloads = tempfile::tempdir().unwrap();
    let queue = queue(&Recorder::default());

    let job_id = queue
        .submit(
            "media_download",
            JobOrigin::User,
            vec![PathBuf::from(site.link("/watch"))],
            json!({ "quality": "720" }),
            Some(downloads.path().to_path_buf()),
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Done, "{:?}", job.items[0].state);
    let output = &job.items[0].outputs[0].path;
    // yt-dlp's HTML5 extractor numbers a lone entry's title (`A walk by the sea (1).mp4`),
    // so the name is not asserted; what matters is that it is an MP4 at the chosen height.
    assert!(output.to_string_lossy().ends_with(".mp4"), "{output:?}");
    assert_eq!(files_in(downloads.path()).len(), 1, "{output:?}");
    let probed = probe(output);
    assert_eq!(probed.height, 720);
    assert_eq!(probed.video, ["h264"]);
    assert_eq!(probed.audio, ["aac"]);
}

#[tokio::test]
async fn a_cut_download_resumes_on_retry() {
    let scratch = tempfile::tempdir().unwrap();
    let video = video_on_site(scratch.path());
    let site = Site::start(video.clone());
    site.state.lock().unwrap().cut = true;
    let downloads = tempfile::tempdir().unwrap();
    let queue = queue(&Recorder::default());

    let cut = download(&queue, &site.link("/watch"), downloads.path()).await;
    assert_eq!(cut.state, JobState::Failed);
    // The pieces stay in the working folder, never in the destination (DL-09).
    assert_eq!(
        files_in(downloads.path()),
        Vec::<String>::new(),
        "unfinished pieces belong in the working folder"
    );
    assert!(
        !files_in(working_folder()).is_empty(),
        "the cut download keeps its pieces to resume"
    );

    site.state.lock().unwrap().cut = false;
    let failed = vec![cut.items[0].path.clone()];
    let retry_id = queue
        .retry(&cut.id, &failed, JobOrigin::User)
        .await
        .unwrap();
    let resumed = wait_for_end(&queue, &retry_id).await;

    assert_eq!(
        resumed.state,
        JobState::Done,
        "{:?}",
        resumed.items[0].state
    );
    assert_eq!(fs::read(&resumed.items[0].outputs[0].path).unwrap(), video);
    assert_eq!(files_in(downloads.path()), [format!("{TITLE}.mp4")]);
    let last_range = site.state.lock().unwrap().video_ranges.last().cloned();
    let start: usize = last_range
        .flatten()
        .and_then(|range| {
            range
                .strip_prefix("bytes=")?
                .split('-')
                .next()?
                .parse()
                .ok()
        })
        .unwrap_or_default();
    assert!(
        start > 0,
        "the retry downloaded the video again from its start"
    );
}

#[tokio::test]
async fn a_cancelled_download_removes_its_pieces_and_leaves_the_destination_clean() {
    let scratch = tempfile::tempdir().unwrap();
    let video = video_on_site(scratch.path());
    let site = Site::start(video);
    site.state.lock().unwrap().throttle = true;
    let downloads = tempfile::tempdir().unwrap();
    let recorder = Recorder::default();
    let queue = queue(&recorder);

    let job_id = queue
        .submit(
            "media_download",
            JobOrigin::User,
            vec![PathBuf::from(site.link("/watch"))],
            json!({}),
            Some(downloads.path().to_path_buf()),
        )
        .await
        .unwrap();

    // Wait until the download reports progress, so it has started writing its pieces.
    let started = std::time::Instant::now();
    loop {
        let reported = recorder
            .events()
            .iter()
            .any(|(_, event)| matches!(event, JobEvent::Progress(_)));
        if reported {
            break;
        }
        assert!(
            started.elapsed() < std::time::Duration::from_secs(120),
            "the download never reported progress"
        );
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }

    queue.cancel(&job_id).unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Cancelled);
    assert_eq!(job.items[0].state, ItemState::Cancelled);
    // The finished file and the pieces never appear in the destination (DL-09).
    assert_eq!(files_in(downloads.path()), Vec::<String>::new());
}

#[tokio::test]
async fn an_unsupported_or_private_link_gives_a_plain_message() {
    use_fetched_ffmpeg();
    let scratch = tempfile::tempdir().unwrap();
    let site = Site::start(Vec::new());
    let temporary = scratch.path().join("temporary");
    let code = async |link: &str| analyze_link(link, &temporary).await.unwrap_err().code;

    assert_eq!(code(&site.link("/no-video")).await, LINK_UNSUPPORTED);
    assert_eq!(code("file:///C:/Windows/win.ini").await, LINK_UNSUPPORTED);
    assert_eq!(code(&site.link("/removed")).await, LINK_PRIVATE);

    let closed = TcpListener::bind("127.0.0.1:0").unwrap();
    let closed_link = format!("http://{}/watch", closed.local_addr().unwrap());
    drop(closed);
    assert_eq!(code(&closed_link).await, NETWORK_ERROR);

    // A download fails the same way, with the code on its item.
    let downloads = tempfile::tempdir().unwrap();
    let job = download(
        &queue(&Recorder::default()),
        &site.link("/removed"),
        downloads.path(),
    )
    .await;
    match &job.items[0].state {
        ItemState::Failed { error } => assert_eq!(error.code, LINK_PRIVATE),
        other => panic!("the download did not fail: {other:?}"),
    }
}

#[tokio::test]
async fn audio_only_saves_the_sound_as_an_mp3_at_192_kbps() {
    let scratch = tempfile::tempdir().unwrap();
    let video = video_on_site(scratch.path());
    let site = Site::start(video);
    let downloads = tempfile::tempdir().unwrap();
    let queue = queue(&Recorder::default());

    let job_id = queue
        .submit(
            "media_download",
            JobOrigin::User,
            vec![PathBuf::from(site.link("/watch"))],
            json!({ "quality": "audio-only" }),
            Some(downloads.path().to_path_buf()),
        )
        .await
        .unwrap();
    let job = wait_for_end(&queue, &job_id).await;

    assert_eq!(job.state, JobState::Done, "{:?}", job.items[0].state);
    let output = &job.items[0].outputs[0].path;
    assert_eq!(output, &downloads.path().join(format!("{TITLE}.mp3")));
    assert_eq!(files_in(downloads.path()), [format!("{TITLE}.mp3")]);
    let probed = probe_audio(output);
    assert_eq!(probed.codec, "mp3");
    let bitrate = probed.bitrate_kbps.expect("no bitrate reported");
    assert!(
        (180..=200).contains(&bitrate),
        "bitrate is {bitrate} kb/s, not around 192"
    );
}

#[tokio::test]
async fn a_link_without_video_offers_only_audio_only() {
    let scratch = tempfile::tempdir().unwrap();
    let audio = audio_on_site(scratch.path());
    let site = Site::start_audio(audio);
    let info = analyze_link(&site.link("/audio"), &scratch.path().join("temporary"))
        .await
        .unwrap();

    assert!(!info.has_video);
    assert_eq!(info.qualities.len(), 1);
    let quality = &info.qualities[0];
    assert_eq!(quality.id, "audio-only");
    assert_eq!(quality.height, None);
    assert_eq!(quality.format, "mp3");
}
