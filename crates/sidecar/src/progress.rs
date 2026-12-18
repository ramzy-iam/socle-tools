use serde::Deserialize;

/// What yt-dlp prints at each step of a download, one JSON object per line after
/// [`YT_DLP_PROGRESS_PREFIX`]: the fields of its progress that give a percentage, its speed and
/// the seconds left.
pub(crate) const YT_DLP_PROGRESS_TEMPLATE: &str = "download:socle-progress %(progress.{status,downloaded_bytes,total_bytes,total_bytes_estimate,speed,eta})j";
pub(crate) const YT_DLP_PROGRESS_PREFIX: &str = "socle-progress ";
/// What yt-dlp prints when it starts putting the pieces together (merge, remux, convert), one
/// JSON object per line after [`YT_DLP_POSTPROCESS_PREFIX`].
pub(crate) const YT_DLP_POSTPROCESS_TEMPLATE: &str =
    "postprocess:socle-postprocess %(progress.{status})j";
pub(crate) const YT_DLP_POSTPROCESS_PREFIX: &str = "socle-postprocess ";
/// The expected total of the download, printed once by yt-dlp before it starts
/// (`--print before_dl:`), after [`YT_DLP_TOTAL_PREFIX`]. The engine builds the `--print` value
/// from this same constant, so the two cannot drift apart.
pub const YT_DLP_TOTAL_PREFIX: &str = "socle-total ";

/// What one step of a tool means to the interface (ARCHITECTURE §6.1): a percentage from 0 to
/// 99, optionally the speed and the seconds left of a download, or `percent: None` while the
/// pieces are being put together.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Step {
    pub percent: Option<u8>,
    pub speed_bps: Option<u64>,
    pub eta_seconds: Option<u64>,
}

impl Step {
    /// A step that only carries a percentage, as FFmpeg reports.
    pub fn percent(percent: u8) -> Self {
        Self {
            percent: Some(percent),
            speed_bps: None,
            eta_seconds: None,
        }
    }
}

/// True for a line yt-dlp printed for the reader — progress, the total, or postprocessing — so
/// that it is kept out of what the tool printed.
pub(crate) fn is_yt_dlp_line(line: &str) -> bool {
    line.starts_with(YT_DLP_PROGRESS_PREFIX)
        || line.starts_with(YT_DLP_TOTAL_PREFIX)
        || line.starts_with(YT_DLP_POSTPROCESS_PREFIX)
}

/// Turns FFmpeg's output into a percentage (ARCHITECTURE §6.1). The total duration comes from
/// FFmpeg's own analysis of the input on standard error (`  Duration: 00:01:02.50, ...`); the
/// position comes from `-progress pipe:1` on standard output, a block of `key=value` lines that
/// ends with `progress=continue`, or `progress=end` once the output is complete.
#[derive(Debug, Default)]
pub(crate) struct FfmpegProgress {
    total_us: Option<u64>,
    position_us: u64,
}

impl FfmpegProgress {
    /// The first `Duration` is the first input's, the one being converted.
    pub(crate) fn read_stderr(&mut self, line: &str) {
        if self.total_us.is_some() {
            return;
        }
        let Some(rest) = line.trim_start().strip_prefix("Duration: ") else {
            return;
        };
        let duration = rest.split(',').next().unwrap_or_default();
        self.total_us = parse_duration_us(duration).filter(|total| *total > 0);
    }

    /// Returns the percentage at the end of each block: at most 99 until FFmpeg says it has
    /// finished, so that 100 means the output is complete.
    pub(crate) fn read_stdout(&mut self, line: &str) -> Option<u8> {
        let (key, value) = line.trim().split_once('=')?;
        match key {
            // Both are in microseconds: `out_time_ms` is misnamed in FFmpeg and kept for
            // compatibility; `out_time_us` replaces it in recent versions.
            "out_time_us" | "out_time_ms" => {
                if let Ok(position) = value.parse::<i64>() {
                    self.position_us = u64::try_from(position).unwrap_or(0);
                }
                None
            }
            "progress" if value == "end" => Some(100),
            "progress" => self.percent(),
            _ => None,
        }
    }

    fn percent(&self) -> Option<u8> {
        let total = self.total_us?;
        let percent = self.position_us.saturating_mul(100) / total;
        Some(u8::try_from(percent.min(99)).unwrap_or(99))
    }
}

/// The duration in seconds from FFmpeg's `Duration: HH:MM:SS.ss, ...` line, or `None` when it
/// cannot tell (`N/A`) or the line is not a duration. A duration probe uses this to compute a
/// bitrate before encoding.
pub(crate) fn duration_seconds(line: &str) -> Option<f64> {
    let rest = line.trim_start().strip_prefix("Duration: ")?;
    let duration = rest.split(',').next().unwrap_or_default();
    parse_duration_us(duration).map(|us| us as f64 / 1_000_000.0)
}

/// `HH:MM:SS.ss`; `N/A` (a stream with no known duration) gives `None`.
fn parse_duration_us(duration: &str) -> Option<u64> {
    let mut parts = duration.trim().split(':');
    let hours: u64 = parts.next()?.parse().ok()?;
    let minutes: u64 = parts.next()?.parse().ok()?;
    let seconds: f64 = parts.next()?.parse().ok()?;
    if parts.next().is_some() || !seconds.is_finite() || seconds < 0.0 {
        return None;
    }
    let whole_us = (hours * 3600 + minutes * 60) * 1_000_000;
    // Rounded to the microsecond: FFmpeg prints two decimals.
    Some(whole_us + (seconds * 1_000_000.0).round() as u64)
}

/// Turns yt-dlp's lines into one honest bar for the whole download (ARCHITECTURE §6.1). The
/// expected total is printed once before the download (`--print before_dl:`), so a video and its
/// sound share one bar: the bytes of the finished files plus the bytes of the current one, over
/// the total, which never falls back. Without a printed total the percentage stays as it was:
/// the finished files counted with the current one, capped at 99 until yt-dlp has finished.
#[derive(Debug, Default)]
pub(crate) struct YtDlpProgress {
    finished_bytes: f64,
    /// The size of the whole download (picture and sound), printed before it starts.
    expected_total: Option<f64>,
}

#[derive(Deserialize)]
struct YtDlpStep {
    status: String,
    downloaded_bytes: Option<f64>,
    total_bytes: Option<f64>,
    total_bytes_estimate: Option<f64>,
    speed: Option<f64>,
    eta: Option<f64>,
}

#[derive(Deserialize)]
struct YtDlpPostprocess {
    status: String,
}

impl YtDlpProgress {
    /// `None` for a line that is not yt-dlp's own, a finished file, the total, or a step that
    /// gives no size.
    pub(crate) fn read(&mut self, line: &str) -> Option<Step> {
        if let Some(value) = line.strip_prefix(YT_DLP_TOTAL_PREFIX) {
            self.read_total(value);
            return None;
        }
        if let Some(json) = line.strip_prefix(YT_DLP_POSTPROCESS_PREFIX) {
            let step: YtDlpPostprocess = serde_json::from_str(json).ok()?;
            // Any postprocessing step — merge, remux, convert to MP3 — means the pieces are
            // being put together; the percentage is no longer known.
            if step.status == "started" {
                return Some(Step {
                    percent: None,
                    speed_bps: None,
                    eta_seconds: None,
                });
            }
            return None;
        }
        let json = line.strip_prefix(YT_DLP_PROGRESS_PREFIX)?;
        let step: YtDlpStep = serde_json::from_str(json).ok()?;
        let downloaded = step.downloaded_bytes.unwrap_or(0.0);
        let total = step.total_bytes.or(step.total_bytes_estimate);
        if step.status == "finished" {
            self.finished_bytes += total.unwrap_or(downloaded);
            return None;
        }
        let percent = match self.expected_total {
            Some(expected) if expected > 0.0 => {
                (self.finished_bytes + downloaded) * 100.0 / expected
            }
            _ => {
                let total = total.filter(|total| *total > 0.0)?;
                (self.finished_bytes + downloaded) * 100.0 / (self.finished_bytes + total)
            }
        };
        Some(Step {
            percent: Some(percent.clamp(0.0, 99.0) as u8),
            speed_bps: speed_bps(step.speed),
            eta_seconds: eta_seconds(step.eta),
        })
    }

    /// Reads the `--print before_dl:` line: `NA` (no total known) or a JSON number of bytes.
    fn read_total(&mut self, value: &str) {
        if let Ok(total) = value.parse::<f64>()
            && total.is_finite()
            && total > 0.0
        {
            self.expected_total = Some(total);
        }
    }
}

/// The speed yt-dlp reported, in whole bytes per second; unknown or zero gives `None`.
fn speed_bps(speed: Option<f64>) -> Option<u64> {
    speed
        .filter(|speed| speed.is_finite() && *speed > 0.0)
        .map(|speed| speed.round() as u64)
}

/// The seconds left yt-dlp reported, rounded; unknown gives `None`.
fn eta_seconds(eta: Option<f64>) -> Option<u64> {
    eta.filter(|eta| eta.is_finite() && *eta >= 0.0)
        .map(|eta| eta.round() as u64)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read_fixture(stderr: &str, stdout: &str) -> Vec<u8> {
        let mut progress = FfmpegProgress::default();
        stderr.lines().for_each(|line| progress.read_stderr(line));
        stdout
            .lines()
            .filter_map(|line| progress.read_stdout(line))
            .collect()
    }

    #[test]
    fn recorded_ffmpeg_output_reports_0_to_100_percent() {
        let stderr = include_str!("../../../fixtures/sidecar/ffmpeg-stderr.txt");
        let stdout = include_str!("../../../fixtures/sidecar/ffmpeg-progress.txt");
        let percents = read_fixture(stderr, stdout);
        assert_eq!(percents.first(), Some(&0));
        assert_eq!(percents.last(), Some(&100));
        assert!(percents.windows(2).all(|pair| pair[0] <= pair[1]));
        assert!(percents.iter().any(|percent| (1..100).contains(percent)));
    }

    #[test]
    fn the_duration_is_read_from_the_input_analysis() {
        assert_eq!(parse_duration_us("00:01:02.50"), Some(62_500_000));
        assert_eq!(parse_duration_us("01:00:00.00"), Some(3_600_000_000));
        assert_eq!(parse_duration_us("N/A"), None);
    }

    #[test]
    fn without_a_duration_only_the_end_is_reported() {
        let percents = read_fixture(
            "  Duration: N/A, bitrate: N/A\n",
            "out_time_us=500000\nprogress=continue\nprogress=end\n",
        );
        assert_eq!(percents, [100]);
    }

    #[test]
    fn a_negative_or_unknown_position_counts_as_the_start() {
        let percents = read_fixture(
            "  Duration: 00:00:10.00, start: 0.000000, bitrate: 1000 kb/s\n",
            "out_time_us=-23220\nprogress=continue\nout_time_us=N/A\nprogress=continue\n",
        );
        assert_eq!(percents, [0, 0]);
    }

    #[test]
    fn the_percentage_stays_below_100_until_the_end() {
        let percents = read_fixture(
            "  Duration: 00:00:01.00, start: 0.000000, bitrate: 1000 kb/s\n",
            "out_time_us=1200000\nprogress=continue\nprogress=end\n",
        );
        assert_eq!(percents, [99, 100]);
    }

    fn yt_dlp_percents(fixture: &str) -> Vec<u8> {
        let mut progress = YtDlpProgress::default();
        fixture
            .lines()
            .filter_map(|line| progress.read(line))
            .filter_map(|step| step.percent)
            .collect()
    }

    #[test]
    fn recorded_yt_dlp_output_reports_a_percentage_that_only_grows_to_99() {
        let percents = yt_dlp_percents(include_str!(
            "../../../fixtures/sidecar/yt-dlp-progress.txt"
        ));

        assert_eq!(percents.first(), Some(&0));
        assert_eq!(percents.iter().max(), Some(&99));
        assert!(percents.iter().any(|percent| (1..99).contains(percent)));
        let video_end = percents.iter().position(|percent| *percent == 99).unwrap();
        assert!(
            percents[video_end..].iter().all(|percent| *percent >= 87),
            "the sound does not start again from 0: {percents:?}"
        );
    }

    #[test]
    fn with_the_total_printed_one_bar_covers_the_picture_and_the_sound_and_never_goes_back() {
        let percents = yt_dlp_percents(include_str!(
            "../../../fixtures/sidecar/yt-dlp-progress-with-total.txt"
        ));

        assert_eq!(percents.first(), Some(&0));
        assert_eq!(percents.iter().max(), Some(&99));
        assert!(
            percents.windows(2).all(|pair| pair[0] <= pair[1]),
            "{percents:?}"
        );
        // The picture is 58 % of the total: the sound continues from there rather than starting
        // again at 0.
        let video_end = percents.iter().position(|percent| *percent >= 58).unwrap();
        assert!(
            percents[video_end..].iter().all(|percent| *percent >= 58),
            "the sound does not start again from 0: {percents:?}"
        );
    }

    #[test]
    fn speed_and_time_left_are_read_and_finishing_is_reported() {
        let mut progress = YtDlpProgress::default();
        let steps: Vec<Step> =
            include_str!("../../../fixtures/sidecar/yt-dlp-progress-with-total.txt")
                .lines()
                .filter_map(|line| progress.read(line))
                .collect();

        let first = steps.first().unwrap();
        assert_eq!(first.percent, Some(0));
        assert_eq!(first.speed_bps, Some(686_975));
        assert_eq!(first.eta_seconds, Some(0));

        let finishing = steps.iter().find(|step| step.percent.is_none()).unwrap();
        assert!(finishing.speed_bps.is_none());
        assert!(finishing.eta_seconds.is_none());
    }

    #[test]
    fn other_lines_and_steps_without_a_size_give_nothing() {
        let mut progress = YtDlpProgress::default();
        assert_eq!(progress.read("socle-title \"A walk\""), None);
        assert_eq!(
            progress.read(r#"socle-progress {"status": "downloading", "downloaded_bytes": 10}"#),
            None
        );
        assert_eq!(progress.read("socle-progress not json"), None);
        assert_eq!(progress.read("socle-total NA"), None);
    }
}
