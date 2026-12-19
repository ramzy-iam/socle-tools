# Socle Tools — Product plan

A free, open source desktop app to convert, compress and edit everyday files, for everyone. Everything runs on the user's computer: no file ever leaves it.

Socle Tools is the first project of Socle: solid bases, free and open, for everyone.

| | |
| --- | --- |
| Status | In design |
| Platforms | Windows, macOS, Linux |
| Stack | Rust, Tauri 2 |
| Licence | GPL-3.0-only; names and logos excluded (`TRADEMARKS.md`) |
| Versioning | 0.x until the scope is complete, then 1.0.0-rc, then 1.0 |

---

## 1. Why

People handle files every day: a PDF too heavy to email, a photo in HEIC that will not open, a video too big for WhatsApp, a document to sign. Today they either:

- **upload their files to free websites** that keep them, show ads and limit sizes, or
- **install several programs**, each for one format, often Windows only, often complicated.

Socle Tools puts the everyday operations in one simple app that works offline and keeps files private.

### What already exists

| Tool | Strength | What is missing |
| --- | --- | --- |
| PDF24 Creator | Very complete for PDF | Windows only, PDF only |
| Stirling-PDF | Strong open source PDF suite, desktop apps on all platforms | PDF only |
| Shutter Encoder | Powerful for video | Video only, complex for non-specialists |
| Small all-in-one converters (Morphix, File Converter, Multi-Converter…) | Several formats | Mostly Windows only, small scope |
| MCP conversion servers (File Convert MCP, Vault Tools, ConvertAPI MCP) | Usable by AI assistants | No interface, Python or cloud |

**The gap**: a simple, cross-platform, all-in-one file app, offline. The main competitor on PDF is Stirling-PDF; Socle Tools wins on breadth (PDF + images + video + audio + download + archives) and simplicity, not on PDF depth.

---

## 2. Principles

1. **Local first.** Files are processed on the computer. Internet is used for three things only: downloading online videos, installing a module, receiving updates.
2. **Originals are never touched.** Every operation writes a new file; nothing is overwritten or deleted.
3. **Simple for everyone.** Drag, drop, choose, done. No technical words in the interface. Sensible defaults; advanced options folded away.
4. **Batch by default.** Every operation accepts several files at once and runs in a visible queue, with progress and cancel.
5. **Light installer.** About 65 to 100 MB, downloadable on a slow or expensive connection. Heavy features install on demand as modules.
6. **Works on an ordinary computer.** No graphics card, no extra drivers.
7. **Free licences only**, for code, tools and model weights.
8. **Respect.** No account, no ads, no tracking. Usage statistics only if the user says yes.

---

## 3. Users

| Who | Typical need |
| --- | --- |
| **Everyday users** (students, office workers, families) | Compress a PDF for an email, convert a photo, shrink a video, sign a form |
| **People on limited connections** | Do everything offline; download the app once; downloads keep working through small yt-dlp updates |
| **Professionals handling sensitive files** (HR, health, legal, finance) | Process documents without uploading them anywhere |
| **Content creators** | Convert, trim and compress media; download a clip; extract audio |
| **Developers and AI-assistant users** (potential improvement, section 6) | Let Claude, VS Code or Cursor process files in a folder: "compress every PDF here" |

---

## 4. Features

All features work by drag and drop and in batches. The **Version** column says when each one ships.

### Included in the installer

| Category | Feature | Tool | Version |
| --- | --- | --- | --- |
| PDF | Merge several PDFs | `lopdf` | 0.1 |
| PDF | Split a PDF, extract pages | `lopdf` | 0.1 |
| PDF | Compress | qpdf (sidecar) | 0.1 |
| PDF | PDF → images, images → PDF | `pdfium-render`, `printpdf` | 0.1 |
| PDF | Rotate, reorder, delete pages | `lopdf` | 0.2 |
| PDF | Protect with a password, remove a password | qpdf | 0.2 |
| PDF | Sign (drawn signature or image) | `pdfium-render` | 0.2 |
| Images | Convert HEIC, WEBP, AVIF, PNG, JPG, TIFF, BMP | `image`, `libheif-rs`, `ravif` | 0.1 |
| Images | Compress | `image`, `oxipng`, `mozjpeg` | 0.1 |
| Images | Resize | `fast_image_resize` | 0.1 |
| Images | Crop, rotate | `image` | 0.2 |
| Images | Remove background | U²-Net-p via `tract` | 0.4 |
| Images and PDF | Extract text (OCR, Latin script) | `ocrs` | 0.4 |
| Video | Convert (MP4, MOV, MKV, AVI, WEBM) | FFmpeg (sidecar) | 0.1 |
| Video | Compress (for a message, an email, a target size, or lighter) | FFmpeg | 0.1 |
| Video | Extract the audio | FFmpeg | 0.1 |
| Video and audio | Convert audio (MP3, WAV, FLAC, AAC, OGG, M4A) | FFmpeg | 0.1 |
| Video and audio | Trim a clip | FFmpeg | 0.2 |
| Download | Video or its sound from YouTube, TikTok, Facebook, Instagram, X, Vimeo…, in one tool (Download media) | yt-dlp (sidecar) | 0.1 |
| Download | Audio only (MP3) | yt-dlp + FFmpeg | 0.1 |
| Download | Choice of quality (4K to 480p, with estimated sizes) and format | yt-dlp | 0.1 |
| Archives | Create and extract ZIP, 7z, TAR | `zip`, `sevenz-rust`, `tar` | 0.3 |
| Archives | Extract RAR and ISO | libarchive (`compress-tools`) | 0.3 |
| Privacy | See what photos and videos reveal (location, who took them, device) and remove it: "Personal details" (recommended) or "Everything"; the date taken is always kept | EXIF/XMP reader and writer, FFmpeg for video | 0.3 |
| Privacy | Remove metadata (author, software) from PDFs and Office files | `lopdf`, `zip` | 0.3 |
| Privacy | Generate passwords | `rand` | 0.3 |

Downloading a video reminds the user to respect the platforms' terms and copyright. yt-dlp updates itself, otherwise sites break downloads within weeks.

### Modules, installed on demand (0.5)

A module installs the first time the user opens the matching feature. The feature's interface is already in the app; the module only brings the heavy component.

| Module | What it adds | Download | Size |
| --- | --- | --- | --- |
| Transcription | Microphone recording or audio/video file → text, `.txt` and `.srt` subtitles, about 99 languages | Whisper base q5_1 model (MIT), microphone via `cpal` | 57 MB |
| Office documents | Word, Excel, PowerPoint → PDF; PDF → editable Word | LibreOffice headless (MPL-2.0) | ≈ 300 MB |
| OCR, all scripts | Arabic, Chinese, Japanese, Korean, Cyrillic, Devanagari… | PP-OCRv5 models via `ocr-rs` (Apache-2.0) | ≈ 15 MB |

- Installing a module asks for confirmation, then runs in the background; a system notification says when it is ready.
- Several modules can queue. Each one can be removed from Settings → Modules, with the space freed shown.
- A module can also be imported from a USB key.

---

## 5. App shell

What every feature relies on, delivered in 0.1:

- **Splash** (every launch, the first included): the animated logo for about 2.8 s, then Home, or Welcome on the first launch.
- **Welcome** (first launch only, after the splash): the Socle animation, played once on the brand panel, what the app does, three promises, the language in the top-right corner.
- **Home**: one place to start: a drop zone and a "What do you want to do?" field that understands everyday words, four common tasks as shortcuts, and "Browse all tools". Dropping files suggests the tools that fit their type. Every tool is also in the sidebar, by category.
- **Navigation**: a collapsible sidebar (Home, Queue, the tool categories, Settings), a Back button on tool screens that names where it returns, and the command palette (Ctrl/Cmd+K).
- **Tool screen**: the files, a few clear options with sensible defaults, the output folder, one action button.
- **Task queue**: every job with progress, time left, cancel, and "show in folder" when done. Jobs keep running while the user moves to another tool.
- **Output**: new files next to the originals by default (`report-compressed.pdf`), or in a chosen folder. Never overwrite: a number is added if the name exists.
- **Plain words everywhere**: errors say what went wrong and what to do, never a raw technical error; the interface never names internal tools (FFmpeg, yt-dlp, qpdf), which appear only in the licences and the logs.
- **Settings**: language, output folder, theme (light, dark, system), storage (space used, with "Free up space" for everything not essential; user files are never touched), About with "Report a problem", modules (0.5), updates (0.2), statistics (0.6).
- **Report a problem**: from About, the command palette or an error, opens a prefilled GitHub issue (version, system, error code; never file names or contents). Logs are copied only if the user chooses.
- **Branding**: window title "Socle Tools"; the Socle symbol and "Socle Tools", small, at the top left; the full lockup only on the welcome screen and in About. Logos and lockups in `brand/logo/`.

---

## 6. AI assistants (MCP) - potential improvement

Decision of 2026-12-09: AI assistants are out of every release and kept only as a potential improvement. The general public is the audience, the MCP server is a large, security-heavy block, and 0.1 ships first. This section describes what it would be if the maintainer brings it back; nothing in it is built or promised. The stories are marked `later` in `docs/dev/backlog/10-ai-assistants.md`.

The app contains an MCP server (Model Context Protocol), built with `rmcp`, the official Rust SDK, in the same executable. An assistant such as Claude Desktop, VS Code or Cursor can then use the app's features for the user.

### Tools exposed

| MCP tool | Feature | Version |
| --- | --- | --- |
| `pdf_merge`, `pdf_split`, `pdf_compress` | PDF operations | 0.1 |
| `pdf_to_images`, `images_to_pdf` | PDF ↔ images | 0.1 |
| `image_convert`, `image_compress`, `image_resize` | Images | 0.1 |
| `media_convert`, `video_compress`, `media_extract_audio`, `audio_convert` | Video and audio | 0.1 |
| `media_download` | Video or audio from a URL | 0.1 |
| `pdf_rotate`, `pdf_protect`, `media_trim` | More PDF and media | 0.2 |
| `archive_create`, `archive_extract`, `metadata_read`, `metadata_strip`, `password_generate` | Archives and privacy | 0.3 |
| `image_remove_background`, `ocr_extract_text` | On-device AI | 0.4 |
| `transcribe` | Visible only once the Transcription module is installed | 0.5 |

Each new feature gets its MCP tool in the same version.

### How it works

- **stdio transport**: the assistant launches `socle-tools --mcp` as a local process. No network port is opened.
- **Local HTTP transport (optional, 0.6)**: Streamable HTTP on `127.0.0.1` only, off by default, protected by a token generated by the app.
- **One-click connection**: Settings → AI assistants → "Connect" writes the configuration of Claude Desktop, VS Code or Cursor.
- **Progress**: long jobs report progress to the assistant and also appear in the app's task queue.

### Safety rules

- **Off by default**: the user turns the MCP server on in Settings.
- **Allowed folders**: tools read and write only in folders the user has chosen; any other path is refused.
- **Originals untouched**: every tool writes a new file.
- **Confirmation**: downloading from the internet or installing a module asks the user in the app. Permissions are set per assistant and per kind of action ("Ask every time" or "Always allow"): in 0.1, processing files in allowed folders (allowed by default) and downloading from the internet (asked by default); later kinds, such as installing a module, start as "Ask every time". A task can then run unattended; allowed folders and the activity log always apply, and any permission can be taken back.
- **Log**: Settings → AI assistants lists every action taken by an assistant (tool, files, time).
- **Transparency**: the app sends no file. But an online AI assistant receives the results it asks for (file paths, OCR text); the connection screen says so clearly.

---

## 7. Modules and updates: security

A module may only contain a model file or a tool published by the project, and the app refuses any file whose fingerprint does not match the one listed in the signed app.

| Risk | Protection |
| --- | --- |
| File replaced on the hosting server | The SHA-256 of each module is in the catalogue built into the signed app. A different file is refused and deleted. |
| Interception during download | HTTPS only, plus the SHA-256 check |
| Malicious code in a module | Model modules contain only data. Tools (LibreOffice) are built and published by the project, with a checked fingerprint. The app never runs a file from elsewhere. |
| Model format able to run code | Data formats only: `.onnx`, `.gguf`, whisper.cpp `.bin`, `.rten`. PyTorch `.pth`, `.pt`, `.pkl` are excluded. |
| File changed on the computer after install | The fingerprint is checked at every load, not only after download |
| Flaw in a model reader | Libraries kept up to date; `cargo-deny` and Dependabot report known flaws |
| Privacy | A download request reveals only the IP address and the module name. No user file is sent. |

### Updates

- **App, in 0.1**: a new version arrives as a full signed package, offered with its size from a line in the sidebar, never forced. It is downloaded, its signature is checked against the key built into the app, and it is applied only when the person chooses "Restart to update".
- **One package for the app**: FFmpeg, qpdf and PDFium come with each app version. Only yt-dlp (and Deno) update on their own, and modules (0.5) will have their own version. Lean app updates without the sidecars were dropped on 2026-12-18 (ARCHITECTURE §10.3).
- **Never forced**: each update is offered with its size. A "Metered connection" option pauses them; an update file can also be imported from a USB key.
- **Signed**: updates are verified with the Tauri updater signature before install.
- **yt-dlp**: stays automatic and silent — small, signed updates that only keep downloads working.

---

## 8. Languages

English is the source language. French, Spanish, Portuguese (Brazil) and Indonesian ship with 0.1; 18 languages by 0.6. A language is added with a folder of translations, without touching the code.

| Code | Language | Note |
| --- | --- | --- |
| en | English | Source, always complete |
| fr | French | Reviewed by the team, from 0.1 |
| es, pt-BR, id | Spanish, Portuguese (Brazil), Indonesian | From 0.1; drafted by AI, to be read by a native speaker. `pt-BR` also serves other Portuguese systems; neutral Spanish for every region |
| de, it, nl, pl, ru, uk, tr, vi | German, Italian, Dutch, Polish, Russian, Ukrainian, Turkish, Vietnamese | German: longer texts, layout tested. Polish, Russian: complex plurals. |
| ar | Arabic | Right to left |
| hi | Hindi | Noto Devanagari font |
| zh-Hans, ja, ko | Chinese (simplified), Japanese, Korean | Noto CJK fonts |

- **Format**: Fluent (`.ftl`), shared by the Rust core (`fluent-bundle`) and the interface (`@fluent/bundle`), one folder per language (`locales/fr/main.ftl`), no hard-coded text.
- **Fallback to English** when a translation is missing; CI reports missing keys.
- **Language detected** from the system (`sys-locale`), changeable in Settings.
- **Dates, numbers and sizes** formatted per language: "1,5 Go" in French, "1.5 GB" in English.
- **Right to left** for Arabic: `dir="rtl"` and logical CSS properties throughout the interface, from 0.1.
- **Community translation** on Weblate (free for open source projects), which opens pull requests on GitHub. Each language starts as machine translation marked "to review", then native speakers correct it.
- **Language of processed files** is independent of the interface: the included OCR reads Latin script; the all-scripts module covers the others.

---

## 9. Size and distribution

| Component | Size |
| --- | --- |
| Tauri app (with `tract` and `rten`) | ≈ 10 to 15 MB |
| FFmpeg, build reduced to useful formats | ≈ 25 to 40 MB |
| yt-dlp (standalone binary) | ≈ 15 to 35 MB |
| Included models: U²-Net-p (4.4 MB) and ocrs (≈ 10 MB), from 0.4 | ≈ 15 MB |
| **Total** | **≈ 65 to 100 MB** |

- **Formats**: `.msi` or `.exe` (Windows), `.dmg` (macOS), `.AppImage`, `.deb` and Flatpak (Linux), plus a portable `.zip` that can be copied by USB key.
- **Channels**: GitHub Releases from 0.1; winget, Homebrew, Flathub and SourceForge mirrors by 0.6.
- **Unstable connections**: downloads resume after a cut; an official `.torrent` accompanies each release (0.6).

---

## 10. Measuring use (0.6)

New features follow what people actually use and ask for.

- **Anonymous statistics**, offered at first launch and switchable off at any time. They send only the name of the feature used, the system and the app version; never a file, a file name or its content. Self-hosted server (Umami or Plausible, free software).
- **Module installs**: the number of installs per module measures interest.
- **"Suggest a feature" button** opening GitHub Discussions, where everyone votes for ideas.

---

## 11. Stack and licences

- **Code**: Rust + Tauri 2. The processing core is a crate separate from the interface, so the app, the MCP server and tests share it. Task queue on `tokio`, with progress and cancel.
- **Sidecars**: FFmpeg, yt-dlp and qpdf ship as separate executables called by the core, with pinned, checksummed versions.
- **Interface**: React + TypeScript + shadcn/ui (Radix, Tailwind CSS v4) inside Tauri (see `docs/dev/ARCHITECTURE.md`).
- **Project licence**: GPL-3.0-only (no "or later": a future GPL version is adopted only by choice, which the CLA allows). The names Socle and Socle Tools and the logos are not covered by it: see `TRADEMARKS.md`. The code is public from the start, but outside contributions are not open yet: until they are, all the code belongs to the maintainer. When they open, contributors will accept a CLA once (they keep their copyright; the project may also distribute their work under other licences); the draft is ready.
- **Dependencies and models**: free licences only, model weights included. `cargo-deny` blocks any incompatible dependency; `cargo-about` generates `THIRD_PARTY_LICENSES`.
- **Excluded**: RMBG-1.4/2.0 (non-commercial use only) and `unrar` (non-free licence); libarchive extracts RAR.
- **Build**: GitHub Actions with `tauri-action` for Windows, macOS and Linux. Free Windows signing via SignPath.io; macOS signing and notarisation with an Apple Developer account (≈ US$99 per year), taken before the first signed release (0.2).

---

## 12. Quality

| Area | Rule |
| --- | --- |
| Core tests | Every operation has tests on real sample files (small, committed fixtures), including broken and unusual files |
| Output checks | Tests check that outputs open, have the right format and pages, and that originals are unchanged |
| Cross-platform | CI builds and runs the core tests on Windows, macOS and Linux for every pull request |
| MCP | Each MCP tool is tested through the protocol, including refused paths outside allowed folders |
| Performance | Large files (1 GB video, 500-page PDF) stay responsive; the interface never freezes during a job |
| Accessibility | Keyboard navigation, visible focus, screen reader labels, WCAG 2.1 AA contrast |
| Errors | Every known failure has a plain-language message and a suggested action |
| Licences | `cargo-deny` and `cargo-about` run in CI; a release fails on an incompatible licence |

---

## 13. Roadmap

| Version | Name | Content |
| --- | --- | --- |
| **0.1** | First base | App shell (drop, queue, never overwrite, light/dark, EN/FR). PDF: merge, split, compress, ↔ images. Images: convert, compress, resize. Video: convert, compress presets, extract audio, convert audio. Video download, with the choice of quality (4K to 480p) or audio only. Builds for Windows, macOS, Linux on GitHub Releases. |
| **0.2** | Complete everyday | PDF: rotate, reorder, delete pages, password, sign. Images: crop, rotate. Trim audio and video. Download several links. Signed builds. |
| **0.3** | Privacy and archives | See and remove personal metadata from photos and videos (location, identity, hidden previews, or everything; date kept), in a new Privacy category, metadata removal for PDF and Office, password generator. Archives: create and extract ZIP, 7z, TAR; extract RAR, ISO. |
| **0.4** | On-device AI | Background removal (U²-Net-p). OCR, Latin script (ocrs). |
| **0.5** | Modules | Module system with signed catalogue and fingerprint checks. Modules: Transcription, Office documents, OCR all scripts. |
| **0.6** | Reach | 18 languages via Weblate. Anonymous statistics (opt-in), "Suggest a feature". winget, Homebrew, Flathub, SourceForge, portable zip, torrent. |
| **1.0.0-rc** | Release candidate | Feature freeze, bug fixes, accessibility and performance pass, documentation complete. |
| **1.0** | Stable | Everything above, stable and signed on all three platforms. |

### Build order for 0.1

1. **Skeleton**: Tauri app, core crate, task queue, drop zone, output rules, settings, EN/FR, light/dark, CI builds on three systems.
2. **Images**: convert, compress, resize; proves the queue and the batch flow end to end.
3. **PDF**: merge, split, compress, ↔ images; adds qpdf as the first sidecar.
4. **Video and download**: FFmpeg and yt-dlp sidecars, presets, yt-dlp self-update.
5. **Release**: installers, first public release on GitHub, website page under the Socle brand.

---

## 14. Decisions

| Question | Decision |
| --- | --- |
| Interface framework | React + TypeScript + shadcn/ui, see `docs/dev/ARCHITECTURE.md` |
| Apple Developer account | Paid before the first signed release (0.2) |
| FFmpeg codecs in the reduced build | Listed in `docs/dev/ARCHITECTURE.md`, section 8 |
| Minimum systems | Windows 10 (22H2), macOS 13 Ventura, Ubuntu 22.04 / Debian 12 / Fedora 39; see `docs/dev/ARCHITECTURE.md`, section 14 |
| Development setup and conventions | `docs/dev/DEVELOPMENT.md`: toolchain, commands, code conventions, branches, pull requests, definition of done |
| Domain and GitHub organisation | Handled by the maintainer |
| Files on a network share | Files the user chooses may be on a network share (a NAS, an office server): they are handled like local files, and the output is written next to the original. AI assistants may not use network paths: Windows would send the user's sign-in identity to the server named in the path, and an assistant can be manipulated by what it reads |
| Dependencies | Stable releases only: no release-candidate crate or package. When the planned library has no stable release, a stable alternative is used |
