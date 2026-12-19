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

/// The codec FFmpeg names the first picture and the first sound with, from its description of the
/// input. `None` when the input has no such stream.
#[derive(Debug, Default, PartialEq, Eq)]
pub(crate) struct Streams {
    pub video: Option<String>,
    pub audio: Option<String>,
}

/// Reads the `Stream #` lines of FFmpeg's description and keeps the codec of the first picture
/// and the first sound, so an operation can decide copy versus re-encode, or refuse a file.
pub(crate) fn streams(description: &str) -> Streams {
    let mut streams = Streams::default();
    for line in description
        .lines()
        .filter(|line| line.trim_start().starts_with("Stream #"))
    {
        if let Some((_, rest)) = line.split_once(": Video: ")
            && streams.video.is_none()
        {
            streams.video = codec(rest);
        } else if let Some((_, rest)) = line.split_once(": Audio: ")
            && streams.audio.is_none()
        {
            streams.audio = codec(rest);
        }
    }
    streams
}

fn codec(rest: &str) -> Option<String> {
    rest.split([' ', ',']).next().map(str::to_owned)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn streams_reads_the_first_video_and_audio_codecs() {
        let description = "\
Input #0, mov, from 'clip.mov':
  Stream #0:0(und): Video: h264 (High), yuv420p, 640x360
  Stream #0:1(und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, mono, fltp, 96 kb/s
  Stream #0:2(und): Audio: mp3, 44100 Hz
";

        let streams = streams(description);
        assert_eq!(streams.video.as_deref(), Some("h264"));
        assert_eq!(streams.audio.as_deref(), Some("aac"));
    }

    #[test]
    fn a_description_without_streams_gives_none() {
        assert_eq!(streams("clip.mov: Invalid data\n"), Streams::default());
    }
}
