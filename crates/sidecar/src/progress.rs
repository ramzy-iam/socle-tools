use serde::Deserialize;

/// What yt-dlp prints at each step of a download, one JSON object per line after
/// [`YT_DLP_PROGRESS_PREFIX`]: the fields of its progress that give a percentage.
pub(crate) const YT_DLP_PROGRESS_TEMPLATE: &str = "download:socle-progress %(progress.{status,downloaded_bytes,total_bytes,total_bytes_estimate})j";
pub(crate) const YT_DLP_PROGRESS_PREFIX: &str = "socle-progress ";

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

/// Turns yt-dlp's progress lines into a percentage of every file it downloads. A video and its
/// sound come as two downloads one after the other, each from 0 to its size; the sizes of the
/// finished ones are counted with the current one, so the percentage never falls back when the
/// sound starts. The total of a later file is not known in advance: the percentage stays at 99
/// until yt-dlp has finished.
#[derive(Debug, Default)]
pub(crate) struct YtDlpProgress {
    finished_bytes: f64,
}

#[derive(Deserialize)]
struct YtDlpStep {
    status: String,
    downloaded_bytes: Option<f64>,
    total_bytes: Option<f64>,
    total_bytes_estimate: Option<f64>,
}

impl YtDlpProgress {
    /// `None` for a line that is not a progress line, or a step that gives no size.
    pub(crate) fn read(&mut self, line: &str) -> Option<u8> {
        let json = line.strip_prefix(YT_DLP_PROGRESS_PREFIX)?;
        let step: YtDlpStep = serde_json::from_str(json).ok()?;
        let downloaded = step.downloaded_bytes.unwrap_or(0.0);
        let total = step.total_bytes.or(step.total_bytes_estimate);
        if step.status == "finished" {
            self.finished_bytes += total.unwrap_or(downloaded);
            return None;
        }
        let total = total.filter(|total| *total > 0.0)?;
        let percent = (self.finished_bytes + downloaded) * 100.0 / (self.finished_bytes + total);
        Some(percent.clamp(0.0, 99.0) as u8)
    }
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

    #[test]
    fn recorded_yt_dlp_output_reports_a_percentage_that_only_grows_to_99() {
        let mut progress = YtDlpProgress::default();
        let percents: Vec<u8> = include_str!("../../../fixtures/sidecar/yt-dlp-progress.txt")
            .lines()
            .filter_map(|line| progress.read(line))
            .collect();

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
    fn other_lines_and_steps_without_a_size_give_nothing() {
        let mut progress = YtDlpProgress::default();
        assert_eq!(progress.read("socle-title \"A walk\""), None);
        assert_eq!(
            progress.read(r#"socle-progress {"status": "downloading", "downloaded_bytes": 10}"#),
            None
        );
        assert_eq!(progress.read("socle-progress not json"), None);
    }
}
