# Work with PDF and documents

Personas: everyone  
Goal: the PDF tasks of everyday life, done offline in a few clicks: merge, split, compress, convert, organise, protect and sign.

| ID | Story | Release |
| --- | --- | --- |
| PDF-01 | Merge PDFs | 0.1 |
| PDF-02 | Split a PDF or extract pages | 0.1 |
| PDF-03 | Compress a PDF | 0.1 |
| PDF-04 | Turn PDF pages into images | 0.1 |
| PDF-05 | Turn images into a PDF | 0.1 |
| PDF-06 | Rotate, reorder and delete pages | 0.2 |
| PDF-07 | Protect a PDF with a password | 0.2 |
| PDF-08 | Remove a password I know | 0.2 |
| PDF-09 | Sign a PDF | 0.2 |
| PDF-10 | Convert Word, Excel and PowerPoint to PDF | 0.5 |
| PDF-11 | Convert a PDF to an editable Word document | 0.5 |

---

### PDF-01 Merge PDFs
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-04, JOB-01

As a user, I merge several PDFs into one in the order I choose, so that I send a single document.

- Given three PDFs, when I reorder them by dragging and click Merge, then one PDF contains all pages in that order.
- Given the app on Windows, when I reorder the files by dragging with the mouse or with the keyboard (Move up, Move down), then the order changes; reordering uses pointer events, because Tauri's file drop turns off the webview's HTML5 drag events (ARCHITECTURE §7.2).
- Given merged files with bookmarks, when I open the result, then each original appears as a bookmark named after its file.
- Given a protected PDF in the list, when I merge, then the job explains it must be unlocked first (JOB-05).

Refs: PLAN §4 · ARCHITECTURE §5.4

### PDF-02 Split a PDF or extract pages
Release: 0.1 · Persona: everyone · Status: in progress · Depends on: FND-04, JOB-01

As a user, I split a PDF into parts or extract chosen pages, so that I keep only what I need.

- Given a 20-page PDF, when I choose "Every page", then 20 one-page PDFs are written in a folder named after the file.
- Given I type `1-3, 7, 10-12`, when I extract, then one PDF with those 7 pages is written.
- Given `25` on a 20-page PDF, when I type it, then the field shows the error before I can start.

Refs: PLAN §4 · ARCHITECTURE §5.4

### PDF-03 Compress a PDF
Release: 0.1 · Persona: everyone · Status: todo · Depends on: FND-05, JOB-01

As a user, I make a PDF lighter with a simple choice of level, so that it fits in an email or an upload form.

- Given a scanned 25 MB PDF, when I choose "Recommended", then the result is markedly smaller and its pages remain readable at 100 % zoom.
- Given levels Light, Recommended and Strong, when I choose one, then oversized images are re-encoded to that level's resolution and quality, then qpdf rewrites the file.
- Given a result not smaller than the original, when the job ends, then it says so and no output is kept.

Refs: PLAN §4 · ARCHITECTURE §5.4

### PDF-04 Turn PDF pages into images
Release: 0.1 · Persona: everyone · Status: todo · Depends on: JOB-01

As a user, I turn the pages of a PDF into images, so that I can share or post them.

- Given a 5-page PDF, when I choose PNG at 150 dpi, then 5 images named `<file>-p1.png`… are written.
- Given I choose JPG, when I set the quality, then images use that quality; formats offered are PNG, JPG and WEBP.

Refs: PLAN §4 · ARCHITECTURE §5.4

### PDF-05 Turn images into a PDF
Release: 0.1 · Persona: everyone · Status: todo · Depends on: JOB-01

As a user, I turn photos of documents into one PDF, so that I send them as a single file.

- Given 4 photos, when I order them and create the PDF, then one PDF has one page per photo, upright (EXIF orientation applied).
- Given the app on Windows, when I reorder the photos by dragging with the mouse or with the keyboard (Move up, Move down), then the order changes; reordering uses pointer events, as in PDF-01.
- Given page size A4, Letter or "Fit image", when I choose one, then pages use it with margins as chosen.

Refs: PLAN §4 · ARCHITECTURE §5.4

### PDF-06 Rotate, reorder and delete pages
Release: 0.2 · Persona: everyone · Status: todo · Depends on: PDF-04

As a user, I see page thumbnails and rotate, move or delete pages, so that I fix a scanned document.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4

### PDF-07 Protect a PDF with a password
Release: 0.2 · Persona: everyone · Status: todo · Depends on: FND-05

As a user, I add a password to a PDF (AES-256), so that only the people I choose can open it.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4

### PDF-08 Remove a password I know
Release: 0.2 · Persona: everyone · Status: todo · Depends on: PDF-07

As a user, I remove the password of a PDF I can open, so that I no longer type it each time.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4

### PDF-09 Sign a PDF
Release: 0.2 · Persona: everyone · Status: todo · Depends on: PDF-06

As a user, I draw or import my signature and place it on a page, so that I sign a form without printing it.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4

### PDF-10 Convert Word, Excel and PowerPoint to PDF
Release: 0.5 · Persona: everyone · Status: todo · Depends on: MOD-01

As a user, I convert Office documents to PDF with the Office module, so that anyone can open them.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4 Modules

### PDF-11 Convert a PDF to an editable Word document
Release: 0.5 · Persona: everyone · Status: todo · Depends on: PDF-10

As a user, I turn a PDF into a Word document I can edit, with the Office module, so that I change its text.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4 Modules
