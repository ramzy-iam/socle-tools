pub mod presets;

/// The first picture and the first sound, if any; subtitles and data tracks (GPS, timecode) are
/// left out, since most target containers refuse them.
pub(crate) const MAP: [&str; 4] = ["-map", "0:v:0", "-map", "0:a:0?"];

/// libx264 refuses odd sizes in 4:2:0, which screen recordings often have: the last row or
/// column is dropped rather than the picture rescaled.
pub(crate) const CROP_EVEN: &str = "crop=trunc(iw/2)*2:trunc(ih/2)*2";

/// 4:2:0 in 8 bits, which every player reads.
pub(crate) const PIX_FMT: &str = "yuv420p";

/// Writes the index at the start of MP4, so that a player can start before the end of the file
/// has arrived.
pub(crate) const FASTSTART: [&str; 2] = ["-movflags", "+faststart"];
