use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::CROP_EVEN;

/// A ready-made compression recipe for where the video will be sent (ARCHITECTURE §8).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema, TS)]
#[serde(rename_all = "lowercase")]
pub enum VideoPreset {
    #[default]
    WhatsApp,
    Discord,
    Email,
    Smaller,
}

/// The shortest video bitrate that still looks watchable at 720p, in bits per second: a
/// size-targeting preset whose computed bitrate falls below it is refused, so the user trims the
/// video first or picks Smaller.
pub const FLOOR_BITRATE: u32 = 150_000;

/// Decimal megabytes, as messaging apps count file sizes.
const DISCORD_TARGET_BYTES: u64 = 10_000_000;
const EMAIL_TARGET_BYTES: u64 = 20_000_000;

/// Two passes target the video at 97 % of the size, leaving the rest for the sound and the
/// container's own overhead.
const TARGET_MARGIN: f64 = 0.97;

/// "Up to 720p": crop odd sizes to even, then cap the shorter side at 720 without enlarging.
/// `-2` asks FFmpeg for the other side, keeping the proportions and an even size. The commas in
/// the `if` are written `\,` so the filter graph does not read them as filter separators.
const CAP_720P: &str = "crop=trunc(iw/2)*2:trunc(ih/2)*2,scale=if(gte(iw\\,ih)\\,-2\\,min(iw\\,720)):if(gte(iw\\,ih)\\,min(ih\\,720)\\,-2)";

impl VideoPreset {
    /// The size the result must stay under, in bytes, for a preset that targets a size; `None`
    /// for the quality-based presets (WhatsApp, Smaller).
    pub fn target_bytes(self) -> Option<u64> {
        match self {
            Self::Discord => Some(DISCORD_TARGET_BYTES),
            Self::Email => Some(EMAIL_TARGET_BYTES),
            Self::WhatsApp | Self::Smaller => None,
        }
    }

    /// Whether the shorter side is capped at 720 ("up to 720p"); Smaller keeps the picture's size.
    pub fn caps_720p(self) -> bool {
        !matches!(self, Self::Smaller)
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
            Self::WhatsApp | Self::Smaller => 128_000,
            Self::Discord | Self::Email => 96_000,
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
            Self::WhatsApp | Self::Smaller => {
                arguments.extend(["-crf".to_owned(), "28".to_owned()]);
            }
            Self::Discord | Self::Email => {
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
    fn whatsapp_is_crf_28_at_720p_with_aac_128k() {
        assert_eq!(VideoPreset::WhatsApp.target_bytes(), None);
        assert!(VideoPreset::WhatsApp.caps_720p());
        assert_eq!(VideoPreset::WhatsApp.audio_bps(), 128_000);
        assert_eq!(
            VideoPreset::WhatsApp.audio_arguments(),
            strings(&["-c:a", "aac", "-b:a", "128k"])
        );
        assert!(VideoPreset::WhatsApp.filter().contains("min(iw\\,720)"));
        assert_eq!(
            VideoPreset::WhatsApp.video_arguments(0),
            strings(&["-c:v", "libx264", "-preset", "medium", "-crf", "28"])
        );
    }

    #[test]
    fn discord_targets_10_mb_in_two_passes_with_aac_96k() {
        assert_eq!(VideoPreset::Discord.target_bytes(), Some(10_000_000));
        assert!(VideoPreset::Discord.caps_720p());
        assert_eq!(VideoPreset::Discord.audio_bps(), 96_000);
        assert_eq!(
            VideoPreset::Discord.audio_arguments(),
            strings(&["-c:a", "aac", "-b:a", "96k"])
        );
        assert_eq!(
            VideoPreset::Discord.video_arguments(2_000_000),
            strings(&["-c:v", "libx264", "-preset", "medium", "-b:v", "2000000"])
        );
    }

    #[test]
    fn email_targets_20_mb_in_two_passes_with_aac_96k() {
        assert_eq!(VideoPreset::Email.target_bytes(), Some(20_000_000));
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
    fn smaller_keeps_the_resolution_at_crf_28_with_aac_128k() {
        assert_eq!(VideoPreset::Smaller.target_bytes(), None);
        assert!(!VideoPreset::Smaller.caps_720p());
        assert_eq!(VideoPreset::Smaller.audio_bps(), 128_000);
        assert_eq!(
            VideoPreset::Smaller.audio_arguments(),
            strings(&["-c:a", "aac", "-b:a", "128k"])
        );
        assert_eq!(VideoPreset::Smaller.filter(), CROP_EVEN);
        assert!(!VideoPreset::Smaller.filter().contains("scale"));
        assert_eq!(
            VideoPreset::Smaller.video_arguments(0),
            strings(&["-c:v", "libx264", "-preset", "medium", "-crf", "28"])
        );
    }

    #[test]
    fn the_video_bitrate_is_the_target_minus_sound_spread_over_the_duration() {
        // 10 MB over 100 seconds at 96 kb/s sound: (10_000_000 * 8 * 0.97) / 100 - 96_000.
        let bitrate = target_video_bitrate(10_000_000, 100.0, 96_000);
        assert_eq!(bitrate, 680_000);
        // A very long video yields a bitrate below the watchable floor, so it is refused.
        assert!(target_video_bitrate(10_000_000, 600.0, 96_000) < i64::from(FLOOR_BITRATE));
    }
}
