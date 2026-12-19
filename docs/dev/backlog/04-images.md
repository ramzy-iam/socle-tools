# Work with images

Personas: everyone  
Goal: convert, shrink and resize photos in batches, in any common format including iPhone HEIC.

| ID | Story | Release |
| --- | --- | --- |
| IMG-01 | Convert images | 0.1 |
| IMG-02 | Compress images | 0.1 |
| IMG-03 | Resize images | 0.1 |
| IMG-04 | Crop and rotate images | 0.2 |
| IMG-05 | Remove the background of an image | 0.4 |

---

### IMG-01 Convert images
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-04, JOB-01

As a user, I convert images between HEIC, WEBP, AVIF, PNG, JPG, TIFF and BMP, so that they open everywhere.

- Given 30 HEIC photos from a phone, when I convert them to JPG, then 30 JPGs are written, upright, with the chosen quality.
- Given a PNG with transparency converted to JPG, when it is converted, then the transparent area becomes white (or the colour chosen).
- Given the option "Keep metadata" off by default, when I convert, then date taken is kept and GPS position is removed unless I turn it on.
- Given a file already in the chosen format, when I look at the list, then it is marked as already in that format and is not converted.

Refs: PLAN §4 · ARCHITECTURE §5.4

### IMG-02 Compress images
Release: 0.1 · Persona: everyone · Status: done · Depends on: IMG-01

As a user, I make images lighter without visible loss, so that they upload and send faster.

- Given 50 JPG photos, when I choose "Recommended", then each is re-encoded with mozjpeg and the total size saved is shown.
- Given PNG files, when I compress them, then they are optimised losslessly with oxipng unless I choose lossy.
- Given a result larger than its original, when the job ends, then the original is copied instead and noted.

Refs: PLAN §4 · ARCHITECTURE §5.4

### IMG-03 Resize images
Release: 0.1 · Persona: everyone · Status: done · Depends on: IMG-01

As a user, I resize images by width, height, percentage or longest side, so that they fit where I need them.

- Given photos of different orientations, when I set "Longest side 1920 px", then each keeps its proportions with its longest side at 1920.
- Given an image smaller than the target, when "Do not enlarge" is on (default), then it is left at its size.

Refs: PLAN §4 · ARCHITECTURE §5.4

### IMG-04 Crop and rotate images
Release: 0.2 · Persona: everyone · Status: todo · Depends on: IMG-01

As a user, I crop with common ratios and rotate images, so that I frame them right.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4

### IMG-05 Remove the background of an image
Release: 0.4 · Persona: everyone · Status: todo · Depends on: IMG-01

As a user, I remove the background of a photo on my computer, so that I get a transparent PNG of the subject.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4 · ARCHITECTURE §5.4
