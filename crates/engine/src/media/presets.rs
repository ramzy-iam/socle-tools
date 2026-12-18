use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::CROP_EVEN;

/// A ready-made compression recipe for what the video is for (ARCHITECTURE §8).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum VideoPreset {
    /// For a message: quality-based, up to 720p.
    #[default]
    Message,
    /// For an email: two passes aiming at 18 MB.
    Email,
    /// A size the user types: two passes aiming at it, best effort.
    Size,
    /// Lighter while keeping the picture's resolution.
    Lighter,
}

/// The shortest video bitrate that still looks watchable at 720p, in bits per second: a
/// size-targeting preset whose computed bitrate falls below it is refused (email) or floors at it
/// (size), so the user trims the video first or picks Lighter, same resolution.
pub const FLOOR_BITRATE: u32 = 150_000;

/// Decimal megabytes, as messaging and mail services count file sizes: once an email encodes a
/// 18 MB file (about +37 %) it stays under Gmail's 25 MB, the lowest common limit (Outlook takes
/// 34 MB).
const EMAIL_TARGET_BYTES: u64 = 18_000_000;

/// Two passes target the video at 97 % of the size, leaving the rest for the sound and the
/// container's own overhead.
const TARGET_MARGIN: f64 = 0.97;

/// "Up to 720p": crop odd sizes to even, then cap the shorter side at 720 without enlarging.
/// `-2` asks FFmpeg for the other side, keeping the proportions and an even size. The commas in
/// the `if` are written `\,` so the filter graph does not read them as filter separators.
const CAP_720P: &str = "crop=trunc(iw/2)*2:trunc(ih/2)*2,scale=if(gte(iw\\,ih)\\,-2\\,min(iw\\,720)):if(gte(iw\\,ih)\\,min(ih\\,720)\\,-2)";

impl VideoPreset {
    /// The size the result must stay under, in bytes, for a preset that targets a size; `None`
    /// for the quality-based presets (message, lighter). `size` reads the user's `size_mb`.
    pub fn target_bytes(self, size_mb: u32) -> Option<u64> {
        match self {
            Self::Email => Some(EMAIL_TARGET_BYTES),
            Self::Size => Some(u64::from(size_mb) * 1_000_000),
            Self::Message | Self::Lighter => None,
        }
    }

    /// Whether the shorter side is capped at 720 ("up to 720p"); Lighter keeps the picture's size.
    pub fn caps_720p(self) -> bool {
        !matches!(self, Self::Lighter)
    }

    /// The `-vf` value: crop to even, then cap the shorter side at 720 for the "up to 720p"
    /// presets, never enlarging.
    pub fn filter(self) -> &'static str {
        if self.caps_720p() {
            CAP_720P
        } else {
            CROP_EVEN
        }
    }

    /// The AAC bitrate in bits per second.
    pub fn audio_bps(self) -> u32 {
        match self {
            Self::Message | Self::Lighter => 128_000,
            Self::Email | Self::Size => 96_000,
        }
    }

    /// The AAC arguments: native AAC at the preset's bitrate.
    pub fn audio_arguments(self) -> Vec<String> {
        vec![
            "-c:a".to_owned(),
            "aac".to_owned(),
            "-b:a".to_owned(),
            format!("{}k", self.audio_bps() / 1000),
        ]
    }

    /// The video codec and rate-control arguments: CRF 28 for the quality-based presets, or the
    /// computed `video_bitrate` (bits per second) for the two-pass presets, which the former
    /// ignore.
    pub fn video_arguments(self, video_bitrate: u32) -> Vec<String> {
        let mut arguments = vec![
            "-c:v".to_owned(),
            "libx264".to_owned(),
            "-preset".to_owned(),
            "medium".to_owned(),
        ];
        match self {
            Self::Message | Self::Lighter => {
                arguments.extend(["-crf".to_owned(), "28".to_owned()]);
            }
            Self::Email | Self::Size => {
                arguments.push("-b:v".to_owned());
                arguments.push(video_bitrate.to_string());
            }
        }
        arguments
    }
}

/// The video bitrate for a size-targeting preset, in bits per second: the target size minus the
/// sound, spread over the duration, with a margin for the container's overhead.
pub fn target_video_bitrate(target_bytes: u64, duration_seconds: f64, audio_bps: u32) -> i64 {
    let bits = target_bytes as f64 * 8.0 * TARGET_MARGIN;
    let per_second = bits / duration_seconds.max(0.001);
    (per_second - f64::from(audio_bps)).round() as i64
}

/// The bitrate a size-targeting preset encodes at, in bits per second, or `None` when the preset
/// refuses a computed bitrate that has fallen under the watchable floor (email). `size` is best
/// effort: it floors at [`FLOOR_BITRATE`], so the result may be larger than asked.
pub fn size_bitrate(preset: VideoPreset, target_bytes: u64, duration_seconds: f64) -> Option<u32> {
    let bitrate = target_video_bitrate(target_bytes, duration_seconds, preset.audio_bps());
    if bitrate >= i64::from(FLOOR_BITRATE) {
        return Some(u32::try_from(bitrate).unwrap_or(u32::MAX));
    }
    match preset {
        VideoPreset::Size => Some(FLOOR_BITRATE),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn strings(arguments: &[&str]) -> Vec<String> {
        arguments
            .iter()
            .map(|argument| (*argument).to_owned())
            .collect()
    }

    #[test]
    fn message_is_crf_28_at_720p_with_aac_128k() {
        assert_eq!(VideoPreset::Message.target_bytes(10), None);
        assert!(VideoPreset::Message.caps_720p());
        assert_eq!(VideoPreset::Message.audio_bps(), 128_000);
        assert_eq!(
            VideoPreset::Message.audio_arguments(),
            strings(&["-c:a", "aac", "-b:a", "128k"])
        );
        assert!(VideoPreset::Message.filter().contains("min(iw\\,720)"));
        assert_eq!(
            VideoPreset::Message.video_arguments(0),
            strings(&["-c:v", "libx264", "-preset", "medium", "-crf", "28"])
        );
    }

    #[test]
    fn email_targets_18_mb_in_two_passes_with_aac_96k() {
        assert_eq!(VideoPreset::Email.target_bytes(10), Some(18_000_000));
        assert!(VideoPreset::Email.caps_720p());
        assert_eq!(VideoPreset::Email.audio_bps(), 96_000);
        assert_eq!(
            VideoPreset::Email.audio_arguments(),
            strings(&["-c:a", "aac", "-b:a", "96k"])
        );
        assert_eq!(
            VideoPreset::Email.video_arguments(2_000_000),
            strings(&["-c:v", "libx264", "-preset", "medium", "-b:v", "2000000"])
        );
    }

    #[test]
    fn size_targets_the_typed_megabytes_in_two_passes_with_aac_96k() {
        assert_eq!(VideoPreset::Size.target_bytes(25), Some(25_000_000));
        assert_eq!(VideoPreset::Size.target_bytes(10), Some(10_000_000));
        assert!(VideoPreset::Size.caps_720p());
        assert_eq!(VideoPreset::Size.audio_bps(), 96_000);
        assert_eq!(
            VideoPreset::Size.audio_arguments(),
            strings(&["-c:a", "aac", "-b:a", "96k"])
        );
        assert_eq!(
            VideoPreset::Size.video_arguments(2_000_000),
            strings(&["-c:v", "libx264", "-preset", "medium", "-b:v", "2000000"])
        );
    }

    #[test]
    fn lighter_keeps_the_resolution_at_crf_28_with_aac_128k() {
        assert_eq!(VideoPreset::Lighter.target_bytes(10), None);
        assert!(!VideoPreset::Lighter.caps_720p());
        assert_eq!(VideoPreset::Lighter.audio_bps(), 128_000);
        assert_eq!(
            VideoPreset::Lighter.audio_arguments(),
            strings(&["-c:a", "aac", "-b:a", "128k"])
        );
        assert_eq!(VideoPreset::Lighter.filter(), CROP_EVEN);
        assert!(!VideoPreset::Lighter.filter().contains("scale"));
        assert_eq!(
            VideoPreset::Lighter.video_arguments(0),
            strings(&["-c:v", "libx264", "-preset", "medium", "-crf", "28"])
        );
    }

    #[test]
    fn the_video_bitrate_is_the_target_minus_sound_spread_over_the_duration() {
        // 10 MB over 100 seconds at 96 kb/s sound: (10_000_000 * 8 * 0.97) / 100 - 96_000.
        let bitrate = target_video_bitrate(10_000_000, 100.0, 96_000);
        assert_eq!(bitrate, 680_000);
        // A very long video yields a bitrate below the watchable floor.
        assert!(target_video_bitrate(10_000_000, 600.0, 96_000) < i64::from(FLOOR_BITRATE));
    }

    #[test]
    fn size_is_best_effort_and_email_refuses_below_the_floor() {
        // A short video: the computed bitrate stays above the floor and is used as is.
        assert_eq!(
            size_bitrate(VideoPreset::Size, 10_000_000, 100.0),
            Some(680_000)
        );
        // A video too long for the size: size floors at the watchable bitrate, email refuses.
        assert_eq!(
            size_bitrate(VideoPreset::Size, 10_000_000, 600.0),
            Some(FLOOR_BITRATE)
        );
        assert_eq!(size_bitrate(VideoPreset::Email, 18_000_000, 600.0), None);
    }
}
