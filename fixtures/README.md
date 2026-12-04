# Fixtures

Small sample files used by the tests (`docs/dev/DEVELOPMENT.md` §4). Each file has one line here saying what it is for.

| File | What it is for |
| --- | --- |
| `mislabelled/photo.jpg` | A 16x16 HEIC image named `.jpg`: checks that the file kind is detected from content, not the extension (FND-02). Generated with Python 3.14.5, pillow 13.0.0 and pillow-heif 1.9.0: `pillow_heif.register_heif_opener(); Image.new("RGB", (16, 16), (11, 79, 74)).save("photo.jpg", format="HEIF")` |
| `sidecar/ffmpeg-progress.txt` | What FFmpeg 8 writes to standard output with `-progress pipe:1` while converting a 10-second video: a block of `key=value` lines per update, `progress=end` at the end. The fake sidecar replays it to check that progress goes from 0 to 100 % (FND-05). Written by hand in FFmpeg's format (no FFmpeg on the machine at the time); to be replaced by a recording of the reduced build when VID-01 runs it |
| `sidecar/ffmpeg-stderr.txt` | FFmpeg's analysis of the same input on standard error, whose `Duration:` line gives the total for the percentage (FND-05). Written by hand like the file above |
| `sidecar/ffmpeg-unreadable-stderr.txt` | What the reduced FFmpeg 8.1.4 writes to standard error when its input is an MP4 header with nothing after it (the path replaced). The fake sidecar prints it, then fails, to check that the runner reports an input it cannot read (MEDIA-01) |
