#!/usr/bin/env python3
"""Generates the small reference fixtures in fixtures/ (FND-15, docs/dev/backlog/00-foundations.md).

Run once by hand, from a Python venv outside the repository that has pillow, pillow-heif,
reportlab and imageio-ffmpeg installed. imageio-ffmpeg's FFmpeg has libx265 and libx264, which the
reduced FFmpeg shipped with the app does not; qpdf from app/src-tauri/binaries encrypts
protected.pdf. Every file is written by this script, none is third-party, and the repository
licence covers them.

Usage, from the repository root:

    python fixtures/make-fixtures.py
"""

import random
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
BINARIES = ROOT / "app" / "src-tauri" / "binaries"
PDF = ROOT / "fixtures" / "pdf"
IMAGES = ROOT / "fixtures" / "images"
VIDEO = ROOT / "fixtures" / "video"


def qpdf() -> Path:
    found = next(BINARIES.glob("qpdf-*"), None)
    if found is None:
        raise SystemExit("qpdf is not in app/src-tauri/binaries: run pnpm fetch-deps first")
    return found


def ffmpeg() -> Path:
    import imageio_ffmpeg

    return Path(imageio_ffmpeg.get_ffmpeg_exe())


def run_ffmpeg(arguments):
    subprocess.run([str(ffmpeg()), "-y", *arguments], check=True, capture_output=True)


def text_pdf(path, paragraphs, pages):
    """A PDF of a few pages of plain text, made with reportlab."""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate

    styles = getSampleStyleSheet()
    body = styles["BodyText"]
    body.fontSize = 11
    body.leading = 15
    story = []
    for page in range(pages):
        story.append(Paragraph(f"Reference document, page {page + 1}", styles["Title"]))
        story.extend(Paragraph(text, body) for text in paragraphs)
        if page < pages - 1:
            story.append(PageBreak())
    SimpleDocTemplate(str(path), pagesize=A4).build(story)


def scanned_jpeg(path, size=(1240, 1754)):
    """A photo-like picture of text, as a scanner makes: dark text on light paper, with grain."""
    image = Image.new("RGB", size, (248, 246, 240))
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=28)
    lines = [
        "Scanned document",
        "This page is a picture of text, not real text.",
        "It compresses like a photograph: each page holds",
        "one JPEG image of the words below.",
        "No font is embedded, so the file is like a scan.",
    ]
    y = 140
    for line in lines:
        draw.text((120, y), line, fill=(30, 30, 30), font=font)
        y += 60
    # Sensor grain, so the JPEG stores real picture content.
    noise = random.Random(7)
    for _ in range(30_000):
        x = noise.randrange(size[0])
        y = noise.randrange(size[1])
        pixel = image.getpixel((x, y))
        shift = noise.randrange(-4, 5)
        image.putpixel((x, y), tuple(max(0, min(255, channel + shift)) for channel in pixel))
    image.save(path, "JPEG", quality=85)
    return path


def scanned_pdf(path, pages):
    """A PDF whose pages are each one JPEG picture of text, as a scanner makes."""
    from reportlab.pdfgen import canvas

    jpeg = path.with_suffix(".jpg")
    scanned_jpeg(jpeg)
    page = canvas.Canvas(str(path), pagesize=(595.28, 841.89))
    for _ in range(pages):
        page.drawImage(str(jpeg), 0, 0, width=595.28, height=841.89, preserveAspectRatio=False)
        page.showPage()
    page.save()
    jpeg.unlink()


def protected_pdf(path):
    """text PDF, then encrypted with qpdf so it needs a password to open (FND-15)."""
    plain = path.with_name("plain.pdf")
    text_pdf(plain, ["A short private note.", "It needs a password to open."], 1)
    subprocess.run(
        [
            str(qpdf()),
            "--encrypt",
            "open-me",
            "owner",
            "256",
            "--",
            str(plain),
            str(path),
        ],
        check=True,
        capture_output=True,
    )
    plain.unlink()


def damaged_pdf(path):
    """A real PDF cut in half. Its objects are first put into one compressed stream with qpdf,
    so that cutting the file truncates the objects themselves and no reader can recover them."""
    streamed = path.with_name("streamed.pdf")
    subprocess.run(
        [
            str(qpdf()),
            "--object-streams=generate",
            "--recompress-flate",
            str(path.with_name("normal.pdf")),
            str(streamed),
        ],
        check=True,
        capture_output=True,
    )
    content = streamed.read_bytes()
    path.write_bytes(content[: len(content) // 2])
    streamed.unlink()


def photo_heic(path):
    """A photo-like picture, about 800x600, as a phone saves it."""
    import pillow_heif

    pillow_heif.register_heif_opener()
    width, height = 800, 600
    image = Image.new("RGB", (width, height))
    pixels = image.load()
    seed = random.Random(11)
    for y in range(height):
        for x in range(width):
            base = (x * 255 // width, y * 255 // height, (x + y) * 255 // (width + height))
            grain = seed.randrange(-10, 11)
            pixels[x, y] = tuple(max(0, min(255, channel + grain)) for channel in base)
    image.save(path, format="HEIF", quality=90)


def transparent_png(path):
    """A PNG with fully transparent, partly transparent and opaque pixels."""
    width, height = 200, 150
    image = Image.new("RGBA", (width, height))
    pixels = image.load()
    for y in range(height):
        for x in range(width):
            if x < width // 3:
                alpha = 0
            elif x < 2 * width // 3:
                alpha = 128
            else:
                alpha = 255
            pixels[x, y] = (x * 255 // width, 80, y * 255 // height, alpha)
    image.save(path, "PNG")


def rotated_jpg(path):
    """A JPEG whose EXIF orientation is 6, so its pixels are stored sideways."""
    width, height = 800, 600
    image = Image.new("RGB", (width, height))
    pixels = image.load()
    for y in range(height):
        for x in range(width):
            pixels[x, y] = (x * 255 // width, y * 255 // height, 120)
    exif = Image.Exif()
    exif[274] = 6  # Orientation: rotate 90 degrees clockwise to display upright.
    image.save(path, "JPEG", quality=90, exif=exif)


def phone_hevc_mov(path):
    """A phone-like clip: HEVC stored 1920x1080 with a rotation matrix, so it displays 1080x1920."""
    run_ffmpeg(
        [
            "-display_rotation", "90",
            "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=2",
            "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "libx265", "-preset", "ultrafast", "-crf", "30", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "64k",
            "-movflags", "+faststart",
            "-shortest",
            str(path),
        ]
    )


def h264_mp4(path):
    """A 1080p clip: H.264 1920x1080 with AAC sound."""
    run_ffmpeg(
        [
            "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=2",
            "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "libx264", "-preset", "veryfast", "-b:v", "600k", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "64k",
            "-movflags", "+faststart",
            "-shortest",
            str(path),
        ]
    )


def main():
    for folder in (PDF, IMAGES, VIDEO):
        folder.mkdir(parents=True, exist_ok=True)

    text_pdf(
        PDF / "normal.pdf",
        [
            "This is a reference PDF for the engine tests.",
            "It has a few pages of real text, so the PDF tools have a normal file to work on.",
            "Each paragraph is short and reads like a plain document.",
            "Nothing here is private: it is generated by fixtures/make-fixtures.py.",
        ],
        3,
    )
    scanned_pdf(PDF / "scanned.pdf", 2)
    protected_pdf(PDF / "protected.pdf")
    damaged_pdf(PDF / "damaged.pdf")

    photo_heic(IMAGES / "photo.heic")
    transparent_png(IMAGES / "transparent.png")
    rotated_jpg(IMAGES / "rotated.jpg")

    phone_hevc_mov(VIDEO / "phone-hevc.mov")
    h264_mp4(VIDEO / "1080p.mp4")

    for path in sorted((*PDF.iterdir(), *IMAGES.iterdir(), *VIDEO.iterdir())):
        print(f"{path.relative_to(ROOT)}  {path.stat().st_size}")


if __name__ == "__main__":
    main()
