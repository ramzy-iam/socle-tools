# Fixtures

Small sample files used by the tests (`docs/dev/DEVELOPMENT.md` §4). Each file has one line here saying what it is for.

| File | What it is for |
| --- | --- |
| `mislabelled/photo.jpg` | A 16x16 HEIC image named `.jpg`: checks that the file kind is detected from content, not the extension (FND-02). Generated with Python 3.14.5, pillow 13.0.0 and pillow-heif 1.9.0: `pillow_heif.register_heif_opener(); Image.new("RGB", (16, 16), (11, 79, 74)).save("photo.jpg", format="HEIF")` |
| `sidecar/ffmpeg-progress.txt` | What FFmpeg 8 writes to standard output with `-progress pipe:1` while converting a 10-second video: a block of `key=value` lines per update, `progress=end` at the end. The fake sidecar replays it to check that progress goes from 0 to 100 % (FND-05). Written by hand in FFmpeg's format (no FFmpeg on the machine at the time); to be replaced by a recording of the reduced build when VID-01 runs it |
| `sidecar/ffmpeg-stderr.txt` | FFmpeg's analysis of the same input on standard error, whose `Duration:` line gives the total for the percentage (FND-05). Written by hand like the file above |
| `sidecar/ffmpeg-unreadable-stderr.txt` | What the reduced FFmpeg 8.1.4 writes to standard error when its input is an MP4 header with nothing after it (the path replaced). The fake sidecar prints it, then fails, to check that the runner reports an input it cannot read (MEDIA-01) |

## Reference fixtures (FND-15)

These exercise every 0.1 operation on realistic files (FND-15). Each file is under 1 MB and is
written by `fixtures/make-fixtures.py`, run once by hand from a venv with pillow 13.0.0,
pillow-heif 1.9.0 and reportlab 5.1.3 on Python 3.14.5, and imageio-ffmpeg 0.8.2 (FFmpeg 9.0.2)
for the videos; `app/src-tauri/binaries/qpdf` 12.4.2 encrypts `protected.pdf`. They are all made
by us, so the repository's own licence covers them.

| File | What it is for |
| --- | --- |
| `pdf/normal.pdf` | A 3-page PDF of plain text: the PDF tools have a normal file to work on. |
| `pdf/scanned.pdf` | A 2-page PDF whose pages are each one JPEG picture of text, like a scanner makes. |
| `pdf/protected.pdf` | A PDF that needs the password `open-me` to open: checks the `pdf-encrypted` error. |
| `pdf/damaged.pdf` | A real PDF cut in half (its compressed objects truncated): checks the `file-damaged` error. |
| `images/photo.heic` | A photo-like 800x600 HEIC: the image tools read HEIC. |
| `images/transparent.png` | A PNG with fully transparent, partly transparent and opaque pixels. |
| `images/rotated.jpg` | A JPEG with EXIF orientation 6, stored sideways: the image tools write it upright. |
| `video/phone-hevc.mov` | A HEVC clip stored 1920x1080 with a rotation matrix (plays 1080x1920), AAC sound, 2 seconds. |
| `video/1080p.mp4` | A H.264 1920x1080 clip with AAC sound, 2 seconds. |

The large cases the tests sometimes need are never committed: `common::large_pdf` (a 500-page PDF)
and `media::large_video` (a ~1 GB video) generate them on demand under the target directory and
reuse them when already there, which meets the "generated instead of committed" criterion. The
tests that use the 1 GB video are `#[ignore = "large: run with --ignored"]`.
