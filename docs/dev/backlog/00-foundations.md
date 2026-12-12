# Foundations

Personas: maintainer  
Goal: the base every feature stands on: workspace, engine, queue, output rules, sidecars, bindings, storage, translations and licence checks.

| ID | Story | Release |
| --- | --- | --- |
| FND-01 | Workspace and local quality gates | 0.1 |
| FND-02 | Operation registry and file detection | 0.1 |
| FND-03 | Job queue with progress and cancel | 0.1 |
| FND-04 | Output rules: never overwrite, atomic write | 0.1 |
| FND-05 | Sidecar runner and verified dependencies | 0.1 |
| FND-06 | Typed bindings between Rust and the interface | 0.1 |
| FND-07 | Settings file and local database | 0.1 |
| FND-08 | Translations in English and French | 0.1 |
| FND-09 | Licence checks and third-party notices | 0.1 |
| FND-10 | Technical logs | 0.1 |
| FND-11 | CI on three systems | 0.1 |
| FND-12 | Accept only the paths the user gave | 0.1 |
| FND-13 | Image engine on macOS and Linux | 0.1 |
| FND-14 | Check PDFium when the app starts | 0.1 |
| FND-15 | Reference fixtures | 0.1 |

---

### FND-01 Workspace and local quality gates
Release: 0.1 · Persona: maintainer · Status: done · Depends on: —

As a maintainer, I have a Rust workspace and a Tauri + React app that build and pass every check on my Windows computer with one command, so that each change is verified before it is merged.

- Given a fresh clone on Windows, when I run the documented setup (DEVELOPMENT §2, §3), then `pnpm tauri dev` starts the app.
- Given a change, when I run `pnpm check`, then `cargo fmt --check`, `clippy` with warnings as errors, Rust tests, the TypeScript type check, lint, interface tests and the locale check run, and any failure stops it.
- Given the repository, when I look at it, then it follows the layout of ARCHITECTURE §3 (`crates/engine`, `sidecar`, `mcp`, `net`, `store`, `app/src-tauri`, `app/ui`, `locales`, `fixtures`), and the resources already in `app/` (icons, brand, fonts, styles) are kept.

Refs: PLAN §11 · ARCHITECTURE §3 · DEVELOPMENT §3

### FND-02 Operation registry and file detection
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-01

As a maintainer, I declare each feature once as an operation, so that the interface, the MCP server and the tests all read the same list.

- Given an operation implementing the `Operation` contract, when it is registered, then `list_tools` returns it with its id, accepted file kinds and options schema.
- Given a file named `photo.jpg` that is really HEIC, when it is classified, then its kind is HEIC (detected from content, not the extension).
- Given an options struct with defaults, when its schema is generated, then the same schema serves the MCP input and the TypeScript type.

Refs: ARCHITECTURE §5.1

AI assistant parts are not in any release (later).

### FND-03 Job queue with progress and cancel
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-02

As a maintainer, I run every job through one queue with resource limits, progress and cancel, so that the app stays responsive and every feature behaves the same.

- Given jobs of kinds `Cpu`, `Media`, `Network` and `Ai`, when several are queued, then each kind respects its limit of parallel items (ARCHITECTURE §5.3).
- Given a running job, when it reports progress, then the interface receives at most 10 events per second.
- Given a running job, when it is cancelled, then Rust work stops at the next step and sidecars are killed with their process tree.
- Given a batch of 10 files where one fails, when the job ends, then 9 items are done and 1 is failed with its error code.

Refs: ARCHITECTURE §5.3

### FND-04 Output rules: never overwrite, atomic write
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-02

As a maintainer, I apply the output rules in the engine, so that no operation can damage an original or leave a half-written file.

- Given `report.pdf`, when it is compressed, then `report-compressed.pdf` is written next to it, and the original's hash is unchanged.
- Given `report-compressed.pdf` already exists, when the job runs again, then `report-compressed (2).pdf` is written.
- Given a job cancelled or failing halfway, when it stops, then no temporary or partial file remains in the destination folder.
- Given a video job larger than the free disk space, when it is started, then it is refused with a clear message before any work.

Refs: PLAN §2 · ARCHITECTURE §5.2

### FND-05 Sidecar runner and verified dependencies
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-03

As a maintainer, I run FFmpeg, qpdf and yt-dlp through one runner from verified binaries, so that external tools are safe, cancellable and report progress.

- Given `scripts/fetch-deps` for a target, when it runs, then it downloads the pinned sidecars and fails if any SHA-256 does not match.
- Given the `deps.yml` workflow, when it runs, then it builds FFmpeg with exactly the configuration of ARCHITECTURE §8 and qpdf, and publishes them with their checksums.
- Given a file named `-input.mp4`, when it is passed to a sidecar, then it is read as a file, not an option.
- Given FFmpeg with `-progress pipe:1`, when it runs, then progress is reported from 0 to 100 %.

Refs: ARCHITECTURE §6, §8, §14

### FND-06 Typed bindings between Rust and the interface
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-02

As a maintainer, I generate TypeScript bindings for every command, event and options type, so that the interface never calls Rust by string name or with wrong types.

- Given a new command in Rust, when bindings are generated, then `bindings.ts` contains its typed function.
- Given the generated bindings are out of date, when CI runs, then it fails.

Refs: ARCHITECTURE §2, §7.3

### FND-07 Settings file and local database
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-01

As a maintainer, I store settings in a versioned JSON file and history and logs in SQLite, in the system's standard folders, so that data survives restarts and updates.

- Given a first launch, when the app starts, then `settings.json` is created with defaults and a schema version.
- Given a settings file from an older version, when the app starts, then it is migrated without losing the user's choices.
- Given the database, when the app starts, then its migrations run and the cache folder is cleaned.

Refs: ARCHITECTURE §11

### FND-08 Translations in English and French
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-06

As a maintainer, I have every text in Fluent files, English and French complete, so that adding a language never requires code changes.

- Given the interface, when I search for user-visible strings outside `locales/`, then there are none.
- Given a key present in English and missing in French, when the app runs in French, then the English text is shown and `check-locales` reports it.
- Given an engine error code, when it is shown, then it uses its Fluent message in the user's language.
- Given 1 536 000 000 bytes, when the size is shown, then it reads "1,5 Go" in French and "1.5 GB" in English.

Refs: PLAN §8 · ARCHITECTURE §13

### FND-09 Licence checks and third-party notices
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-01

As a maintainer, I block incompatible licences in CI and generate the third-party notices, so that every release respects GPL-3.0 and its dependencies.

- Given a dependency with a non-free or incompatible licence, when CI runs, then `cargo-deny` (or the npm licence check) fails.
- Given a release build, when it is produced, then `THIRD_PARTY_LICENSES` lists every Rust, npm and sidecar component, and the fonts (SIL OFL), with their licence texts, and About links to it.
- Given the sidecars shipped in a release, when I follow the link in `THIRD_PARTY_LICENSES`, then I reach the `deps-<date>` release holding the exact FFmpeg and qpdf source archives and build scripts used for those binaries (ARCHITECTURE §8, "Source code of the sidecars").

Refs: PLAN §11 · ARCHITECTURE §8, §12, §14

### FND-10 Technical logs
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-01

As a maintainer, I get rotating technical logs without file contents, so that users can send them when reporting a problem.

- Given normal use, when logs are written, then they never contain file contents, and paths appear only at debug level.
- Given Settings → About, when I click "Open logs folder", then the logs folder opens.

Refs: ARCHITECTURE §11

### FND-11 CI on three systems
Release: 0.1 · Persona: maintainer · Status: in progress · Depends on: FND-01

As a maintainer, I have every pull request built and tested on Windows, macOS and Linux, so that a problem on a system I do not use daily is found before the release.

- Given a pull request, when CI runs, then `pnpm check` and the build pass on Windows, macOS and Linux, or the pull request cannot merge.
- Given a pull request, when CI runs, then the quick checks run first on Linux and the three system builds start only if they pass; Cargo and pnpm caches are used; a new push cancels the previous run; a change to Markdown files only skips the builds (ARCHITECTURE §14, "Keeping CI fast").
- Given the code written before this story, when CI first runs on macOS and Linux, then every failure it reveals is fixed in this story or listed as a bug before the release.

Refs: ARCHITECTURE §14, §15

### FND-12 Accept only the paths the user gave
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-06, START-04

As a user, I know the app only reads the files I gave it, so that a fault in the interface cannot make it read or process other files on my computer.

- Given files I drop on the window or pick with the system file dialog, when a tool runs on them, then they are accepted; Rust records them from the native drop event and from the dialog, not from what the interface sends.
- Given a path I never dropped, picked or opened with the app, when `classify_files` or `start_job` receives it, then it is refused with `path-not-allowed` before anything is read, and the message says to add the file again.
- Given a device path (`\\.\…`, `\\?\GLOBALROOT\…`), when it is dropped or picked, then it is refused everywhere; a network share path I choose is accepted (PLAN §14).
- Given the output folder I choose in Settings or on a tool screen, when it is picked with the system folder dialog, then it is accepted the same way.

Refs: ARCHITECTURE §7.2, §12 · PLAN §14

### FND-13 Image engine on macOS and Linux
Release: 0.1 · Persona: maintainer · Status: todo · Depends on: FND-11

As a maintainer, I build the engine on macOS and Linux as on Windows, so that HEIC and AVIF photos open on every system.

- Given a clean macOS or Linux machine, when I follow DEVELOPMENT §2, then libheif with the libde265 (HEIC) and dav1d (AVIF) decoders is set up, linked statically, without the x265 encoder, and `cargo test -p engine` passes.
- Given a pull request, when `ci.yml` runs, then the engine builds and its image tests pass on Windows, macOS and Linux.
- Given a tag, when `release.yml` builds the app, then every installer carries the same libheif build and opens a HEIC and an AVIF fixture.
- Given the `deps-<date>` release, when it is published, then it carries the exact libheif and libde265 sources the app links (LGPL-3.0), with their SHA-256.

Refs: ARCHITECTURE §5.4, §8, §14 · DEVELOPMENT §2

### FND-14 Check PDFium when the app starts
Release: 0.1 · Persona: maintainer · Status: todo · Depends on: FND-05

As a maintainer, I know the PDF library the app loads is the one pinned in `deps/libraries.json`, so that a replaced file is never run, like the sidecars.

- Given the bundled PDFium library, when the engine loads it, then its SHA-256 is compared with `librarySha256` for the target first; a match loads it.
- Given a library whose SHA-256 differs, or that is missing, when a PDF tool runs, then the job fails with `tool-missing`, the library is not loaded and the technical log names the expected and found SHA-256.

Refs: ARCHITECTURE §5.4, §6.1, §8 (PDFium), §12

### FND-15 Reference fixtures
Release: 0.1 · Persona: maintainer · Status: todo · Depends on: FND-01

As a maintainer, I test every 0.1 tool on the same realistic files, so that a regression on a real-world file is caught before the release.

- Given `fixtures/`, when I list it, then it holds PDFs (normal, scanned, protected, damaged), images (HEIC, PNG with transparency, rotated JPG) and videos (phone HEVC, 1080p), each small enough for the repository, with its origin and licence in `fixtures/README.md`.
- Given the large cases (a 500-page PDF, a 1 GB video), when tests need them, then a script generates them in CI and locally instead of committing them.
- Given the engine tests, when they run, then each 0.1 operation runs on the fixtures of its family and checks that the originals are unchanged (hash before and after).

Refs: ARCHITECTURE §15
