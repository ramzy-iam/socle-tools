# Socle Tools — Architecture

How Socle Tools works inside. The product scope, versions and features are in `docs/dev/PLAN.md`; this document explains how they are built.

---

## 1. Overview

One installed program, `socle-tools`, does three things:

- **the app**: a Tauri window with a React interface;
- **the engine**: a Rust core that runs every operation, in a shared job queue;
- **the MCP server** (potential improvement, not built; §9): for AI assistants, inside the same app, reached through a small stdio bridge. Every MCP mention in this document describes that intended design.

Heavy third-party tools (FFmpeg, qpdf, yt-dlp) run as separate executables called **sidecars**. Optional heavy features come as **modules**, downloaded on demand.

```mermaid
flowchart LR
  subgraph Computer["User's computer"]
    UI["Interface<br/>React + shadcn/ui in the Tauri webview"]
    subgraph App["socle-tools (app process)"]
      CMD["Tauri commands<br/>and events"]
      MCP["MCP server<br/>rmcp"]
      ENG["Engine<br/>job queue, operations"]
      NET["Downloader<br/>updates, modules, components"]
      DB[("SQLite<br/>history, MCP log")]
    end
    SC["Sidecars<br/>FFmpeg · qpdf · yt-dlp"]
    MOD["Modules<br/>Whisper · LibreOffice · OCR models"]
    BR["socle-tools --mcp<br/>stdio bridge"]
    AI["AI assistant<br/>Claude Desktop · VS Code · Cursor"]
    FS["User files"]
  end
  REL["Socle release servers<br/>GitHub Releases + mirrors"]

  UI <--> CMD --> ENG
  AI <-->|stdio| BR <-->|local socket| MCP --> ENG
  ENG --> SC
  ENG --> MOD
  ENG <--> FS
  ENG --> DB
  MCP --> DB
  NET <-->|HTTPS, resumable| REL
```

---

## 2. Key decisions

| Topic | Decision | Why |
| --- | --- | --- |
| Shell | Tauri 2 | Small installer, uses the system webview, Rust back end |
| Interface | React + TypeScript + Vite | Most mature ecosystem of accessible components and internationalisation (right to left included); largest pool of contributors |
| Components | shadcn/ui on Radix, styled with Tailwind CSS v4 | Modern components whose code lives in the repository, themed with the Socle tokens; Radix handles keyboard, focus, screen readers and direction |
| Engine | Rust crates with no Tauri dependency | Shared by the app, the MCP server and tests; testable without a window |
| Type sharing | `ts-rs` describes the Rust types in TypeScript; a small generator in the app writes `bindings.ts` from the one list of commands | One source of truth between Rust and the interface; `tauri-specta` has no stable release for Tauri 2 |
| Async and queue | `tokio`, `tokio-util` cancellation tokens | Progress, cancel and concurrency limits in one place |
| CPU-heavy work | `rayon` inside operations | Images and PDF pages processed in parallel |
| Sidecars | FFmpeg (custom reduced build), qpdf, yt-dlp | Best-in-class tools, kept outside the Rust binary, updated separately |
| MCP | `rmcp`, server inside the app, stdio bridge process | One queue, one log, confirmations shown in the app |
| Storage | Settings in JSON, history and logs in SQLite (`rusqlite`, bundled) | Simple, portable, no server |
| Networking | `reqwest` with rustls, HTTP Range resume, mirrors | Works on slow and unstable connections |
| Signatures | Tauri updater signature for the app; minisign (Ed25519) for the component manifest; SHA-256 for every file | Nothing runs unless it is verified |
| Translations | Fluent (`.ftl`), shared by Rust and the interface | Plurals and grammar handled properly in 18 languages |
| Licence checks | `cargo-deny`, `cargo-about`, and a script over `pnpm licenses` for npm, all reading the one allow list in `deny.toml` | No incompatible licence can ship; `license-checker` is no longer maintained and `pnpm licenses` needs no extra dependency |

---

## 3. Repository layout

```
socle-tools/
  AGENTS.md                     instructions for every agent (CLAUDE.md points to it)
  docs/dev/
    PLAN.md
    ARCHITECTURE.md
    DEVELOPMENT.md              setup, commands, conventions, workflow
    backlog/                    user stories; releases/0.1.md is the ordered list
    prototype.html              clickable prototype of the screens
  Cargo.toml                    Rust workspace (edition 2024, shared lints)
  rust-toolchain.toml           pinned Rust version
  deny.toml                     the allow list of licences, shared by cargo-deny, cargo-about and the npm check
  package.json                  pnpm workspace root: Tauri CLI, Prettier, `pnpm check`
  crates/
    engine/                     operations, job queue, file types, output rules (no Tauri)
    sidecar/                    runs FFmpeg, qpdf, yt-dlp: progress parsing, cancel, process trees
    mcp/                        MCP server: tools generated from the operation registry
    net/                        downloader, signed manifest, updates by parts, modules
    store/                      settings file and SQLite (history, MCP log, download state)
  app/
    src-tauri/                  Tauri app: commands, events, windows, tray, updater, bridge mode
      binaries/                 sidecars, fetched and verified by scripts/fetch-deps (not committed)
      libraries/                PDFium, fetched and verified by scripts/fetch-deps (not committed)
      icons/                    app icons for Tauri
      resources/                bundled models (from 0.4)
      tauri.build.conf.json     installer builds: generates THIRD_PARTY_LICENSES.txt and bundles it
    ui/                         React interface
      src/
        assets/brand/           Socle logos, product lockups, welcome animation
        assets/fonts/           Hanken Grotesk, JetBrains Mono and their licences
        styles/                 design tokens
        components/ui/          shadcn/ui components, owned and themed for Socle
        lib/                    stores, hooks, generated bindings
        tools/                  one folder per tool screen
  locales/
    en/main.ftl                 source language
    fr/main.ftl
  deps/                         build scripts for FFmpeg and qpdf, pinned versions and checksums
    sidecars.json               the sidecars a release ships: licences, deps-<date> source release, per target the address and SHA-256 of each binary
    libraries.json              the C libraries in the app (libheif with libde265 and dav1d; PDFium, with per target the address and SHA-256 of its prebuilt archive) and their licence files
    sources.sh                  the pinned source archives (address and SHA-256) the builds use
    manifest.pub                the minisign public key the component manifest is checked with, compiled into the app
    yt-dlp-public-key.asc       yt-dlp's GPG key, which yt-dlp-watch.yml checks its releases with
    fetch-sources.sh, build-ffmpeg.sh, build-qpdf.sh, common.sh   run by deps.yml
    licenses/                   licence texts of each sidecar and the libraries built into it
  fixtures/                     small sample files for tests (PDF, images, media, archives)
  scripts/
    fetch-deps                  downloads PDFium and the sidecars for a target and checks their SHA-256 (`pnpm fetch-deps`)
    update-sidecar-manifest     run by deps.yml: pins a new deps-<date> release in deps/sidecars.json
    component-manifest          run by yt-dlp-watch.yml: builds the component manifest for a verified yt-dlp release
    check                       the rust, ui and scripts groups of `pnpm check`, with `--changed`
    check-locales               reports missing or unused translation keys
    check-licenses              cargo-deny and the npm licence check (`pnpm check-licenses`)
    third-party-licenses        writes THIRD_PARTY_LICENSES.txt for installers (`pnpm third-party-licenses`)
  .github/workflows/            ci.yml, deps.yml, release.yml, yt-dlp-watch.yml
```

---

## 4. Processes

The same executable starts in one of three modes:

| Command | Mode | What it does |
| --- | --- | --- |
| `socle-tools` | App | Opens the window. Runs the engine, the MCP server (if enabled) and the downloader. |
| `socle-tools --background` | Background | Same app, with no window: a tray icon only. Used when an assistant needs the app while it is closed. |
| `socle-tools --mcp` (not built, §9) | Bridge | No window, no engine. Connects stdio to the running app's MCP server through a local socket. |

Only one app instance runs per user (`tauri-plugin-single-instance`). Opening the app again focuses the existing window and passes it any files that were opened with it.

---

## 5. The engine

### 5.1 Operations

Every feature is an **operation**, registered once in the engine. The registry is the single list of what the engine can run: the MCP server and the tests read it, and the interface gets it through `list_tools`. What the interface shows (tool screens, categories, names, search words) is its tool catalog (§7.2).

```rust
pub trait Operation: Send + Sync {
    /// Stable identifier, also the MCP tool name: "pdf_merge", "image_convert"…
    fn id(&self) -> &'static str;
    /// File kinds accepted as input (detected from content, not the extension).
    fn accepts(&self) -> &'static [FileKind];
    /// JSON Schema of the options, generated with `schemars` from a Rust struct.
    fn options_schema(&self) -> schemars::Schema;
    /// Refuses options that do not match the struct (`options-invalid`), before the job is queued.
    fn check_options(&self, options: &serde_json::Value) -> Result<(), OpError>;
    /// How the work is scheduled (see 5.3).
    fn resource(&self) -> Resource;
    /// Bytes the outputs of one input may take, when the operation can tell (video, archives).
    /// Default `None`: no free space check (see 5.2).
    fn estimate_output_size(&self, input_size: u64, options: &serde_json::Value) -> Option<u64> { None }
    /// Runs on one batch item; reports progress, checks cancellation and creates outputs through `ctx`.
    fn run<'a>(&'a self, item: Item, options: serde_json::Value, ctx: &'a JobContext) -> RunFuture<'a>;
    /// True for an operation that combines every file of a job into one output (merge). Default `false`.
    fn combines_inputs(&self) -> bool { false }
    /// Runs once on every item of a combining job, in the job's order (see 5.3).
    fn run_combined<'a>(&'a self, items: Vec<Item>, options: serde_json::Value, ctx: &'a JobContext) -> RunFuture<'a>;
}
```

- **Running**: `run` returns a boxed future (`RunFuture`, a pinned `Box<dyn Future<Output = Result<Vec<OutputFile>, OpError>> + Send>`), so that operations stay usable as `dyn Operation`. CPU-heavy steps go to `spawn_blocking` or `rayon`, never on the async runtime. `JobContext` gives `report(progress)`, `check_cancelled()` between steps, the job's cancellation token for the sidecar runner, and `create_output(action, extension)`, the only way to produce a file (5.2). `Item::open` opens the original read-only. `parse_options` reads the options into the operation's struct for both `check_options` and `run`.

- **Combining operations** (`pdf_merge`, `images_to_pdf`) return `true` from `combines_inputs`: the queue calls `run_combined` once with every item, in the order the user chose, instead of `run` on each item. The default `run_combined` fails with `job-failed` and logs the bug; a combining operation's `run` combines its one item.
- **Options** are plain Rust structs with defaults (`#[derive(Deserialize, JsonSchema, ts_rs::TS)]`). The same struct gives the MCP input schema and the TypeScript type of the tool screen.
- **File kinds** are detected from the first bytes of the file (`infer`), so a mislabelled `.jpg` that is really a HEIC is still handled.
  - Kinds: `pdf`, `jpeg`, `png`, `webp`, `heic`, `avif`, `gif`, `tiff`, `bmp`, `mp4`, `mov`, `mkv`, `webm`, `mp3`, `m4a`, `wav`, `zip`, `unknown`. Office, OpenDocument and EPUB files are ZIP containers but are classified `unknown`, not `zip`; an M4V video is `mp4`. Everything else (text, Office, raw photos, other archives) is `unknown`.
  - `classify` checks, in order: a relative path is refused (`file-unreadable`); a Windows device path (`\\.\…`, `\\?\GLOBALROOT\…` and other verbatim forms that are not a drive or a share) is refused before any file system call (`path-not-local`); a path whose metadata cannot be read is `file-unreadable`; anything but a regular file is `file-not-regular`, decided before opening so a pipe cannot block; then at most 8 KiB are read from a read-only handle. Network share paths (`\\server\share\…`) chosen by the user go through the same checks (§12).
  - `classify_files` takes at most 1000 paths per call (`too-many-paths`), works off the async runtime and returns one entry per path, in order, with its kind or its error code.
- **Errors** are codes with arguments (`OpError { code: "pdf-encrypted", args }`), never sentences. The interface translates them with Fluent; the MCP server sends the English message.

### 5.2 Output rules

Applied by the engine to every operation, so no operation can break them:

1. **Never in place.** An operation never receives a writable handle to an original: it gets the original's path and `Item::open` (read-only), and writes only to the `OutputFile` that `ctx.create_output(action, extension)` returns. The final rename never replaces a file, so not even a wrong name can overwrite an original.
2. **Name**: `<original>-<action>.<ext>` next to the original (`report-compressed.pdf`), or in the folder chosen in Settings (`output_folder`). A combining job names its output after its first file and writes it where that file's outputs would go (`contract-merged.pdf` next to `contract.pdf`). `start_job` reads the setting and passes it to `Queue::submit`, which refuses a folder that no longer exists (`folder-unavailable`) before anything is queued.
3. **No overwrite**: if the name exists, a number is added (`report-compressed (2).pdf`, up to 9999). The number is chosen by the rename itself, which fails when the name exists, so two items wanting the same name at the same time get two numbers; no name is reserved in advance.
4. **Atomic write**: output goes to a hidden temporary file in the destination folder (`.socle-XXXXXX.part`, on the same volume as the final name so the rename is atomic; the app's `temporary/` folder may be on another volume). The operation returns its `OutputFile`s; once the item has succeeded and was not cancelled, the queue flushes each one to disk and renames it with no-clobber (`tempfile::NamedTempFile::persist_noclobber`), off the async runtime. An operation cannot give a file its final name itself. A cancelled, failed or panicking item drops its files, which deletes them; if one rename of an item fails, the outputs it already renamed are removed. Only a crash of the app can leave a `.part` file behind. For a sidecar, `ctx.reserve_output(action, extension)` reserves a fresh hidden name that does not exist yet (FFmpeg runs with `-n` and the runner refuses an existing output); the tool writes to it, `ReservedOutput::written` turns it into an `OutputFile`, and the same no-clobber rename follows. Dropped before that, the file the tool wrote is deleted. A download is the one exception: yt-dlp writes its pieces in the app's `unfinished-downloads` working folder (§5.4) and moves only the finished file into the destination, where `adopt_output` renames it, so the destination never holds a piece.
5. **Free space check**: an operation that can estimate its output size (`estimate_output_size`: video, archives) has each job checked before anything is queued. The estimates are added up per destination folder and compared with that folder's free space (`fs4::available_space`); a job that does not fit is refused with `disk-full`. Write errors map to codes in one place (`output_error`): disk full, missing folder, invalid name, or `output-create-failed`.
6. **New folders**: an operation that writes several files into a new folder (one PDF per page) asks for it with `JobContext::create_output_folder(name)`. The folder is created empty in the destination under `name` — or `name (2)`, `name (3)` when the name is taken, numbered like file names and chosen by `create_dir` itself, which fails when the name exists. Files are created in it with `OutputFolder::create_file` and renamed by the same no-clobber rule as any output, so each page is an `Output` of the item and "Show in folder" works. When the item fails or is cancelled, the folder and everything written in it are removed — the original and any existing folder are never touched — because a guard on each file removes the folder when the file is dropped without being renamed, and a committed file disarms its guard.

### 5.3 Job queue

A **job** is one tool run on one or more files; each file is an **item**. Jobs from the interface and from assistants share the same queue. Each job carries its **origin** (`user` or `assistant`), set by whoever submits it, so the queue shows assistant jobs with an "Assistant" label.

| Resource | Used by | Parallel items |
| --- | --- | --- |
| `Cpu` | Images, PDF, archives, privacy | Number of cores − 1 (minimum 1) |
| `Media` | FFmpeg jobs | 1 (FFmpeg already uses all cores) |
| `Network` | Video downloads | 2 |
| `Ai` | Background removal, OCR, transcription | 1 |

- **Limits**: one semaphore per resource kind, shared by every job; an item waits for a slot of its operation's kind before it runs.
- **Start**: `Queue::submit` checks the tool (`unknown-tool`), the number of files (`job-no-files`, at most 1000: `too-many-paths`), the options (`check_options`), each file (`classify`, then `file-kind-not-accepted`), the output folder and the free space (5.2) before anything is queued, and returns the job id at once.
- **States**: queued → running → done, failed or cancelled; each item has its own state, so one broken file does not stop a batch. An operation whose result would not be smaller than the original (PDF compress) returns `not-smaller`: the item ends done with no output and that code as its `notice`, so the interface can say so without showing a failure. A job ends cancelled if any item was cancelled, otherwise done if any item is done, otherwise failed. Each item runs in its own task, so a panic fails that item only (`operation-panicked`).
- **Progress**: items report 0–100 % (or "unknown" when a tool cannot tell); the job sends throttled events to the interface (at most 10 per second) and MCP progress notifications. One `job-progress` event carries the latest value of every item that reported since the last one; a value that arrives too early is sent at the end of the interval, and none is sent after the item's final state.
- **Events**: `job-item-state` when an item starts and ends, then `job-done` (at least one item done) or `job-failed` (none). A cancelled job sends no job event of its own: its items send their cancelled state.
- **Combining jobs**: for an operation that `combines_inputs`, the whole job is one run: it takes one slot, every item goes running together, and `JobContext::report` sends the same progress for every item. Every item ends in the same state: all done, with the one output on the first item (`JobItem.outputs`); all failed with the same error, whose `name` argument names the file at fault; or all cancelled. The free-space estimates of every item are counted against the first file's destination. Retrying any failed file of a combining job retries the whole job, in its order. The `Job` and `JobItem` shapes are unchanged.
- **Cancel**: a cancellation token per job. Items still waiting for a slot never start; Rust operations check it between steps; sidecars are killed with their whole process tree (`process-wrap`, the maintained successor of `command-group`: job objects on Windows, process groups elsewhere).
- **Test operation**: debug builds register `test_wait`, which waits on any file with progress, then copies it to `<name>-waited.<ext>` through the output rules, and fails a file whose name contains "fail" (`test-wait-failed`) after writing its copy, so that the queue and the output rules can be tried before real operations exist. It is compiled out of release builds.
- **Priority**: interactive jobs run before assistant jobs when both wait for the same resource.
- **History**: finished jobs are kept 30 days in SQLite for the "Recent" list.

```mermaid
sequenceDiagram
  participant U as Interface
  participant C as Tauri command
  participant Q as Job queue
  participant O as Operation
  participant F as Files
  U->>C: start_job(tool, files, options)
  C->>Q: submit(job, output folder from Settings)
  C-->>U: job id
  Q->>O: run(item, options, ctx)
  O->>F: read original
  O->>F: write temp output
  O-->>Q: progress 0..100 %
  Q-->>U: event job-progress
  O-->>Q: output files (partial)
  Q->>F: flush, rename partial → final name (no overwrite)
  Q-->>U: event job-done (paths)
```

### 5.4 How each family works

| Family | Implementation |
| --- | --- |
| **PDF structure** (merge, split, reorder, rotate, delete) | `lopdf`, pure Rust. Merge reads the files one at a time off the async runtime, checking cancellation between files; each page first gets its own copy of what it inherited from its page tree (size, crop, resources, rotation), then its objects are renumbered into the result under one new page tree. With bookmarks on, each original becomes a top-level bookmark named after its file (without extension), pointing at its first page; links that use a named destination are rewritten to the page it names, and the originals' form fields are gathered into one form, a later copy of a field name going under a parent named after its file (`invoice-2.total`). The originals' own bookmarks, accessibility tags, other catalog entries and unreferenced objects are dropped. A file protected by an owner password only is merged and the result is not encrypted; one that needs a password to open fails with `pdf-encrypted`, one lopdf cannot read with `file-damaged`. |
| **PDF compress** | Two steps: the engine re-encodes oversized embedded images (`lopdf` + `image` + `mozjpeg`, resolution and quality from the level: Light 200 dpi / 85, Recommended 150 / 75, Strong 100 / 60) into a hidden file in the destination, then qpdf rewrites that file with object streams and recompressed streams (`--object-streams=generate --compress-streams=y --recompress-flate --compression-level=9 --warning-exit-0`) into the reserved output. An image's resolution comes from the size it is drawn at on the page (an A4 page when unknown); only 8-bit grey or RGB JPEG and Flate images without masks are re-encoded, and only kept when smaller. A result not smaller than the original keeps no output (`not-smaller`, 5.3). qpdf alone does not shrink images, which is where most of the size is. |
| **PDF password** | qpdf (AES-256 to protect; removal needs the current password) |
| **PDF ↔ images, sign** | `pdfium-render` with the PDFium library (bundled, about 8 MB uncompressed), loaded at run time from the folder the app gives the engine at start (section 8), on first use and only once its SHA-256 matches the `librarySha256` pinned for the target in `deps/libraries.json` (compiled into the engine); a missing or replaced library is never loaded and fails the job with `tool-missing`, the log naming the expected and found SHA-256. `lopdf` for images → PDF. PDFium is not thread-safe: one binding per process, behind a lock held while a document is open, used from `spawn_blocking`. PDF → images renders each page at the chosen dpi (72 to 300) on white, with forms and annotations, into a folder named after the file (`<stem>-p1.png`…, numbers zero-padded to the page count's width); a page whose bitmap would need more than the 1 GiB decode limit is refused (`image-too-large`) before it is drawn. |
| **Images** | `image` for decoding and transforms (JPG, PNG, WEBP, GIF, TIFF, BMP). HEIC and AVIF are read through `libheif-rs`: on every system, libheif comes from vcpkg at the commit pinned in `deps/sources.sh`, linked statically with the libde265 (HEVC) and dav1d (AV1) decoders, and applies the HEIF rotation itself (DEVELOPMENT §2). HEIC is read only in 0.1: writing it needs the x265 encoder. AVIF is written with `ravif` through `image` (speed 6); WEBP is written lossless by `image`. A picture already in the chosen format is refused before decoding (`same-format`). Compression keeps the format (JPG and PNG in 0.1): JPG is re-encoded with `mozjpeg` (quality 80 Recommended, 65 Strong), PNG is optimised losslessly with `oxipng`, or first quantised to a palette with `imagequant` when lossy PNG is allowed; a result that is not smaller is replaced by a copy of the original, marked `kept_original` on its `Output`. `fast_image_resize` for resizing. EXIF orientation is applied before any transform and never copied to the output. EXIF is carried (dates always, the rest only with "Keep metadata") in JPG, PNG and WEBP only, through `kamadak-exif` and `img-parts`; the colour profile is kept in JPG and PNG. A picture `image` would need more than 1 GiB to decode is refused (`image-too-large`); libheif applies its own size limits. The C libraries' licences are listed in `deps/libraries.json`. |
| **Video and audio** | FFmpeg sidecar with fixed, tested argument sets per preset (see section 8) |
| **Download** | yt-dlp sidecar, given the app's FFmpeg (checked against its pin) for merging audio and video. `media_download` takes links instead of files (`Operation::takes_links`): the queue checks each as an `http`/`https` address and needs a destination folder (the Downloads folder when none is chosen). The chosen quality — the best MP4 up to 1080p by default, a chosen height, or the sound only — is downloaded with `--paths <destination>` (home) and `--paths temp:<working folder>`: yt-dlp downloads, resumes and merges its pieces under a hidden name (`.socle-download-<hash of link and quality>`) in the app's `unfinished-downloads` folder and moves only the finished `<stem>.<ext>` into the destination, where `adopt_output` renames it `<title>.mp4` (or `<title>.mp3` for the sound), numbered when taken. A retry after a cut resumes the same pieces; a cancel removes them, a failure keeps them. `analyze_link` runs yt-dlp with `--dump-single-json` and returns the title, duration, site, qualities with estimated sizes and the thumbnail as a `data:` URL. |
| **Archives** | `zip`, `sevenz-rust`, `tar` + `flate2`/`xz2`; RAR and ISO extraction through libarchive (`compress-tools`). Extraction refuses paths that leave the destination folder ("zip slip"). |
| **Metadata** | Photos and videos: see 5.5. PDF: `lopdf` for the info dictionary and XMP. Office: `zip`, rewriting `docProps/` |
| **Background removal** | U²-Net-p ONNX model run with `tract`, on the CPU |
| **OCR (Latin)** | `ocrs` with its `.rten` models, on the CPU |
| **Transcription module** | `whisper-rs` (whisper.cpp), compiled in; the model comes with the module |
| **Office module** | LibreOffice headless (`soffice --headless --convert-to`), one conversion at a time |

### 5.5 Photo and video metadata

What a photo or video reveals is read, shown in plain groups, and removed into a new file. The date taken is never removed.

| Group | Default | Photos (EXIF, XMP, IPTC) | Videos (MP4, MOV) |
| --- | --- | --- | --- |
| **Location** | Removed | The whole GPS block (position, altitude, direction, speed, method); XMP and IPTC city, region, country, country code, sub-location, location shown and created | `©xyz`, `com.apple.quicktime.location.ISO6709` and its accuracy, Android `location`; data tracks carrying GPS (GoPro GPMF, dashcams) are dropped |
| **Identity** | Removed | Body and lens serial numbers, camera owner, artist, copyright, image unique id, maker notes; XMP and IPTC creator, rights, contact, credit, serial numbers; Windows `XPAuthor`, `XPComment`, `XPSubject`, `XPKeywords`, `XPTitle`; free-text description and user comment | Author, artist, copyright, comment, description; camera serial number (GoPro `udta`) |
| **Hidden content** | Removed | Embedded thumbnail; XMP edit history and sources (`xmpMM:History`, `DerivedFrom`, `Ingredients`, `photoshop:DocumentAncestors`) | The encoder tag FFmpeg would add (`-fflags +bitexact`) |
| **Device** | Kept; removed with Everything | Make, model, lens make and model, software and system version, host computer, `xmp:CreatorTool` | Make, model, software (Apple and Android keys) |
| **Always kept** | Kept | Date and time taken, time zone offsets, orientation, colour profile (ICC) | Creation date, rotation, colour information |

- Two choices only. **Personal details** (recommended) removes Location, Identity and Hidden content. **Everything** also removes Device and the remaining technical fields (exposure, ISO, flash, white balance…), and keeps only the "Always kept" row. There is no separate switch for the device.
- **Reading**: `nom-exif` reads EXIF from JPEG, HEIC, PNG, WebP and the metadata of MP4 and MOV; XMP packets are parsed with an XML reader.
- **Interface**: each file shows one line of what it reveals (a pin marks a location); opening it shows five rows (Location, Who, Hidden content, Device, Date taken) with a cross (will be removed), a tick (will be kept) or a dash (not in this file), updated with the chosen clean-up. "Show all details" opens a short scrolling dialog with every detail in plain groups. "Show on a map" opens the browser only when the user clicks.
- **Photos**: metadata is rewritten without decoding or re-encoding the pixels. JPEG, PNG and WebP support the per-group choice; HEIC starts with **Everything** only, until per-group editing is reliable. The exact writer library is chosen when the story starts, against these fields.
- **Videos**: FFmpeg copies the streams (`-c copy`, no re-encoding), maps only video, audio and subtitle streams (`-map 0:v -map 0:a? -map 0:s?`), and clears metadata with `-map_metadata -1` (Everything) or `-metadata <key>=` per key (Recommended), with `-fflags +bitexact`. The runner guard applies (6.1).
- **Checks**: every output is read back; a test fails if any removed field, or a GPS data track, is still present. Fixtures include iPhone (HEIC, MOV), Android (JPEG, MP4), a GoPro video and an edited JPEG with history.
- **MCP**: `metadata_read` returns the groups for each file; `metadata_strip` takes `level` (`personal` or `everything`).

---

## 6. Sidecars

### 6.1 Runner

The `sidecar` crate starts a tool with fixed arguments (never through a shell), reads its output line by line and turns it into progress:

| Tool | Progress source |
| --- | --- |
| FFmpeg | `-progress pipe:1` gives `out_time_us`; the total duration is read from FFmpeg's own input analysis |
| yt-dlp | `--newline --progress --progress-template` with a JSON template (status, bytes downloaded, total, speed, time left), plus a `postprocess:` template for the merge, remux or MP3 step. yt-dlp prints the expected total before the download (`--print before_dl:`), so the picture and the sound share one bar from 0 to 99 that never goes back; the speed and the time left reach the interface, and the postprocess step reports a `finishing` state |
| qpdf | No progress: shown as "working" |

An operation describes a run with `Invocation`: options with `arg`, the job's files with `input` and `output`, a folder the tool names its own files in with `folder` (yt-dlp's `--paths`), and a web address with `link`, always last and after `--`. Every argument reaches the tool on its own (`std::process::Command`, never a shell). Every file path must be absolute, so it never starts with `-` and a tool never reads it as an option (`-input.mp4` arrives as `C:\Videos\-input.mp4`); this also keeps FFmpeg from reading a name such as `concat:a` as a protocol. A relative path is refused rather than prefixed. On Windows the tool starts without a console window.

The runner reports a percentage that only grows, 100 once the tool has finished, through a callback the operation connects to `JobContext::report`. Its errors are typed (`SidecarError`); the engine turns them into codes in one place (`engine::sidecar`): a missing, unpinned, altered or unstartable binary is `tool-missing`; a run that fails because the tool says it cannot use its input (FFmpeg's `Error opening input file`, or a required stream that `matches no streams`) is `file-damaged`, named after the file by the operation; a refusal by the guard or any other failed run `job-failed`. The app gives the engine its runner once at start (`sidecar::set_runner`).

**Guard before every start.** An operation builds the argument list, but the runner checks it before starting the tool, so a mistake in one operation cannot reach an original:

- The binary must match the SHA-256 that `deps/sidecars.json` pins for the target the app was built for. The manifest is embedded in the `sidecar` crate at build time and the binary is hashed before every start, so a sidecar replaced on disk is refused.
- The runner receives the job's inputs and outputs separately from the options. It refuses to start if a path is not absolute, or if an output already exists: a fresh path reserved by the output rules (section 5.2) cannot be an original.
- Options that write over a file are refused: `--replace-input` for qpdf; `-y` for FFmpeg (outputs are fresh paths that do not exist yet, so FFmpeg runs with `-n` and stops rather than overwrite).
- yt-dlp can run commands, read configuration and link lists from files and accepts shortened option names, so it gets an allow-list instead: only the options the app uses, written in full, each with the kind of value it may have (`--paths` an existing folder, `--output` a plain file name, never `-` or a path). A link is accepted only for yt-dlp, only as the last argument after `--`, and only `http` or `https`. yt-dlp always starts with `--ignore-config --no-plugin-dirs --no-js-runtimes --no-remote-components --no-playlist` and the app's FFmpeg as `--ffmpeg-location`.
- A refusal is an internal error, logged as `sidecar-unsafe-arguments` with the operation id, and fails the item with `job-failed` without touching any file.
- Tests run every preset of every operation through the guard, and check the originals' SHA-256 before and after (section 15).

### 6.2 Where sidecars live

- The installer ships each sidecar in the app's resources, named per target as Tauri requires (`ffmpeg-x86_64-pc-windows-msvc.exe`).
- Updated versions go to the data folder (`components/<tool>/<version>/<tool>[.exe]`). At start, the engine uses the newest **verified** version: the data folder if present, otherwise the bundled one. `components/<tool>/active.json` keeps the signed manifest (text and signature) that describes the version in use; at start its signature is checked again, and its version is used only if it is newer than the bundled one (`version` in `deps/sidecars.json`), since an app update may bring a newer one.
- The runner receives a downloaded version with `Runner::use_downloaded(tool, path, sha256)`, the SHA-256 taken from the signed manifest, never from the file. Clones of the runner share it, so the engine's runner follows an update made while the app runs. The file is hashed before every start like a bundled sidecar; a downloaded file that was removed or altered is never run, and the bundled one takes over (logged).
- A new version is downloaded into `<version>/<tool>[.exe].part`, checked (size, SHA-256), made executable on macOS and Linux, then renamed into place, so a half-written file never looks installed; `active.json` is replaced through a temporary file. The runner switches to it, then versions older than the one in use are removed (a newer folder holds a download to resume and is kept). Our own writes carry no quarantine attribute on macOS.
- Each sidecar's SHA-256 is checked when `scripts/fetch-deps` places it, before every start (6.1), and again before every update is activated. Installer signing (DIST-03) changes the bytes of a signed binary, so the pins checked at start must then be the hashes of the signed sidecars.
- The runner looks for `<folder>/<tool>[.exe]`: Tauri's `externalBin` copies `app/src-tauri/binaries/ffmpeg-<target>[.exe]` next to the app's executable under that name. `pnpm tauri dev` and the engine's tests use `Runner::fetched`, which reads `app/src-tauri/binaries/` directly under the target names `pnpm fetch-deps` gives them. `tauri.build.conf.json` sets `externalBin`, so `pnpm build` needs `pnpm fetch-deps` first. On Linux the `.deb` installs them in `/usr/bin` under these plain names, which can clash with the system's own packages; accepted for 0.1.

### 6.3 yt-dlp

- yt-dlp is not built: `deps/sidecars.json` pins the official release binaries (`yt-dlp.exe`, `yt-dlp_macos` for both Macs, `yt-dlp_linux`) with their SHA-256, checked against the release's `SHA2-256SUMS`, and its `source` (the release page). `update-sidecar-manifest` leaves an entry with a `source` as it is.
- Its errors are read from its `ERROR:` line into a few reasons (`LinkProblem`), which the engine maps to `link-unsupported`, `link-private` (private, removed or blocked), `network-error`, `js-runtime-needed` (a missing JavaScript runtime) and `download-refused` (HTTP 403); any other failure is `download-failed`. yt-dlp's own text is logged, never shown.
- The unfinished pieces of a download never reach the destination: yt-dlp is given `--paths <destination>` (home) and `--paths temp:<working folder>`, the latter the app's `unfinished-downloads` folder, checked by the guard as one `temp:<absolute existing folder>` argument. It downloads, resumes and merges there and moves only the finished file into the destination. Entries of the working folder older than 7 days are deleted at start-up; Settings → Storage counts the folder in Temporary and clears it except the pieces of a download that is running.
- Sites change often, so yt-dlp updates on its own schedule, without an app release.
- A download that fails for an unknown reason triggers an immediate manifest check and one retry of the same download in the same job, so a site change that a newer yt-dlp fixes succeeds without the person re-trying (DL-10).
- A GitHub workflow (`yt-dlp-watch.yml`, daily and by hand) watches yt-dlp releases: it checks the release's `SHA2-256SUMS` against yt-dlp's GPG signature (key pinned in `deps/yt-dlp-public-key.asc`) and each file against those sums, runs `--version` of each file on Windows, both Macs and Linux, builds `manifest.json` with `scripts/component-manifest.js`, signs it with minisign (secret `MANIFEST_SIGNING_KEY`), and uploads both to the `components` release. The app picks it up at its next update check (section 10.3).
- Recent yt-dlp versions need a JavaScript runtime (Deno) for some sites such as YouTube. It is not in the installer: `deps/deno.json` pins one Deno release per target (zip address, size and SHA-256, and the name, size and SHA-256 of the program inside), written by `scripts/pin-deno.js` and compiled into the app. It is never offered up front: only when a link analysis or a download fails with an `ERROR:` line that names the missing runtime does the engine report `js-runtime-needed`, and the screen then offers the download. Once the person agrees, the zip is downloaded through `socle-net`, checked, only the program is extracted (absolute and `..` entries refused, exact size), checked again and renamed into `components/deno/<version>/`. The runner hashes it before every yt-dlp start and adds `--js-runtimes deno:<absolute path>`; the guard accepts that option only from the runner, only for `deno[.exe]` by absolute path. yt-dlp's challenge scripts are bundled in its release binary, so `--no-remote-components` stays. Settings → Storage removes it with the other components.

---

## 7. Interface

### 7.1 Stack

| Layer | Choice |
| --- | --- |
| Framework | **React** + **TypeScript** (strict) + **Vite** |
| Components | **shadcn/ui**: menus, selects, dialogs, tabs, sliders, progress, tooltips… copied into `components/ui/` and adapted to the Socle design system |
| Behaviour | **Radix** primitives (under shadcn/ui): keyboard, focus, positioning, screen readers, `DirectionProvider` for right to left |
| Styling | **Tailwind CSS v4**, with the Socle design tokens as CSS variables (`--primary`, `--accent`, `--radius`…), light and dark |
| Motion | **Motion** (formerly Framer Motion) for short transitions: panels, queue items, results |
| Notifications | **Sonner** (in shadcn/ui) |
| Command palette | **cmdk** (in shadcn/ui): Ctrl/Cmd+K to find a tool by typing |
| Icons | **Lucide** (ISC licence), imported one by one |
| State | **Zustand** for app state (queue, settings); job events from Rust update the store |
| Navigation | **TanStack Router** (typed routes): Home, tool screen, Queue, Recent, Settings, About |

- The default shadcn/ui look is not kept as is: every component is restyled with the Socle tokens (Pine and Pink, Hanken Grotesk, the radii of the logo) from the design system and the mock-ups.
- **Desktop feel**: no text selection outside content, default cursor on controls, keyboard shortcuts, short transitions, no web-page scrolling effects.
- **Bindings**: `app/src-tauri/src/bindings.rs` writes `bindings.ts`: one typed function per command, from the same list that registers the commands with Tauri, and every type they use plus the option types, described by `ts-rs`. It runs at each start of `pnpm tauri dev` and with `pnpm bindings`. `tauri-specta` was planned but has no stable release for Tauri 2. The interface never calls Tauri by string name.

### 7.2 Screens and behaviour

- **Drop anywhere**: Tauri's window drag-and-drop event gives real file paths (the webview's own drop event does not). The interface listens to it with `getCurrentWebview().onDragDropEvent` (allowed by `core:default`): `enter` and `leave` light the drop zone, `drop` sends the paths to `classify_files`. Files are classified by kind and the matching tools are suggested; on a tool screen, the files it accepts are added and the others are listed as skipped. A dropped folder is not opened: it is listed with the files that could not be read. Rust receives the same native event (`WindowEvent::DragDrop`), which is where dropped paths will be recorded once the rule on paths from the interface (§12) is enforced (FND-12).
- **Reordering in a list** (Merge PDF, Images to PDF): with Tauri's file drop on, WebView2 on Windows does not deliver the webview's own HTML5 drag events, so rows are reordered with pointer events and with the keyboard (Move up, Move down), never with HTML5 drag and drop. File drop stays on: it is the only way to get real paths.
- **Home**: the drop zone and the "What do you want to do?" field share one card; the field searches the tool catalog and shares its matcher (`lib/search.ts`) with the command palette.
- **Tool catalog**: `lib/catalog.ts` lists the tool screens of the version being built, by category; the sidebar, Browse, the category pages, the Home field and the palette all read it. Each tool has a name, a description and everyday search words as Fluent keys (`tool-<id>-name`, `-description`, `-keywords`), so search works in every language. A tool enters the catalog in the version it ships, which is how later tools stay hidden. The engine registry stays the source of truth for what runs: when a tool's operation is built, its story links the screen to its operation id (such as `image_convert`), starting with IMG-01.
- **Welcome**: shown once: `welcome_seen` in the settings is set by "Get started" or by dropping files on it. The interface shows no screen until the settings are loaded, then the splash (every launch, the first included), so Home never appears before Welcome. Plays the brand animation once, with no replay, (`assets/brand/animated-on-light.svg` or `animated-on-dark.svg`; the still symbol when reduced motion is on) and offers the language menu.
- **Back navigation**: the router keeps a short history; the Back button above a tool returns to the previous screen and shows its name.
- **Language menu**: languages listed by their own name, from the folders present in `locales/`; no codes, no translated names.
- **Theme**: the interface sets `data-theme` on the page from the saved choice (System follows `prefers-color-scheme`). Rust applies the same choice to the window at start and on each save (`AppHandle::set_theme`, `None` for System), so the title bar matches; on Windows the webview's `prefers-color-scheme` follows the window theme.
- **Tool screen**: the inputs, the options from the tool's struct (with defaults), the output folder, one action button. Advanced options are folded.
- **Queue**: a panel that can stay open while the user works elsewhere; "Show in folder" when a job is done.
- **Sidebar**: Pine, collapsible to icons only (button at the top, Ctrl/Cmd+B); the state is remembered in the settings. Collapsed, each item shows its name in a tooltip.
- **Branding**: window title "Socle Tools"; the Socle symbol and "Socle Tools" at the top left of the sidebar (the symbol alone when the sidebar is collapsed); the full lockup on the welcome screen and in About.
- **Right to left**: logical CSS properties everywhere (`margin-inline-start`, not `margin-left`); `dir` set from the language.
- **Accessibility**: every action reachable by keyboard, visible focus, labels for screen readers, WCAG 2.1 AA contrast, reduced motion respected.

### 7.3 Commands and events

| Commands (interface → Rust) | Events (Rust → interface) |
| --- | --- |
| `list_tools`, `classify_files` | `job-progress`, `job-item-state`, `job-done`, `job-failed` |
| `start_job`, `cancel_job`, `list_jobs`, `clear_finished` | `files-opened` (files opened with the app) |
| `get_settings`, `set_settings` | `update-available`, `download-progress` |
| `pick_files`, `pick_folder`, `reveal_in_folder` | `mcp-request-confirmation` |
| `install_module`, `remove_module`, `check_updates`, `apply_update` | `module-ready` |
| `mcp_connect_client`, `mcp_log` | |

`reveal_in_folder` opens the file manager with a result selected (`tauri-plugin-opener`, called from Rust). It accepts only a file that a job still in the queue produced (`path-not-allowed` otherwise, `output-missing` when it was moved or deleted since). Each item carries the size of its original and each output its size once written, so the queue shows what a job saved without reading the files again.

---

## 8. FFmpeg reduced build

FFmpeg is built from source for each target with only what the features need. Built with `--disable-everything`, then the components below are enabled. Target size: about 25 to 35 MB per platform. GPL build, compatible with the project's GPL-3.0.

- **Base flags** (`deps/build-ffmpeg.sh`): `--enable-gpl --enable-version3` (GPL-3.0-or-later), `--disable-autodetect` so that no library of the build machine slips in (it also turns threads off, so `--enable-pthreads`, or `--enable-w32threads` on Windows, turns them back on), static libraries only, no debug symbols, no documentation.
- **Libraries**, built from pinned sources into each binary: x264, libvpx (VP9 encoder only), LAME, Opus, libogg and libvorbis, dav1d. qpdf is built with zlib and libjpeg-turbo and its own native crypto.
- FFmpeg itself adds a few filters its command line always needs (`crop`, `hflip`, `vflip`, `rotate`, for rotated videos).
- **Systems**: each target is built natively on its own GitHub runner (Windows with MSYS2 MinGW-w64, macOS Apple Silicon and Intel with a minimum of macOS 13, Linux in an Ubuntu 22.04 container so the binaries run on every supported distribution).

| Part | Enabled |
| --- | --- |
| **Programs** | `ffmpeg` only (no `ffplay`, no `ffprobe`) |
| **Video encoders** | `libx264` (H.264: MP4, MOV, MKV and all compression presets), `libvpx-vp9` (WEBM), `mpeg4` (AVI) |
| **Audio encoders** | `aac` (native), `libmp3lame` (MP3), `libopus` (Opus, WEBM audio), `libvorbis` (OGG), `flac`, `alac` (M4A lossless), `pcm_s16le`, `pcm_s24le` (WAV) |
| **Video decoders** | `h264`, `hevc` (phone videos), `vp8`, `vp9`, `libdav1d` (AV1), `mpeg4`, `msmpeg4v3`, `mpeg1video`, `mpeg2video`, `mjpeg`, `prores`, `wmv1`, `wmv2`, `wmv3`, `vc1`, `theora` |
| **Audio decoders** | `aac`, `mp3`, `mp3float`, `opus`, `vorbis`, `flac`, `alac`, `pcm_*`, `ac3`, `eac3`, `wmav1`, `wmav2`, `amrnb`, `amrwb` |
| **Demuxers** (input containers) | `mov` (MP4, MOV, M4A, 3GP), `matroska` (MKV, WEBM), `avi`, `mpegts`, `mpegps`, `flv`, `asf` (WMV), `mp3`, `aac`, `wav`, `flac`, `ogg`, `amr`, `ac3`, `eac3` |
| **Muxers** (output containers) | `mp4`, `mov`, `ipod` (M4A), `matroska`, `webm`, `avi`, `mp3`, `wav`, `flac`, `ogg`, `opus`, `adts` (AAC) |
| **Parsers** | `h264`, `hevc`, `vp8`, `vp9`, `av1`, `mpeg4video`, `mpegvideo`, `aac`, `mpegaudio`, `ac3`, `flac`, `opus`, `vorbis` |
| **Bitstream filters** | `aac_adtstoasc`, `h264_mp4toannexb`, `hevc_mp4toannexb`, `vp9_superframe` |
| **Filters** | `scale`, `fps`, `format`, `setsar`, `pad`, `transpose`, `trim`, `atrim`, `setpts`, `asetpts`, `aresample`, `aformat`, `null`, `anull` |
| **Protocols** | `file`, `pipe` only (`--disable-network`: FFmpeg never goes online; yt-dlp does the downloading) |
| **Left out** | Hardware encoders (they need drivers; the app must work on any computer), network protocols, devices, subtitles burning, ffprobe |

**Conversion** (`media_convert`, `crates/engine/src/media_convert.rs`)

Every target maps the first video stream and the first audio stream if any (`-map 0:v:0 -map 0:a:0?`), crops an odd width or height by one pixel (`crop=trunc(iw/2)*2:trunc(ih/2)*2`), writes 8-bit 4:2:0 (`-pix_fmt yuv420p`) and names the muxer with `-f`, since the reserved output ends in `.part`. FFmpeg keeps the input's timestamps and applies its rotation. A file whose container is already the target's and whose first video and audio streams already carry the target's codecs is refused with `same-format` (read with one describe probe, never by extension alone, so a phone's HEVC MOV still converts to a smaller H.264 MOV).

| Target | Video | Audio | Container |
| --- | --- | --- | --- |
| MP4, MOV | `libx264 -preset medium -crf 20` | `aac -b:a 192k` | `-movflags +faststart` |
| MKV | `libx264 -preset medium -crf 20` | `aac -b:a 192k` | |
| WEBM | `libvpx-vp9 -crf 31 -b:v 0 -deadline good -cpu-used 4 -row-mt 1` | `libopus -b:a 128k` | |
| AVI | `mpeg4 -q:v 3 -tag:v XVID` | `libmp3lame -b:a 192k` (constant bitrate) | |

**Audio conversion** (`audio_convert`, `crates/engine/src/audio_convert.rs`)

Keeps the first sound only (`-map 0:a:0 -vn`) and the file's metadata (`-map_metadata 0`), and names the muxer with `-f`, since the reserved output ends in `.part`. A file already in the target format is refused (`same-format`); an AAC source to AAC or M4A is copied (`-c:a copy`) rather than re-encoded.

| Target | Audio | Muxer |
| --- | --- | --- |
| MP3 | `libmp3lame -q:a 2` (VBR) | `mp3` |
| AAC (.aac) | `aac -b:a 192k` | `adts` |
| M4A | `aac -b:a 192k` | `ipod` |
| OGG | `libvorbis -q:a 5` | `ogg` |
| FLAC | `flac` (lossless) | `flac` |
| WAV | `pcm_s16le` (16-bit PCM) | `wav` |

**Compression presets**

| Preset | Video | Audio | Method |
| --- | --- | --- | --- |
| For a message | H.264, up to 720p | AAC 128 kb/s | Quality-based (CRF 28) |
| For an email | H.264, up to 720p | AAC 96 kb/s | Target size 18 MB, two passes, bitrate computed from the duration |
| Target size | H.264, up to 720p | AAC 96 kb/s | Target size chosen by the user, two passes, floors at the watchable bitrate |
| Lighter, same resolution | H.264, same resolution | AAC 128 kb/s | Quality-based (CRF 28) |
| Custom | Resolution, quality or target size chosen by the user | | |

The exact arguments per preset live in `crates/engine/src/media/presets.rs` and have a test each.

**Source code of the sidecars**

FFmpeg is distributed as a GPL build, so every release must give access to the exact source it was built from. The same is done for qpdf, as good practice. PDFium is not built: see "PDFium" below.

- `deps.yml` publishes, in the same `deps-<date>` release as the binaries: the source archive of each FFmpeg and qpdf version used and of every library built into them (x264 as a `git archive` of its pinned commit), the libheif and libde265 archives linked into the app itself (LGPL-3.0) with the vcpkg ports that build them, patches included (a `git archive` of the pinned vcpkg commit), the build scripts and configure flags from `deps/`, and `SHA256SUMS` for every file. The archives are the ones pinned in `deps/sources.sh`, checked against their SHA-256 before any build. It then opens a pull request that pins the new binaries in `deps/sidecars.json` (`scripts/update-sidecar-manifest`).
- The app's release notes and `THIRD_PARTY_LICENSES` link to that `deps-<date>` release, so the source matches the binaries shipped, version for version.
- `deps/sidecars.json` says which binaries a release ships. `scripts/fetch-deps` downloads the binaries of one target from it and checks them; the `sidecar` crate embeds it for the guard (6.1). `scripts/third-party-licenses` lists the sidecars that have at least one target and refuses a `sourceRelease` that is not a GitHub `deps-<date>` release; when none has a target yet (`sourceRelease` is then `null`), the notices say that no program is bundled:

  ```json
  {
    "sourceRelease": "https://github.com/<owner>/socle-tools/releases/tag/deps-2026-12-01",
    "sidecars": [
      {
        "name": "FFmpeg",
        "binary": "ffmpeg",
        "version": "8.1.4",
        "license": "GPL-3.0-or-later",
        "licenseFile": "licenses/ffmpeg.txt",
        "targets": {
          "x86_64-pc-windows-msvc": {
            "url": "https://github.com/<owner>/socle-tools/releases/download/deps-2026-12-01/ffmpeg-x86_64-pc-windows-msvc.exe",
            "sha256": "<64 hex digits>"
          }
        }
      }
    ]
  }
  ```

  `licenseFile` is relative to `deps/`.
- `deps/libraries.json` lists the C libraries linked into the app itself (libheif, with libde265 and dav1d in its licence file), which cargo-about cannot see; `scripts/third-party-licenses` adds them under "Libraries built into the app" with the same `name`, `version`, `license` and `licenseFile` fields, and a `source` line when the entry has one.
- These archives are never deleted while a release that uses them is still downloadable.

**PDFium**

- PDFium is downloaded prebuilt from the `pdfium-binaries` project (one GitHub release per Chromium branch), not built by `deps.yml`. Its entry in `deps/libraries.json` pins the release (`chromium/8125`, matching the `pdfium_8125` API of `pdfium-render`), its source (`source`: the PDFium branch on googlesource) and the build it comes from (`build`), and per target the archive's address and SHA-256, the file to take from it (`member`) and that file's SHA-256 (`librarySha256`).
- `scripts/fetch-deps` downloads the archive, checks its SHA-256, extracts only the library (`pdfium.dll`, `libpdfium.so`, `libpdfium.dylib`), checks it too and places it in `app/src-tauri/libraries/`. It fetches the libraries before the sidecars, since they are pinned even while the sidecars are not. The folder holds one target at a time.
- `tauri.build.conf.json` bundles `libraries/*` under `libraries/` in the app's resources; the app gives that folder to the engine at start (`pdfium::set_library_folder`). `pnpm tauri dev` does not bundle it, so a debug build reads `app/src-tauri/libraries/` directly, and the engine's tests read the same folder.
- `deps/licenses/pdfium.txt` is made from the release's `LICENSE` and `licenses/` files: PDFium (BSD-3-Clause, with Apache-2.0 parts), the MIT packaging, and the libraries built into it (FreeType, ICU, libjpeg-turbo, OpenJPEG, libpng, zlib, lcms, HarfBuzz, Abseil, Highway and others).

---

## 9. MCP server (potential improvement)

Note (2026-12-09): AI assistants are out of every release and kept as a potential improvement. The `mcp` crate stays as it is and nothing is built on it until the maintainer brings it back; this section describes the intended design.

### 9.1 How an assistant reaches the app

The MCP server runs **inside the app**, listening on a local socket only the current user can open (a Unix socket in the user's runtime folder, or a named pipe restricted to the user on Windows, through `interprocess`). The assistant starts `socle-tools --mcp`, which only copies bytes between its stdio and that socket.

This keeps one queue, one log, and confirmation dialogs in the app, whether the user or an assistant started the job.

```mermaid
sequenceDiagram
  participant A as AI assistant
  participant B as socle-tools --mcp (bridge)
  participant S as App: MCP server
  participant Q as Job queue
  participant U as App window
  A->>B: start process (stdio)
  B->>S: connect local socket
  alt app not running
    B->>B: start socle-tools --background, wait for socket
  end
  alt MCP disabled in Settings
    S-->>A: error "Turn on AI assistants in Socle Tools settings"
  end
  A->>S: tools/call pdf_compress {paths, options}
  S->>S: check paths are inside allowed folders
  S->>Q: enqueue job (source: assistant)
  Q-->>A: progress notifications
  Q-->>S: outputs
  S->>S: write MCP log entry
  S-->>A: result {output paths, sizes}
  Note over S,U: media_download and module installs first ask the user in the window
```

### 9.2 Tools

- MCP tools are **generated from the operation registry**: the tool name is the operation id, the input schema is the options schema plus `paths` (and `output_folder`).
- A tool appears only when its operation is available: `transcribe` appears once the Transcription module is installed.
- Results return output paths, sizes and short summaries (pages, duration), never file contents, except for text-extraction tools (`ocr_extract_text`, `transcribe`) whose result is the text.

### 9.3 Safety

| Rule | Implementation |
| --- | --- |
| Off by default | The server refuses connections until the user turns it on |
| Allowed folders | Each path is made absolute and resolved (symbolic links included) before checking it is inside an allowed folder; anything else is refused. Network share and device paths are refused with `path-not-local` before resolving, since resolving a share path already connects to the server (§12) |
| Confirmation | `media_download` and module installs send `mcp-request-confirmation` to the window and wait for the user's answer, unless that assistant's permission for the kind of action is "Always allow". Each MCP tool declares its kind (`process-files`, `download`, later `install-module`…); permissions are stored per MCP client and per kind in `settings.json`, and a new kind defaults to "Ask every time" |
| Log | Every call is stored in SQLite: time, client name, tool, paths, result; visible in Settings → AI assistants |
| One-click connect | Writes the `socle-tools --mcp` entry into the client's configuration file, after showing what will be added |
| Local HTTP (0.6) | Streamable HTTP on `127.0.0.1`, off by default, random token required |

---

## 10. Downloads on slow connections

The app is built to be downloaded and kept up to date on slow, expensive or unstable connections.

### 10.1 First download

- **One installer per system and processor** (Windows x64, macOS Apple Silicon, macOS Intel, Linux x64; ARM builds later), instead of one large universal file.
- **Strong compression**: NSIS with solid LZMA on Windows, compressed DMG on macOS, AppImage with zstd, `.deb` with xz.
- **No AI model in the installer before 0.4**, and only the small ones after (about 15 MB in total).
- **Resumable**: GitHub Releases and the mirrors support resuming a cut download; an official `.torrent` and a portable `.zip` (copyable by USB key) come with every release.

### 10.2 Downloader inside the app

Used for updates, components (yt-dlp, Deno) and modules:

- **Resume**: data is written to a `.part` file; after a cut, the download continues with an HTTP `Range` request from where it stopped, even after the app restarts.
- **Retries** with growing delays, then the next mirror in the list.
- **One download at a time** by default, so it does not saturate the connection; pause and resume from the interface.
- **Metered connection**: a setting that pauses all automatic downloads (detected automatically on Windows, set by hand elsewhere). On Windows the connection cost comes from WinRT (`NetworkInformation`): a data plan (fixed or variable cost), roaming or over the limit counts as metered. The setting for other systems comes with its interface.
- **HTTPS only**, redirects included; certificates are checked against the system's store (`ureq` with `rustls`, the `ring` provider and `rustls-platform-verifier`). Each address is tried three times, after 2 then 4 seconds, then the next one. What is read from the network has a size limit: 64 KB for a manifest, the manifest's size for a file.
- **Offline import**: any update, component or module file can be imported from a USB key and goes through the same checks.

### 10.3 Updates

**The app updates itself from 0.1** as a full signed package, never forced. The check reads a fixed `latest.json` on the `updates` release — `https://github.com/socle-hq/socle-tools/releases/download/updates/latest.json` — at start and every 24 hours while the app runs, never on a metered connection, and when the person presses "Check for updates" in Settings → About. A found update appears as a quiet line in the sidebar; clicked, a dialog shows its version, size and notes with Update and Later. Update downloads with a progress bar; the Tauri updater checks the package's signature against its own public key built into the app (a key separate from the minisign manifest key), and a package that does not match is refused with a plain message and nothing is installed. When the download is checked and ready, the dialog offers "Restart to update"; nothing restarts without the click. Updates are full packages for now — lean packages that exclude the sidecars are UPD-02, in 0.2. On Linux, only an AppImage can update itself in place; a `.deb` install is offered the download page instead. The updater plugin, in `app/src-tauri/` only, connects to the update address and starts the installer: the one accepted exception to "only `net` opens connections and only `sidecar` starts processes".

**Components** are the parts that must change faster than the app: yt-dlp, and Deno when a site needs it. They have their own version and update from the signed manifest below. FFmpeg, qpdf and PDFium change a few times a year and come with each app version. Modules (0.5) use the same manifest.

```mermaid
flowchart TB
  M["manifest.json + manifest.json.minisig<br/>(versions, sizes, SHA-256, mirror URLs)"] --> V{"Signature valid?<br/>key built into the app"}
  V -- no --> X["Ignore, keep current versions"]
  V -- yes --> C["Compare with installed versions"]
  C --> A["App update<br/>Tauri updater, signed"]
  C --> Y["Component update<br/>yt-dlp, Deno"]
  C --> D["Module update"]
  A & Y & D --> O["Offered with its size<br/>never forced"]
  O --> DL["Resumable download"] --> H{"SHA-256 matches?"}
  H -- no --> R["Delete, report"]
  H -- yes --> I["Activate"]
```

- The **app**, each **component** and each **module** have their own version.
- **No lean app updates** (decision of 2026-12-18). An app update is the full signed package, sidecars included: FFmpeg and qpdf change rarely, and a second update path for them would add a way for the video and PDF tools to break. Reconsidered only if update size becomes a real problem for users.
- The **manifest** is a small JSON file signed with minisign; the public key is compiled into the app (`deps/manifest.pub`). It is fetched at most once a day, and never on a metered connection.
- Address: `https://github.com/socle-hq/socle-tools/releases/download/components/manifest.json`, and the same with `.minisig`. Format (schema 1): `{ "schema_version": 1, "components": { "yt-dlp": { "version": "2026.12.01", "targets": { "<target>": { "size": …, "sha256": "…", "urls": ["https://…"] } } } } }`. Sections other than `components` are ignored, so a later manifest can add the app and modules; a component is read only when asked for and strictly (unknown fields refused), so a new shape for Deno cannot break yt-dlp. A version is one to four numbers separated by dots (it is also a folder name). A manifest whose version is not newer than the one in use changes nothing, so an older signed manifest served again cannot downgrade.
- The check runs on a background thread started after the app's start-up; it wakes every hour and fetches the manifest when the last fetch (saved as `components_checked_at` in `settings.json`) is a day old. A check that could not reach the server is tried again the next hour. Its errors are logged, never shown: the current version keeps working.
- Freeing the downloaded components in Settings → Storage forgets the saved check, so the watcher fetches them again within the hour rather than a day later (DL-10).

### 10.4 Modules

- The catalogue of modules (name, version, size, SHA-256, URLs, minimum app version) is built into the signed app; a newer catalogue can arrive through the signed manifest.
- Install: confirm → download → check SHA-256 → unpack to `modules/<name>/<version>/` → check again → activate. Fingerprints are checked again at every load.
- Accepted model formats: `.onnx`, `.gguf`, whisper.cpp `.bin`, `.rten`. Anything else is refused.

---

## 11. Data on disk

Folders come from the operating system's standard locations (Tauri path API):

| Folder | Content |
| --- | --- |
| Config | `settings.json` (with a schema version and migrations) |
| Data | `components/`, `modules/`, `socle-tools.db` (SQLite: job history, MCP log, download state) |
| Cache | `temporary/`: temporary files for multi-step jobs (two-pass video, PDF page images); cleaned at start. On Windows the cache folder is also the local data folder (webview data, logs), so only `temporary/` is ever cleaned |
| Logs | Technical logs (`tracing`) in `app_log_dir`: one file a day, the last 7 kept; `info` level in releases, `debug` in development; never file contents, paths only at debug level |

The portable `.zip` version keeps all of these next to the executable.

**Versions and migrations.**

- `settings.json` carries `schema_version`. Every field has a default, so a file from an older version keeps its choices and gains the new fields; it is then rewritten with the current version. A file from a newer version is read but never written, and changes are refused (`settings-newer-version`). A file that cannot be read is moved to `settings.broken.json` and the defaults are used. Every write goes to a temporary file in the same folder, then is renamed over `settings.json`.
- The database's schema is a list of steps in the `store` crate, only ever appended. SQLite's `user_version` counts the steps applied, so each runs once, in its own transaction with its version number. A database with more steps than the app knows, written by a newer version, is never changed: it is kept aside as `socle-tools.newer.db` with its companion files, and a new database is created.
- The `temporary` folder is emptied at each start without following links. A failure there is logged and does not stop the app.
- When the settings or the database cannot be opened, the app shows a system dialog in the system language (texts from `locales/`, embedded at build time), with the technical details to report, then quits.

**Storage screen.** Settings → Storage measures each folder above by category (cache, job history, assistant activity, logs, downloaded components) and clears one or all of them. The app, the bundled sidecars and `settings.json` are listed as essential and are never removed; user files and outputs are outside these folders and are never touched.

---

## 12. Security

| Area | Measure |
| --- | --- |
| Webview | Strict CSP (`default-src 'self'`), no remote content, no `eval` |
| Tauri permissions | Capabilities allow only the app's own commands; the file system and shell plugins are not exposed to the interface |
| Paths from the interface | Only paths the user dropped, picked or opened with the app are accepted; Rust records them itself and refuses others with `path-not-allowed` (FND-12) |
| Network and device paths | Network share paths (`\\server\share\…`) are accepted when the user chooses them and refused from an AI assistant with `path-not-local`, before any connection (enforced in MCP-03), because Windows sends the user's sign-in identity to the server a path names. Device paths (`\\.\…`, `\\?\GLOBALROOT\…`) are refused everywhere |
| Sidecars | Fixed argument lists, no shell, paths escaped, versions verified |
| Archives | Extraction refuses absolute paths and `..` |
| Downloads | HTTPS only, minisign manifest, SHA-256 per file, Tauri updater signature for the app |
| Code signing | Windows through SignPath.io; macOS Developer ID signature and notarisation (Apple Developer account, paid before 0.2) |
| Dependencies | `cargo-deny` (licences and advisories), `cargo audit`, Dependabot, `npm audit` |

---

## 13. Translations

- `locales/<lang>/main.ftl`, English as source. The interface loads the user's language and English as fallback (`@fluent/bundle`); Rust uses `fluent-bundle` for native texts (tray menu, system notifications, dialogs), in the language saved in Settings, else the system language, with the same English fallback. The start-up failure dialog uses the system language when the failure comes before the settings are loaded.
- Error codes from the engine map to Fluent messages: `error-pdf-encrypted = This PDF is protected by a password.`
- Sizes, numbers and dates are formatted with `Intl` in the interface, and with `icu` in Rust once a native text shows one (none does yet).
- `scripts/check-locales` fails CI on a key missing from English and reports keys missing elsewhere.
- Weblate opens pull requests for community translations (from 0.6).

---

## 14. Build and release

### Supported systems

| System | Versions | Webview |
| --- | --- | --- |
| Windows | 10 (22H2) and 11, x64 (ARM64 later) | WebView2 (Chromium, kept up to date by Windows) |
| macOS | 13 Ventura or later, Apple Silicon and Intel | WKWebView, which follows the installed Safari; Safari 16.4 or later |
| Linux | Ubuntu 22.04+, Debian 12+, Fedora 39+, x64 | WebKitGTK 4.1, version 2.40 or later |

- The interface targets the oldest of these webviews: the CSS baseline is the one Tailwind CSS v4 requires (Safari 16.4, Chrome 111), which covers `color-mix()`, `:has()` and cascade layers used by the design system. A feature newer than that baseline needs a fallback.
- Raising a minimum version is a decision recorded in `docs/dev/PLAN.md` §14.

### Workflows

| Workflow | What it does |
| --- | --- |
| `ci.yml` | On pull requests, on Windows, macOS and Linux: `cargo fmt`, `clippy`, engine tests on fixtures, interface type check and tests, licence check (`pnpm check-licenses`: `cargo-deny` and the npm packages), locale check. Runs in two stages (below). On `dev`, and when run by hand on any branch, it also builds each system's installers and keeps them as artifacts for 7 days, to try by hand |
| `deps.yml` | Run by hand. Builds FFmpeg (configuration from section 8) and qpdf per target, publishes them to a `deps-<date>` release with SHA-256 sums, together with their source archives and build scripts (section 8), and opens a pull request pinning them in `deps/sidecars.json`. PDFium is not built here: it is downloaded prebuilt and pinned in `deps/libraries.json` (section 8) |
| `yt-dlp-watch.yml` | Watches yt-dlp releases, verifies and tests them, publishes a new signed manifest |
| `release.yml` | On a version tag `v<version>` matching `package.json`: on Windows x64, macOS Apple Silicon, macOS Intel and Linux x64 (Ubuntu 22.04, the oldest supported), sets up like `ci.yml`, fetches the verified sidecars and PDFium, builds with `pnpm build` (`tauri.build.conf.json`: notices and `externalBin`), checks that the sidecars run from the build, flags in the run any installer above 100 MB (PLAN §9; the AppImage, which carries its own WebKitGTK, is about 140 MB), then publishes a GitHub release with the installers, `SHA256SUMS`, `THIRD_PARTY_LICENSES.txt` and the notes in `.github/release-notes.md` (how to open an unsigned build, link to the sidecars' sources). The build adds `tauri.updater.conf.json`, so it also makes the update packages (the NSIS installer, the AppImage and the macOS app as `.app.tar.gz`), each signed with the updater key (`docs/dev/UPDATER-KEY.md`, secrets `TAURI_SIGNING_PRIVATE_KEY` and its password); `scripts/updater-manifest.js` then writes `latest.json` (version, and for each target the package address, signature and size) and replaces it on the fixed `updates` release, the address the app checks. Started by hand (`workflow_dispatch`), it builds and checks the same installers and keeps them as artifacts of the run, without a tag or a release, to try them on each system first. Later: signing (SignPath, Apple notarisation, DIST-03), lean update packages (UPD-02), mirrors |

Release artifacts per version: installers, portable `.zip`, update packages, `.torrent`, `SHA256SUMS`, `manifest.json` and its signature.

### Keeping CI fast

The repository is public, so GitHub's standard runners cost nothing; the aim is a short wait, not saving minutes.

- **Two stages.** A quick job on Linux runs `cargo fmt --check`, `clippy`, the TypeScript type check, lint and the locale check (one to two minutes). The tests and builds on Windows, macOS and Linux start only if it passes.
- **Caches.** `Swatinem/rust-cache` for Cargo builds and the pnpm store cache through `actions/setup-node`, keyed on the lock files; verified sidecars are cached by their SHA-256.
- **Drafts run the quick job only.** Pull requests are opened as drafts; each push to a draft runs the quick job. Marking it ready for review runs the three systems; GitHub never merges a draft, so that check always runs before a merge.
- **Installers only where they are tried.** Pull requests run `pnpm check` without building installers. Pushes to `dev` build them, and `ci` can be run by hand on any branch (Run workflow) to get them before a merge.
- **Documentation-only changes skip the builds.** A pull request that changes only Markdown files (`**/*.md`, `docs/dev/backlog/**`) runs the quick job alone. A last job, `ci`, passes when the quick job passed and the builds passed or were skipped; it is the only check branch protection requires, so such a pull request can still merge.
- **Superseded runs are cancelled.** A new push to the same pull request cancels the run in progress (`concurrency` with `cancel-in-progress`).
- **One setup for every job.** `.github/actions/setup` installs the Linux packages, Node.js, pnpm and Rust, and builds libheif through vcpkg at the commit pinned in `deps/sources.sh` (static, libde265 and dav1d, no x265), as on a Windows development computer; vcpkg's built packages are cached by that commit and the triplet.

---

## 15. Tests

| Level | Tool | What is checked |
| --- | --- | --- |
| Engine | `cargo test` with files in `fixtures/` | Each operation on normal, large, unusual and broken files; outputs open, have the expected format, pages and duration; originals unchanged (hash before and after) |
| Output rules | Unit tests | No overwrite, atomic write, numbering, cancel leaves nothing behind |
| Bindings | `cargo test` | The committed `bindings.ts` matches what the commands and types generate; a stale file fails and names `pnpm bindings` |
| Sidecars | Integration tests | Each preset's arguments produce a valid file; progress parsing on recorded outputs |
| MCP (not built, §9) | `rmcp` client in tests | Every tool through the protocol; paths outside allowed folders refused; disabled server refuses |
| Downloader | Local test server | Resume after a cut, bad signature refused, bad SHA-256 refused, mirror fallback |
| Interface | Vitest + React Testing Library | Components, stores, RTL layout |
| End to end | WebdriverIO + `tauri-driver` (Windows, Linux) | Drop files, run a job, see it done, find the output |
| Performance | Benchmarks in CI (weekly) | 1 GB video, 500-page PDF, 200 photos: the interface stays responsive |

### Checking the three systems

Development happens mostly on one system (the maintainer's is Windows). CI tests the same code on Windows, macOS and Linux for every pull request ready for review, but it does not see how the interface looks, and `tauri-driver` has no macOS support, so end-to-end tests run on Windows and Linux only.

| When | Check | How |
| --- | --- | --- |
| Every pull request ready for review | Rust and interface tests on the three systems | CI |
| Every merge into `dev`, or by hand on a branch | Installers of the three systems | CI (artifacts, 7 days) |
| Interface changes, from time to time | The Linux build looks and behaves like the Windows one | The AppImage built by CI, opened in WSL2 (WSLg) on Windows 11, or on a Linux computer |
| Before every release | The macOS build: Welcome, Home, one tool of each family, Queue, Settings, AI assistants, light and dark, drag and drop, Cmd shortcuts | A real Mac (borrowed, rented in the cloud, or a tester), from the release candidate built by CI |
| Before every release | The Windows and Linux installers install, start, update and uninstall cleanly | The installers built by CI |
