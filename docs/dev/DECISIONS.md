# Decisions log

Decisions taken while building, story by story, with why. Product decisions agreed with the maintainer are in PLAN §14; how things are built is in ARCHITECTURE. Each entry says where the decision now lives.

## Open points for the maintainer

- A brief system-theme flash before the saved theme applies at start, and a light flash before settings load for a forced-dark user, are left as is. (#12, #13)
- Panics are not written to the logs; the maintainer chose to leave it out. (#4)
- Sidecar licences are not checked against the allow list; FFmpeg is GPL by design and no story owns that list yet. (#8)
- cargo-deny warns of 13 crates present in two versions, all brought in by Tauri, ts-rs and schemars. (#8)
- The free-space check is per destination folder, not per volume; no real operation estimates a size yet. (#10)
- A crash can leave a `.socle-*.part` file in the destination folder, and partial files are not hidden on Windows. (#10)
- No `deps-<date>` release exists yet, so `externalBin` is not set (DIST-01) and installer signing will change the hashes the guard checks. (#11)
- The FFmpeg progress fixture is hand-written, not a real recording; VID-01 should replace it. (#11)
- `check-locales` skips dynamic keys such as `t(\`format-${value}\`)`; it lists them but does not check they exist. (#7)
- Hand test still open: click "Open logs folder" in the window (could not click from the agent). (#4)
- Hand test still open: drop a NAS or `\\server\share` file and a HEIC renamed `.jpg`; both should classify, the HEIC as an image. (#5)
- Hand test still open: `pnpm tauri dev` twice must not rewrite `bindings.ts`, and `pnpm bindings` must leave git clean. (#6)
- Hand test still open: on an English system, a French start-up failure dialog when `socle-tools.db` is unreadable. (#7)
- Hand test still open: build the NSIS/MSI installer and open Third-party licences from the installed app. (#8)
- Hand test still open: queue, cancel and output rules in the app window (the lead never launched it). (#9, #10)
- Hand test still open: `pnpm fetch-deps` message, `cargo test -p socle-sidecar`, and the first `deps.yml` run on GitHub. (#11)
- Hand test still open: theme/title bar, welcome, Home search/palette and file drops in the Tauri window. (#12, #13, #14, #15)
- Building the engine now needs libheif: on Windows from vcpkg (DEVELOPMENT §2); CI and `release.yml` do not install it yet, and macOS and Linux have no setup (maintainer decision: later). The vcpkg checkout is not pinned, so `deps/libraries.json` must be updated by hand when libheif changes version. (#29)
- libheif and libde265 are LGPL-3.0 and linked statically: the app's own source is public (GPL-3.0), so it can be relinked, but no release yet links to the exact libheif and libde265 sources; the `deps-<date>` release could carry them like the sidecars' sources. (#29)
- Hand test still open: convert real iPhone HEIC photos (portrait and landscape, with GPS) and an AVIF from a phone in the window; the tests use a 16 x 16 HEIC and a generated AVIF. (#29)
- The IJG licence asks that the documentation of a binary say "this software is based in part on the work of the Independent JPEG Group"; the sentence is in `THIRD_PARTY_LICENSES.txt` with the licence, and may also belong in About. (IMG-02)
- Hand test still open: compress real phone JPGs and screenshots (PNG) in the window, with and without lossy PNG, and check the saved size and the "kept the original" note once the screen is wired. (IMG-02)
- Interface tests can time out when the machine is loaded: `assistants.test.tsx` "shows the access and offers Ask first or Full access" (JOB-01) and `extract-audio/page.test.tsx` MEDIA-03 (FND-12, while another build ran) each timed out once and passed on every rerun; to watch, and to fix (a longer timeout or lighter rendering) if CI (FND-11) shows it again.
- 0.1 limit: a merged PDF is untagged (the originals' accessibility tags are dropped), and the originals' own bookmarks are dropped; nesting them under each file's bookmark is possible later if users ask. (PDF-01)
- lopdf brings second versions of `brotli-decompressor` (with `alloc-no-stdlib` and `alloc-stdlib`), `weezl` and `getrandom`; cargo-deny now warns of 17 duplicated crates. (PDF-01)
- Hand test still open: merge real PDFs (a scan, a form, one with bookmarks) once the screen is wired, and open the result in Edge and Acrobat Reader. (PDF-01)
- PDFium must be fetched before `pnpm check` (its engine tests fail without it) and before an installer build (`tauri.build.conf.json` bundles `libraries/*`); CI (FND-11) and `release.yml` must run `pnpm fetch-deps`, which fetches PDFium first and then still fails while no sidecar is pinned. (PDF-04)
- PDFium is loaded without checking its SHA-256 at run time, unlike the sidecars' guard; on macOS the bundled `libpdfium.dylib` must be signed with the app for notarisation (DIST-03). (PDF-04)
- Hand test still open: turn a real scanned PDF and a filled form into PNG, JPG and WEBP in the window once the screen is wired, and try an installer build that bundles PDFium. (PDF-04)

## By story

### FND-01 Workspace and local quality gates (#1)

- **`pnpm check` is one command that stops at the first failure.** All gates (fmt, clippy, `cargo test`, Prettier, tsc, ESLint, Vitest, `check-locales`) are chained with `&&`. Where: DEVELOPMENT §3.
- **Clippy denies `unwrap` and `expect` outside tests.** Errors are handled, not hidden; tests may still unwrap. Where: workspace `Cargo.toml` lints + `clippy.toml`.
- **Strict CSP and only `core:default` permissions** on the Tauri app, so the window starts with no extra surface. Where: ARCHITECTURE §12.
- **The interface no longer draws its own title bar** (`titlebar.tsx` removed); the system title bar is used, so the title is not shown twice. Where: ARCHITECTURE §7.
- **`jsx-a11y` errors on correct ARIA patterns are silenced per line, not "fixed".** Roving focus, an `aria-activedescendant` listbox and a focus-on-click wrapper are each disabled on their own line with the reason. Where: `app/ui` lint config.
- **Prettier set to the existing style** (no semicolons, single quotes, width 110); brand assets, Markdown and generated bindings are excluded. Where: DEVELOPMENT §4 / `.prettierrc.json`.
- **LF line endings everywhere**, via `.gitattributes` and a renormalising commit. Where: DEVELOPMENT §3.
- **Vite build target raised to `chrome111` / `safari16.4`**, matching the ARCHITECTURE §14 baseline. Where: ARCHITECTURE §14.
- **`eslint-plugin-jsx-a11y` kept despite its peer range stopping at ESLint 9.** It runs correctly on ESLint 10; pnpm warns. Where: DEVELOPMENT §4.

### FND-07 Settings file and local database (#3)

- **`settings.json` migrates forward, never back.** Every field has a default; an older file gains fields and is rewritten with the current `schema_version`, and a newer file is read but never written (`settings-newer-version`). Where: ARCHITECTURE §11.
- **Settings are written atomically.** Each write goes to a temporary file in the same folder, then is renamed over `settings.json`. Where: ARCHITECTURE §11 / `store`.
- **A broken settings file is moved aside** to `settings.broken.json` and the defaults are used, rather than failing to start. Where: ARCHITECTURE §11.
- **The database schema is an append-only list of steps** counted in SQLite's `user_version`; each step runs once, in its own transaction. Where: ARCHITECTURE §11.
- **A database from a newer version is kept aside** as `socle-tools.newer.db` (with its `-wal`/`-shm`) and a new one is created. Where: ARCHITECTURE §11.
- **The cache folder is emptied at each start without following links**; a failure there is logged, not fatal. Where: ARCHITECTURE §11.
- **`rusqlite` with bundled SQLite** (~1 MB), so the binary is self-contained rather than depending on a system SQLite. Where: `Cargo.toml`.
- **`thiserror` for `store` errors, `anyhow` for the app**, as DEVELOPMENT §4 says. Where: DEVELOPMENT §4.

### FND-10 Technical logs (#4)

- **Logs go to Tauri's `app_log_dir`, one file a day, the last 7 kept.** A background writer via `tracing-appender` (`max_log_files`) keeps logging off the app's path; its guard lives in Tauri state. Where: ARCHITECTURE §11.
- **`info` level in release, `debug` in development.** Where: ARCHITECTURE §11.
- **Paths are logged only at debug level; file contents are never logged.** Where: ARCHITECTURE §11.
- **`open_logs_folder` opens a path fixed in Rust** via `tauri-plugin-opener`; it takes no path from the interface and no opener permission is given to it. Where: ARCHITECTURE §11.
- **Cache cleaning now clears only `temporary/`**, not the whole local data folder (which also holds `EBWebView` and `logs`). Where: ARCHITECTURE §11.
- **Panics are not written to the logs**, a scope cut the maintainer accepted. Where: ARCHITECTURE §11.

### FND-02 Operation registry and file detection (#5)

- **Network share paths are allowed for files the user chooses**, but AI assistants may not use them (Windows would send the user's sign-in identity to the named server). Recorded in PLAN §14 and ARCHITECTURE §5.1, §9.3, §12. `error-path-not-local` now talks about a device, not a network share.
- **`classify` refuses a device path before any file system call** (`path-not-local`) and non-regular files before opening, so a pipe cannot block. Where: ARCHITECTURE §5.1 / engine `files`.
- **`ConvertOptions` and `Format` are real Rust types** with defaults (quality 85, metadata removed, JPEG), so the schema criterion has a struct to test. Where: engine.
- **`classify_files` takes at most 1000 paths** (`too-many-paths`) and runs in `spawn_blocking`; a join failure is `classify-failed`. Where: ARCHITECTURE §5.1.
- **A relative path is reported as `file-unreadable`, not a new code**, since the interface only sends absolute paths. Where: engine `files`.
- **`infer` detects kind from magic bytes** (Office, OpenDocument and EPUB stay `unknown`, M4V is `mp4`); `schemars` generates the JSON Schema shared by MCP and the interface. Where: ARCHITECTURE §5.1.

### FND-06 Typed bindings between Rust and the interface (#6)

- **`ts-rs` 12 instead of `tauri-specta`/`specta`**, because neither has a stable Tauri 2 release. Recorded in PLAN §14; ARCHITECTURE §2, §5.1, §7.1, §15. A small generator writes the command functions.
- **One `commands!` list** gives both Tauri's invoke handler and the typed `bindings.ts`, so the interface can only call commands that exist. Where: `bindings.rs`.
- **The command list is checked against the code with `syn`**, so a drift between commands and types fails the build instead of silently. Where: `bindings.rs`.
- **`bindings.ts` is regenerated at `pnpm tauri dev`** (debug only, written only when changed) and by `pnpm bindings`. Where: DEVELOPMENT §3.

### FND-08 Translations in English and French (#7)

- **Native texts follow the saved language, then the system language** (`locales::user_language`); settings are managed before the database opens, so a database failure is also reported in the saved language. Where: ARCHITECTURE §13.
- **No `icu` in Rust yet.** Rust shows no size, number or date; ARCHITECTURE §13 says `icu` comes with the first native text that needs it. Where: ARCHITECTURE §13.

### FND-09 Licence checks and third-party notices (#8)

- **One allow list in `deny.toml`**; both cargo-deny and the npm check read it (npm via a small `scripts/licenses.js` reader), so the list exists once. Where: ARCHITECTURE §2.
- **A small script over `pnpm licenses list --json` replaces `license-checker`**, which had no release since 2022, adding no dependency. Where: ARCHITECTURE §2.
- **CC-BY-4.0 and BlueOak-1.0.0 are allowed** because only dev tooling uses them and both are free. Where: `deny.toml`.
- **`cargo-deny` 0.22.2 and `cargo-about` 0.9.3 pinned** as Cargo tools; scripts stop and print the install command if missing or at another version. Where: DEVELOPMENT §2.
- **Notices are generated in `beforeBuildCommand`** of `tauri.build.conf.json`, not as a release step, and are not declared in `tauri.conf.json` (tauri-build refuses a missing resource on every `cargo build`). Where: ARCHITECTURE §3.
- **Bundled as `THIRD_PARTY_LICENSES.txt`**, so the file has a default viewer on Windows. Where: ARCHITECTURE §3.
- **`tool-missing` reused** for a missing notices file, rather than a new code. Where: ARCHITECTURE §3.
- **`deps/sidecars.json` contract defined now** (`sourceRelease` plus name, version, licence per sidecar); the generator refuses a `sourceRelease` that is not a GitHub `deps-<date>` release. Where: ARCHITECTURE §8.

### FND-03 Job queue with progress and cancel (#9)

- **`run` returns a boxed future (`RunFuture`)**, so operations stay `dyn Operation` with no `async-trait` or `futures` crate. `JobContext` exposes `report`, `check_cancelled` and the job's `CancellationToken` (the seam for the sidecar kill). Where: ARCHITECTURE §5.1.
- **Options checked by `check_options` with `parse_options::<T>`**, no JSON Schema validator crate. Where: ARCHITECTURE §5.1.
- **`Queue::submit` validates in a fixed order** and refuses the whole start on the first failure; nothing is queued. Where: ARCHITECTURE §5.3.
- **One semaphore per resource kind, sized by `parallel_items`** (Cpu: cores − 1, min 1; Media 1; Network 2; Ai 1). Where: ARCHITECTURE §5.3.
- **Each item's `run` is its own task**, so a panic fails only that item (`operation-panicked`) while the others continue. Where: ARCHITECTURE §5.3.
- **Progress throttled to one `job-progress` per 100 ms** via a forwarder task; a value that arrives too early is sent at the end of the interval, never dropped. Where: ARCHITECTURE §5.3.
- **An `events!` list next to `commands!` is the one source of truth** for events, generating a typed `Event` trait and typed listeners in `bindings.ts`. Where: `bindings.rs`.
- **`clear_finished` is a Rust command**, because the queue keeps finished jobs in memory; without it, cleared jobs came back with the next `list_jobs`. Where: ARCHITECTURE §7.3.
- **The registry holds `Arc<dyn Operation>`** and `find(id)`, since jobs outlive the call that queued them. Where: ARCHITECTURE §5.1.
- **`test_wait` registered in debug builds only**, so the queue can be tried before IMG-01. Where: ARCHITECTURE §5.3.

### FND-04 Output rules: never overwrite, atomic write (#10)

- **The queue renames outputs, not the operation.** An operation returns `OutputFile`s and cannot give a final name, so a finished output cannot be left for an item that later fails or is cancelled. Where: ARCHITECTURE §5.2.
- **The number is chosen by the no-clobber rename itself** (`MoveFileExW` / `renameat2(RENAME_NOREPLACE)` / `renamex_np(RENAME_EXCL)`), not a check-then-write, so racing items cannot both claim a name. Where: ARCHITECTURE §5.2.
- **Partial files live in the destination folder, not `temporary/`**, because only a same-volume rename is atomic and `temporary/` may be on another drive. Hidden by a leading dot on macOS/Linux; left visible on Windows (the hidden attribute is a Windows-only call). Where: ARCHITECTURE §5.2.
- **`estimate_output_size` is per input file and checked per destination folder**, not per volume; grouping by volume needs a platform call per path and is left until a real estimate exists. Where: ARCHITECTURE §5.2.
- **Free space via `fs4::available_space`**, the maintained successor of `fs2`; if it cannot be read the job is refused with `folder-unavailable` rather than started unchecked. Where: ARCHITECTURE §5.2.
- **An item cancelled after its operation returned is reported cancelled** and its outputs are discarded, matching "a cancelled job leaves nothing behind". Where: ARCHITECTURE §5.2.
- **Existing codes reused** (`disk-full`, `folder-unavailable`, `output-create-failed`, …); no new locale key was needed. Where: ARCHITECTURE §5.2.
- **A poisoned settings lock refuses `start_job` with `settings-save-failed`**, no fallback to "next to the original". Where: ARCHITECTURE §5.3.

### FND-05 Sidecar runner and verified dependencies (#11)

- **The manifest pins sources and versions but no binary yet** (FFmpeg 8.1.4, qpdf 12.4.2, `"targets": {}`); no URL or hash is invented, so `pnpm fetch-deps` fails with a clear message until `deps.yml` first runs. Where: `deps/sidecars.json`.
- **One hash per target** (the bare binary's SHA-256) serves both `fetch-deps` and the runtime guard. Where: ARCHITECTURE §6.2.
- **qpdf is built by `deps.yml`** because its official Windows release is a zip of DLLs; yt-dlp is left out because the runner has no support for it yet. Where: ARCHITECTURE §8.
- **Source pins are real and checked** — every archive's SHA-256 computed by hand, x264 pinned to a stable-branch commit (`b35605ac`) since it has no releases. Where: `deps/sources.sh`.
- **FFmpeg flags spelled out**: `--enable-version3`, `--disable-autodetect`, `--enable-pthreads` (`--enable-w32threads` on Windows), static only; libvpx as a VP9 encoder only. Where: ARCHITECTURE §8.
- **Paths are absolute, not `./`-prefixed**, so they never start with `-` or read as an FFmpeg protocol. Where: ARCHITECTURE §6.1.
- **`process-wrap` replaces `command-group`** (no release since 2023; the same authors' maintained successor) for process-tree kill. Where: ARCHITECTURE §5.3.
- **Errors stay typed in `SidecarError`; no engine code mapping yet**, because no operation calls the runner. Where: `sidecar`.
- **Progress reaches the engine through a callback (`FnMut(u8)`)**, so the sidecar crate does not depend on the engine. Where: `sidecar`.
- **The FFmpeg progress fixture is hand-written** in FFmpeg 8's `-progress` format, since no FFmpeg was available and Docker was not running; VID-01 should replace it with a real recording. Where: `fixtures/README.md`.
- **PDFium stays out of `deps.yml`** until the first story that uses it. Where: ARCHITECTURE §14.

### START-05 Choose my language and theme (#12)

- **No new command: the theme is a setting**, so `set_settings` applies it after a successful save; the interface and bindings are unchanged. Where: ARCHITECTURE §7.2.
- **`AppHandle::set_theme` instead of `WebviewWindow::set_theme`**, so one call covers every window (including future ones) and native menus. Where: ARCHITECTURE §7.2.
- **The window theme follows only a saved choice**; if the save is refused the page shows the error but the title bar keeps the last saved theme. Where: ARCHITECTURE §7.2.
- **The brief system-theme flash before the saved theme applies is left as is**, since the window is created from config before the setup hook runs. Where: ARCHITECTURE §7.2.

### START-02 See a welcome screen on first launch (#13)

- **The welcome light/dark toggle stays in the code but out of the prototype and story**, on the maintainer's instruction; it needs a maintainer decision (see open points). Where: ARCHITECTURE §7.2.
- **The hydration wait shows an empty app background, no spinner**, since loading the settings is one local call of a few milliseconds. Where: ARCHITECTURE §7.2.
- **The redirect to the welcome is a `<Navigate>` returned by the shell**, not an effect, so no frame of Home is painted after the settings load. Where: ARCHITECTURE §7.2.
- **The welcome flag is marked on drop only once the files are classified**; a failed classification leaves the user on the welcome. Where: ARCHITECTURE §7.2.

### START-03 Find a tool from Home or by typing (#14)

- **The interface's tool catalog is the source of truth for what is shown** (`catalog.ts`), separate from the engine registry (what runs). They are not joined yet: filtering by `list_tools` now would hide every tool, and adding an operation id now would be a field with no reader. Where: ARCHITECTURE §5.1, §7.2.
- **A tool enters the catalog in the version it ships**, so later tools are never shown; a test pins the exact 0.1 list. Where: ARCHITECTURE §7.2.
- **One matcher, `lib/search.ts`**, shared by Home and the palette (accent and case insensitive, every word matches, name before keywords before description). Where: ARCHITECTURE §7.2.

### START-04 Drop files and get the right tools (#15)

- **The native drag-and-drop event is handled in the interface, not Rust**, via `getCurrentWebview().onDragDropEvent`; the mock emits the same event, so tests and the dev server use one path. No new command or capability. Where: ARCHITECTURE §7.2.
- **Dropped paths are not recorded in Rust yet**, because recording drops alone would be state nobody reads; Rust already sees the native event. Now owned by FND-12. Where: ARCHITECTURE §7.2, §12.
- **Folders are not opened on drop**, listed as unreadable instead; recursive opening is left for later. Where: ARCHITECTURE §7.2.
- **One-file tools are marked `single` in the catalog**; a drop adds the first compatible file and skips the rest, and the Add button uses the same flag. Where: `catalog.ts`.
- **One rule, `dropOutcome`, decides what a tool takes from a drop**, so the file list and the notice cannot disagree. Where: `app/ui`.

### #16 OpenCode lead agent on DeepSeek V4 Pro

- **Simpler stories go to the OpenCode lead on DeepSeek V4 Pro**, to save Claude tokens; the Claude lead still writes the plan and brief, reviews the diff, runs `pnpm check` and opens the pull request. Where: `.opencode/agents/lead.md`.

### Backlog: paths from the interface and list reordering (#17)

- **New story FND-12, Accept only the paths the user gave**, in the 0.1 Skeleton before START-06. Rust records dropped and picked paths itself (native drop event, system dialogs) and refuses others with `path-not-allowed`; device paths are refused, network shares the user chooses are accepted. It also brings the real system file and folder pickers, which no story owned. Where: backlog `00-foundations.md`, ARCHITECTURE §12.
- **Reordering in a list uses pointer events and the keyboard, never HTML5 drag and drop.** Tauri's file drop is the only way to get real paths, and with it on WebView2 does not deliver HTML5 drag events, so file drop stays on and reordering changes. Added as a criterion to PDF-01 and PDF-05, which own those screens. Where: ARCHITECTURE §7.2.
- **This decisions log exists** so the maintainer can review every choice taken while building in one place; each story's pull request adds its entries. Where: `docs/dev/DECISIONS.md`.

### JOB-01 Follow my jobs in the queue (#18)

- **A job carries its origin (`user` or `assistant`) in Rust**, set by whoever submits it (`Queue::submit` takes a `JobOrigin`); the interface reads it instead of guessing. `start_job` always submits as `user`; MCP-04 will submit as `assistant`. Where: ARCHITECTURE §5.3.
- **Screen ids and operation ids stay different, joined in one place**: a tool in `catalog.ts` names its engine `operation` (`convert-images` runs `image_convert`), and the Tauri adapter maps both ways. URLs keep readable screen ids; the engine keeps `family_action` ids that are also MCP tool names. Where: `app/ui/src/lib/catalog.ts`.
- **A tool with no operation yet is refused before Rust is called**, with the same `unknown-tool` failed job as before, rather than falling back to the mock, which would pretend to work inside the app. Where: `app/ui/src/lib/api/tauri.ts`.
- **Time left stays computed in the interface** from the job's start and its progress; Rust sends no estimate. Where: `app/ui/src/screens/queue/format.ts`.

### JOB-02 Cancel a job (#19)

- **No new code: cancel was already built by FND-03, FND-04 and FND-05**; this story adds the tests for its two promises. The two-second limit is tested on the real clock, for an operation that checks between steps and for a sidecar killed with its process tree. Where: `crates/engine/tests/queue.rs`, `crates/sidecar/tests/runner.rs`.
- **A cancelled batch keeps the files of items already done**: outputs are committed item by item, so only the running items lose their partial file. Where: ARCHITECTURE §5.2.

### JOB-03 Find the result of a job (#20)

- **`reveal_in_folder` only opens a file a job still in the queue produced**; any other path is refused with `path-not-allowed`, and a result moved or deleted since gives `output-missing`. The interface cannot ask Rust to reveal an arbitrary path. Where: ARCHITECTURE §7.3, `app/src-tauri/src/jobs.rs`.
- **The opener plugin is called from Rust, not from the interface**, so the check above cannot be bypassed. Where: `app/src-tauri/src/jobs.rs`.
- **Sizes come from Rust**: `JobItem.size` is read when the job is submitted, `Output.size` when the output is committed. The interface sums the outputs of an item for the "4.2 MB → 1.1 MB" line. Where: `crates/engine/src/queue.rs`, `crates/engine/src/output.rs`.
- **A refused "Show in folder" shows its message in the job row**, in the row's existing error style; the prototype is unchanged.

### JOB-04 Choose where results go (#21)

- **System dialogs through `rfd`, not `tauri-plugin-dialog`**: `rfd` was already a dependency (startup failure dialog), so no new crate. `pick_files` and `pick_folder` open over the app window. FND-12 will record the picked paths in these same commands. Where: `app/src-tauri/src/dialogs.rs`.
- **A folder chosen on a tool screen applies to that job only**: `start_job` takes an optional `output_folder`; when it is null, Rust uses the Settings folder, else writes next to each original. Settings is not changed from a tool screen. Where: `app/src-tauri/src/jobs.rs`, `app/ui/src/components/tool/use-tool-job.ts`.
- **The output row shows where results will go**: the folder chosen on the screen, else the Settings folder ("Saved in …, never overwritten"), else "Saved next to the originals". Where: `OutputRow` in `app/ui/src/components/tool/tool-page.tsx`, prototype `outRow`.
- **The output folder is not yet checked against the paths the user picked**; that is FND-12.

### JOB-05 Understand an error and what to do (#22)

- **`check-locales` reads the error codes in the Rust sources** (string constants, `OpError::new("…")`, and the arms of `fn code` and `let code = match` blocks) and fails when one is not in `ERROR_CODES`, which in turn must have a message in every locale. A hand-kept list could miss a new code; the existing Rust test `engine_error_code_is_shown_with_its_message_in_every_language` stays as a second check. Where: `scripts/check-locales.js`.
- **`check-locales` fails on a message that names an internal tool** (FFmpeg, ffprobe, yt-dlp, qpdf, Deno, pdfium); comments in `.ftl` files may. Where: `scripts/check-locales.js`.
- **No interface change**: the plain messages, the folded "Details" with the code, and "Report this problem" on a failed job were already built with FND-03 and FND-08 and have tests. The button opens the report screen; filling the GitHub issue is FEED-04.
- **The protected-PDF case is tested at the message level**; the end-to-end test with a real protected PDF belongs to PDF-01, whose criteria already say so.

### JOB-06 Process a batch where some files fail (#23)

- **Retry is a new job, not a restart of the old one**: `Queue::retry` runs the chosen failed items again with the same tool, options and output folder, which the job record now keeps. The finished job stays as it was, so its results and history do not change. Where: `crates/engine/src/queue.rs`.
- **Only items that failed in that job are retried**: the paths the interface sends are matched against the job's failed items, never used as new inputs; none left gives `nothing-to-retry`. Where: `Queue::retry`, ARCHITECTURE §12.
- **A retry started from the queue is marked as started by the user**, even when an assistant started the first job, since the person clicked Retry.
- **A refused Retry shows its message in the job row**, in the same place as a refused "Show in folder"; it was silently ignored before.

### FND-12 Accept only the paths the user gave (#24)

- **Rust keeps the given paths in memory for the session** (`AllowedPaths`): files from the native drop event and from `pick_files`, folders from `pick_folder`. Nothing is saved: after a restart the user adds the files again, which matches the interface, whose dropped files are not kept either. Where: `app/src-tauri/src/allowed.rs`.
- **The drop is recorded from `WindowEvent::DragDrop` in Rust**, not from what the interface sends. The interface's `classify_files` call reaches Rust through the same event loop, so it always comes after the record.
- **Exact paths, no folders for inputs**: a file is accepted only if that exact path was given. A picked folder is only accepted as an output folder (tool screen or Settings), never as a source of input files.
- **`classify_files` answers `path-not-allowed` per file**, like its other per-file errors; `start_job` and `set_settings` refuse the whole call. The folder saved in Settings is trusted at job time because it was checked when saved.
- **Device paths are refused even when given** (`path-not-local`, through the engine's `is_device`); a network share the user drops or picks is accepted (PLAN §14).

### Settled open points (#25)

The maintainer asked to settle the points that had a clear answer, choosing what keeps the app intuitive and fast, without updating the prototype. Where the app and the prototype differ on the points below, the app is the reference.

- **The welcome light/dark switch stays**: the user sets the theme once, at the moment it matters. START-02 now has the criterion.
- **"Browse all tools" opens the "All tools" page**: one place shows every tool.
- **The sidebar lists only categories with a tool in the current release** (Privacy comes with 0.3): no empty page.
- **The command palette keeps its accessible name "Command palette" and the placeholder "Search tools and actions"**: a screen reader needs the name, sighted users the hint.
- **Home shows Ctrl then K on Windows and Linux, Cmd then K on macOS**: the keys of the system in use.
- **The active Home drop card icon stays `pine-950` on pink**: white on pink is only about 2.3:1.
- **Drag feedback on other screens and the drop notices stay as the app draws them**; the prototype is not extended for them.
- **A dropped folder stays refused in 0.1**, listed as unreadable with its message; opening it is START-10 (0.2).

### JOB-09 Free up space used by the app (#26)

- **The three commands return the usage after clearing**, so the interface shows the "space recovered" by diffing before and after; Rust sends no separate "recovered" number. Where: `storage.rs`.
- **`essential` measures the running executable, the programs bundled next to it (`Tool::ALL` from `socle-sidecar`), `settings.json` and the database**, never the whole folder of the executable, which on Linux is a shared one such as `/usr/bin`. It is the only category with `removable: false`. Where: ARCHITECTURE §11, `storage.rs`.
- **`job-history` and `assistant-activity` report 0 bytes and `removable: true`**, because their database tables arrive with JOB-07 and MCP-05; clearing them is a no-op. Where: `storage.rs`.
- **Clearing `essential` is refused with the new code `storage-not-removable`**, and a second new code `storage-failed` covers a panicked worker thread or a folder that could not be emptied; the interface agent adds both to `ERROR_CODES` and the locales. Where: `storage.rs`, `locales.rs`.
- **Measuring walks folders without following links** (`DirEntry::file_type`), skips a file that disappears mid-walk, and counts an absent folder as zero. Clearing reuses `socle_store::cache::clean` (which never follows links) and a `remove_entry` helper exposed from that module for the log files. Where: `store::cache`, `storage.rs`.
- **Log clearing keeps the newest log file**, which the logger holds open; the others are removed. The daily file is named `socle-tools.<date>.log` after the logger's clock, so it is found by its last write rather than by name. Where: `storage.rs`.
- **The paths are resolved once in `storage::start` and kept in a `StoragePaths` managed state**, so the commands touch only the folders the app resolved and never a path the interface sends. Where: `storage.rs`.
- **Measuring and clearing run in `spawn_blocking`**, so walking the disk stays off the async runtime. Where: `storage.rs`.

### START-06 Use the app with the keyboard and a screen reader (#27)

- **Screens may differ from the prototype from now on**: the maintainer decided that screens can be improved without matching `docs/dev/prototype.html` strictly; the prototype may be updated at the end of the project. Until then the app is the reference where they differ, and pull requests no longer update the prototype.
- **Home has a visible "Choose files" button next to the drop zone**: dropping needs a mouse, so the keyboard needs its own way to add files; it opens the system file dialog and leads to the same screen as a drop.
- **Reordering with the keyboard announces the new position** ("moved to position 2 of 3") through a polite live region, and the arrow keys are described to screen readers.
- **Messages that appear after an action are announced**: files that could not be read, a refused Retry or Show in folder, and the search with no result use `role="status"` or `role="alert"`.
- **The output row's destination is read with its Change button** (`aria-describedby`), so a screen reader user knows what Change changes.

### Settled interface points (#28)

- **Download has no category of its own**: the maintainer decided there is no Download category; Download video is a Video tool, even though it also saves audio. The tool keeps its id and screen, and every link opens it under Video.
- **The dropped summary names the formats**: the maintainer decided the "Files dropped" screen shows the format as the prototype does ("2 images (HEIC)"), and lists mixed formats in the order they appear ("3 images (JPG, PNG)").

### IMG-01 Convert images (#29)

- **HEIC and AVIF are read through libheif from vcpkg, linked statically with libde265 and dav1d**, rather than through the FFmpeg sidecar: the conversion stays in the engine with the other formats, works without FFmpeg, gets the HEIF rotation and colour profile from libheif, and HEIC grids (how phones store photos) are assembled by libheif. The cost is a C build on the developer's computer (CMake, NASM, vcpkg). Where: ARCHITECTURE §5.4, DEVELOPMENT §2.
- **HEIC is read only in 0.1**: writing it needs the x265 encoder (GPL, large), so `hevc` is left out of the vcpkg features and HEIC is not in the output formats. Where: ARCHITECTURE §5.4, `picture.rs`.
- **No `webp` crate**: WEBP is written lossless by `image`, as the existing screen offers no WEBP quality. A lossy WEBP needs libwebp and a story that asks for it. Where: PLAN §4, ARCHITECTURE §5.4.
- **Metadata**: the dates (taken, digitised, modified, with their offsets and sub-seconds) are always kept; every other field, GPS included, only with "Keep metadata". The orientation tag is never copied, because the pixels are already upright. EXIF is written in JPG, PNG and WEBP only (`img-parts`); AVIF, TIFF and BMP are written without metadata, which never leaks the position. The EXIF block is rebuilt with kamadak-exif's experimental writer, with the fields of the main image only. Where: `picture.rs`, ARCHITECTURE §5.4.
- **The colour profile is kept in JPG and PNG** (iPhone photos are Display P3); a profile the encoder refuses is dropped and logged rather than failing the picture. Where: `picture.rs`.
- **Decoding through `image` is limited to 1 GiB** (a 100-megapixel photo with transparency is 400 MB); above that the item fails with `image-too-large`. libheif applies its own limits, and a HEIC or AVIF it refuses fails as `image-unreadable`. Where: `picture.rs`.
- **AVIF is encoded at speed 6** (of 1 to 10): a 12-megapixel photo takes a few seconds, with little loss in size. Where: `picture.rs`.
- **Transparency becomes the chosen background in JPG and BMP only**; PNG, WEBP, AVIF and TIFF keep it. 16-bit PNG and TIFF stay 16-bit; the other formats are written in 8 bits. Where: `picture.rs`.
- **The C libraries' licences are listed from `deps/libraries.json`**, a new section "Libraries built into the app" in `THIRD_PARTY_LICENSES.txt`, with `deps/licenses/libheif.txt` assembled from the vcpkg copyright files (libheif and libde265 LGPL-3.0-or-later, dav1d BSD-2-Clause with its x86inc.asm ISC notice). cargo-about only sees Rust crates. Where: ARCHITECTURE §8, `scripts/third-party-licenses.js`.
- **`Format` is re-exported from `image_convert`**, so the module that reads and writes pictures (`picture`) stays private to the engine. Where: `image_convert.rs`.

### IMG-02 Compress images (#30)

- **A compressed picture keeps its format, and only JPG and PNG are accepted in 0.1**, as the screen already shows; other formats are converted first (IMG-01). Where: `image_compress.rs`.
- **JPG is decoded and re-encoded with mozjpeg at quality 80 (Recommended) or 65 (Strong)**, with mozjpeg's defaults (progressive, trellis quantisation, optimised Huffman tables). At 80 mozjpeg is visually the same as the original at normal size; 65 softens fine detail slightly, for when size matters more. Grey pictures stay grey. Where: `image_compress.rs`, ARCHITECTURE §5.4.
- **Metadata and orientation follow the conversion rules**: the decoded pixels are re-encoded, so the orientation is applied and its tag dropped, dates are kept and the rest (GPS included) only with "Keep metadata", and the colour profile is kept. The EXIF step is shared with `image_convert` through `picture::add_kept_exif`, without changing its behaviour. Where: `picture.rs`.
- **PNG is optimised losslessly by oxipng at its default preset (2)**, from the decoded pixels written by `image` first, so the metadata rules apply to PNG as well. Strong uses the same preset: the slower presets spend much more time for a few percent. Where: `image_compress.rs`.
- **Lossy PNG quantises to a palette of up to 256 colours with imagequant (libimagequant, GPL-3.0-or-later), then oxipng writes it.** The palette must reach a minimum quality (70 for Recommended, 45 for Strong, targets 95 and 80); below it the picture would show banding, so it is optimised losslessly instead. Where: `image_compress.rs`.
- **A result that is not smaller than its original (equal included) is replaced by a byte-for-byte copy of the original**, read through `Item::open` and written through the output rules under the usual name (`photo-compressed.jpg`). The `Output` carries `kept_original: true` (`OutputFile::mark_kept_original`), so the queue can say "kept the original" without a new event or error. Where: `output.rs`, `operation.rs`, ARCHITECTURE §5.4.
- **The total size saved is computed by the interface** from `JobItem.size` (original) and `Output.size`; no new field. Where: `job.rs`.
- **mozjpeg reports libjpeg errors by unwinding**; the call is wrapped in `catch_unwind` so that a broken picture fails with `image-encode-failed` rather than a panic. Where: `image_compress.rs`.
- **New licences allowed in `deny.toml`: IJG (mozjpeg) and GPL-3.0-or-later (imagequant)**, both compatible with the app's GPL-3.0. Both appear in `THIRD_PARTY_LICENSES.txt` through cargo-about. Where: `deny.toml`.
- **The camera-photo test helpers moved to `crates/engine/tests/pictures/`**, shared by the convert and compress tests. Where: engine tests.
- **A copy of the original kept because compressing did not help loses its position too**: with "Keep metadata" off, its EXIF is rewritten without re-encoding (dates and orientation kept, GPS and the rest removed), so the promise "the position is removed unless you keep the metadata" holds for every result. The pixels are byte for byte those of the original. Where: `picture::without_personal_exif`, `image_compress.rs`.

### IMG-03 Resize images (#31)

- **Resizing goes through `fast_image_resize` 6.2.0 with the `image` feature, Lanczos3.** It resizes a `DynamicImage` directly, so the colour type and bit depth are kept (16-bit PNG and TIFF stay 16-bit, matching IMG-01); the alpha channel is handled by the crate (`mul_div_alpha`, on by default). Where: ARCHITECTURE §5.4, `picture.rs`.
- **The output format is the original's, or the one chosen.** With `format` null, HEIC and GIF become JPG, since neither has a write format (`Format` has no HEIC or GIF); a chosen format overrides it. Metadata behaves as in convert: dates kept, GPS and everything else removed, background white. Where: `image_resize.rs`.
- **`do_not_enlarge` (on by default) compares the scale factor, not the rounded size**, so a target one pixel larger still leaves the image untouched; proportions are always kept by scaling both sides with one factor. Where: `image_resize.rs`.
- **The resize is a `picture` operation** (`picture::resize`), run in `spawn_blocking` like decode and encode, with cancellation checked between the three steps. Where: `picture.rs`, `image_resize.rs`.
- **Existing error codes reused**: a resize failure maps to `image-encode-failed` ("The new picture could not be prepared"), and out-of-range options to `options-invalid`; no new locale key was added. Where: `image_resize.rs`.
- **Dependencies are optimised in development builds** (`[profile.dev.package."*"] opt-level = 3`): unoptimised, the image libraries need minutes for one phone photo, which made both the tests and `pnpm tauri dev` unusable on real pictures. The app's own crates stay unoptimised, quick to rebuild and to debug; the first build after a clean takes longer. Where: workspace `Cargo.toml`.

### PDF-01 Merge PDFs (#32)

- **Combining operations are a flag and a second run method on `Operation`** (`combines_inputs`, `run_combined`), rather than a second trait or a `run` that takes a list: per-item operations and their tests stay unchanged, and PDF-05 (images to PDF) reuses it. Where: `operation.rs`, ARCHITECTURE §5.1.
- **A combining job is one run in the queue, and its items share one state**: all done with the output on the first item, all failed with the same error, or all cancelled. The `Job` and `JobItem` shapes do not change, so the queue screen lists the one output as it does for any job; `JobContext` now covers a range of items and reports progress for each. Where: `queue.rs`, `job.rs`, ARCHITECTURE §5.3.
- **The merged file is `<first file>-merged.pdf`, where the first file's outputs would go** (next to it, or in the chosen output folder), through the usual output rules: written to a hidden partial file, renamed only when the whole merge succeeded, never over an existing name. Where: `pdf_merge.rs`, ARCHITECTURE §5.2.
- **The error of a merge names the file at fault** in its `name` argument (`pdf-encrypted`, `file-damaged`, and the file-opening codes), since every item carries it and the interface would otherwise name the first file. Where: `pdf_merge.rs`.
- **Retrying a failed merge retries every file, in order**, as soon as one of its files is chosen: merging only the chosen ones would give another document. Where: `Queue::retry`.
- **Bookmarks are on by default**, as on the screen; each original is a top-level bookmark titled with its file name without extension (UTF-16 when not ASCII), pointing at its first page, and the result opens with the bookmarks panel (`PageMode /UseOutlines`). The originals' bookmarks are dropped. Where: `pdf_merge.rs`.
- **A PDF protected by an owner password only is merged; one that needs a password to open is refused with `pdf-encrypted`** (maintainer decision). lopdf decrypts the first kind on load with the empty password, and the merged file is a new document written without encryption, so the author's printing or editing restrictions do not carry over. lopdf's own decryption errors map to `pdf-encrypted`, its I/O errors to `file-unreadable`, every other error to `file-damaged`. lopdf's messages are not logged, as they may quote the file's content. Where: `pdf_merge.rs`.
- **Internal links by name keep working** (maintainer decision). Each original's named destinations (the `/Names` tree and the older `/Dests` dictionary) are resolved to explicit destinations, and every link annotation `/Dest` and `GoTo` action `/D` that uses one of those names is rewritten to the explicit destination, since the originals' catalogs and their names are dropped. A name the original does not define is left as it is; explicit destinations keep pointing at their page, renumbered with it. Where: `pdf_merge.rs`.
- **Forms stay fillable** (maintainer decision). The originals' `/AcroForm` fields are gathered into one `/AcroForm` with `/NeedAppearances` if any original had it, the `/DR` resources (the first form's resource wins on a name clash), the first `/DA` and the calculation order `/CO`; `/XFA` and signature flags are dropped. A later file's top-level field whose name an earlier file already uses is put under a new parent field named after the file (without extension), so `total` in `invoice-2.pdf` becomes `invoice-2.total` and filling one copy does not fill the other. A parent field is used rather than renaming `/T` to `invoice-2.total`, because a partial field name may not contain a period (ISO 32000-1 §12.7.3.2); dots in the file name become underscores for the same reason. Where: `pdf_merge.rs`.
- **Accessibility tags are dropped**: the merged file has no `/StructTreeRoot` or `/MarkInfo`. Merging structure trees reliably is out of scope for 0.1. Where: `pdf_merge.rs`.
- **Inherited page attributes are copied onto each page before renumbering** (MediaBox, CropBox, Resources, Rotate), since each original's page tree is replaced; the walk up the tree stops after 64 levels so a damaged file cannot loop. The result keeps the highest PDF version of its originals. Where: `pdf_merge.rs`.
- **New dependency: `lopdf` 0.47 (MIT), without its default features except `rayon`** (no `chrono`), as ARCHITECTURE §5.4 planned: pure Rust, reads, writes and encrypts PDF. Where: workspace `Cargo.toml`.

### Faster checks (#33)

- **`pnpm check` is now `scripts/check.js`**, running the same steps grouped into rust (fmt, clippy, `cargo test`), ui (Prettier, type check, lint, interface tests) and scripts (the script tests, locale check, licence check). rust and scripts run in parallel, then ui; the steps of a group run in order and stop at the first failure, so no failure is missed. Each group's output is buffered and printed as one block when the group ends, then a summary line per group (passed/failed, seconds). Where: DEVELOPMENT §3, `scripts/check.js`.
- **ui runs after rust and scripts, not alongside them**: on this machine, running the Vitest suite at the same time as the two cargo groups made `a11y-screen-reader` "announces the message when Show in folder is refused" fail with an empty message (a worker timed out under the load). Running ui alone removes the flake.
- **`pnpm check --changed` runs only the groups a changed file belongs to**, compared with `origin/dev` (committed, staged, unstaged and untracked files). rust: `crates/`, `app/src-tauri/`, `Cargo.toml`, `Cargo.lock`, `deny.toml`; ui: `app/ui/`, `locales/`; scripts: `scripts/`, `locales/`, `deps/`, `Cargo.lock`, `package.json`, `pnpm-lock.yaml`. Markdown and `docs/` run nothing and say so. Where: `scripts/check.js`.
- **pnpm and prettier run through node, never a shell**: on Windows they are `.cmd` shims that `CreateProcess` cannot run, so they are resolved to `node <entry>` with an argument array. `cargo` and `node` are real executables and are spawned directly. Where: `scripts/check.js`.
- **sccache is part of the Windows setup** (`RUSTC_WRAPPER=sccache`) so every worktree shares one Rust build cache, which keeps the repeated full checks cheap. Where: DEVELOPMENT §2.
- **Measured on this machine**: a full run with all three groups in parallel made the Vitest suite fail once (`a11y-screen-reader` "Show in folder is refused" returned an empty message under the load; the ui group took 813.5s wall while the two cargo groups ran) and the rust group hit an sccache connection reset (526.8s). `pnpm check --changed` with only the scripts group took 24.7s. The machine was too slow for three clean sequential-vs-parallel runs in this session, so "ui after them" is the safe ordering; the maintainer can re-measure once the Rust cache is warm.

### PDF-02 Split a PDF or extract pages (#34)

- **`SplitOptions` is a tagged enum, not a struct**: `{ "mode": "every-page" }` or `{ "mode": "pages", "pages": [1, 3, 7] }`, exactly what the screen sends. An unknown field is refused before the job is queued, but not by `deny_unknown_fields` — serde ignores it on an internally-tagged enum (and ts-rs warns about it) — so the allowed keys are checked explicitly in `validated`. Where: `pdf_split.rs`.
- **The shared `pdf` module** now holds what merge and split both need, where two copies would have to change together: loading a PDF (owner-password-only processed, one that needs a password refused `pdf-encrypted`, otherwise `file-damaged`), copying inherited page attributes onto a page, and the file's stem. Where: `pdf.rs` (like `picture`, public once the page count command needed it).
- **A page beyond the document is refused with `options-invalid`** by the engine after it reads the page count, before any output file or folder is created; the screen already checks the range first (criterion 3). No new error code or locale key. Where: `pdf_split.rs`.
- **Every page writes `<stem>-page-01.pdf`… into a folder named `<stem>`** in the destination, zero-padded to the page count's width; "pages" writes `<stem>-pages.pdf` next to the original through the existing output rules. Where: `pdf_split.rs`.
- **The output rules gained a folder API** (`JobContext::create_output_folder` + `OutputFolder::create_file`): the folder is created empty under a name that does not exist yet (numbered ` (2)`, ` (3)` like files, chosen by `create_dir` itself), files inside are renamed by the same no-clobber rule, and a guard on the folder and on each file removes it when the item fails or is cancelled, so nothing partial is left and the original and existing folders are never touched. Where: `output.rs`, `job.rs`, ARCHITECTURE §5.2.
- **Extracting pages clones the document and keeps the chosen pages under one flat page tree**, copying inherited attributes (MediaBox, CropBox, Resources, Rotate) onto each page first, then pruning unreferenced objects — the same machinery merge uses. Every-page clones the document once per page, so a very large document is quadratic; a 20-page split is instant. Where: `pdf_split.rs`.
- **The page count is asked by the split screen on demand**, through a `files::count_pdf_pages` command that calls `pdf::page_count`; it is not computed for every dropped file, so dropping many large PDFs stays fast. The shared `pdf` module becomes public for this. Where: `pdf.rs`, `files.rs`, `bindings.rs`.

### PDF-05 Turn images into a PDF (#35)

- **`images_to_pdf` is a combining operation** (`combines_inputs`, `run_combined`), reusing the shape PDF-01 added: one output on the first item, the other items done with no outputs, and a shared error whose `name` argument names the file at fault. Where: `images_to_pdf.rs`, ARCHITECTURE §5.1.
- **The output is `<first image stem>-document.pdf`**, written through the output rules where the first file's outputs go. Where: `images_to_pdf.rs`.
- **One page per image, upright, in the order of the items.** EXIF orientation is applied by `picture::decode`; transparent areas become white. Where: `images_to_pdf.rs`.
- **Embedding keeps quality and size sensible.** An upright JPEG (EXIF orientation 1 or absent) is embedded as its original bytes (`/DCTDecode`, no re-encode); a rotated JPEG and the other lossy kinds (HEIC, AVIF, WebP) are re-encoded as JPEG quality 90; lossless kinds (PNG, BMP, TIFF, GIF) become Flate-compressed RGB 8-bit. Where: `images_to_pdf.rs`.
- **A4 (595.28 x 841.89 pt) and Letter (612 x 792 pt) pages turn landscape when the image is wider than tall.** The image is scaled up or down to fit inside the margins (10 mm by default, 0–50 mm), aspect kept, centred. Where: `images_to_pdf.rs`.
- **"Fit image" makes the page exactly the image at 96 dpi** (1 px = 0.75 pt), with no margin. Where: `images_to_pdf.rs`.
- **`lopdf` builds the document instead of `printpdf`**, which ARCHITECTURE §5.4 had planned: lopdf is already a dependency (PDF-01), so images → PDF adds no crate, and it gives the fine control the embedding rules need (raw JPEG `DCTDecode` versus Flate RGB). Where: ARCHITECTURE §5.4, `images_to_pdf.rs`.
- **No position leaves in the document.** An upright JPEG embedded as its own bytes goes through `picture::without_personal_exif` first, like the copy IMG-02 keeps: dates stay, GPS and the rest go; the re-encoded paths already keep only the date taken. Where: `images_to_pdf.rs`.
- **CMYK and YCCK JPEGs are re-encoded**, not embedded as their own bytes: their frame header is read directly, since the `image` decoder reports them as RGB after converting them. Where: `images_to_pdf.rs`.
- **Open point: memory.** Pixels are decoded one image at a time, but every encoded image stays in the document until it is saved, so 200 phone photos hold about their total size (around 1 GB) in memory. Streaming pages to disk would need a PDF writer of our own; worth it only if users hit it.
- **Open point: the margin is a whole number of millimetres** (0–50). Fractional margins can come later if users ask.

### Live check output (#36)

- **`pnpm check` streams every step's output as it runs**, each line prefixed with its group (`[rust]`, `[ui]`, `[scripts]`), and prints when each step starts and how long it took, so a long check can be followed in a terminal or with `tail -f` on a log. A failed step's full output is repeated at the end. `node scripts/check.js` without `--verbose` prints only each step's start and result. Where: `package.json`, `scripts/check.js`, DEVELOPMENT §3.

### PDF-04 Turn PDF pages into images (#37)

- **One folder per PDF, like split.** `pdf_to_images` writes `<stem>-p1.png`… into a new folder named after the file (`ctx.create_output_folder`), page numbers zero-padded to the page count's width (`-p1` for 5 pages, `-p01` for 20). Progress is reported per page, cancellation checked between pages, and a failure or cancel removes the folder. Where: `pdf_to_images.rs`.
- **Options: `format` png (default) | jpg | webp, `dpi` 72 to 300 (default 150), `quality` 1 to 100 (default 85).** Quality applies to JPG only: WEBP is written lossless by `picture::encode`, as for the image tools, so the field is documented as JPG only rather than silently half-applied. The format is its own enum (`PageImageFormat`) so the schema offers only the three formats the story names. Where: `pdf_to_images.rs`, `bindings.rs`.
- **Pages are rendered on white with forms and annotations**, flattened to RGB before encoding (no alpha channel in PNG or WEBP), with no metadata. Where: `pdf_to_images.rs`.
- **A page whose bitmap would exceed the 1 GiB decode limit is refused with `image-too-large`** before PDFium allocates it; the size is computed as PDFium's renderer does (points times dpi / 72, rounded). Where: `pdf_to_images.rs`, `picture::MAX_DECODED_BYTES`.
- **A PDF that needs a password gives `pdf-encrypted`; one PDFium cannot open gives `file-damaged`.** The original is opened read-only by the engine and handed to PDFium as a reader, never as a path. Where: `pdf_to_images.rs`.
- **A missing PDFium gives `tool-missing`, not a new code.** The brief asked for a new code, but `tool-missing` ("A part of the app is missing. Reinstall Socle Tools") already says exactly this in English and French and is the code ARCHITECTURE gives a missing binary; a new code would also have needed `app/ui/src/lib/errors.ts`, which this change does not touch. Where: `pdfium.rs`.
- **PDFium is bound once per process, on first use, behind one lock held while a document is open**, and used only from `spawn_blocking`: PDFium is not thread-safe and `pdfium-render` can bind only once. Two PDF → images jobs therefore render one after the other. The app gives the library folder at start (`pdfium::set_library_folder`); binding on first use lets the app start without it. Where: `pdfium.rs`, `tools.rs`.
- **PDFium 158.0.8125.0 (`chromium/8125`) from `bblanchon/pdfium-binaries`, pinned for the four targets**, with `pdfium-render` 0.9.6 on its `pdfium_8125` API (MIT OR Apache-2.0; `default-features = false`, `thread_safe` kept). The archives are about 3.5 to 3.9 MB, the library 7.4 to 8 MB. The pins were computed by downloading each archive and hashing it and the library inside; the archive hashes match the digests GitHub shows. Where: `deps/libraries.json`, ARCHITECTURE §8.
- **PDFium is not built by `deps.yml` and gets no `deps-<date>` source archive**: its notice links the PDFium branch on googlesource (`source`) and the manifest also records the build it comes from (`build`). It is BSD-3-Clause with Apache-2.0 parts and its bundled libraries are all permissive or GPL-3.0 compatible, so no source must ship with it. Where: ARCHITECTURE §8, `third-party-licenses.js`.
- **`fetch-deps` extracts the library itself from the `.tgz`** (gunzip with `zlib`, a small ustar reader) instead of calling `tar`: Git Bash's GNU tar reads `C:\...` as a remote host, and the script stays without a new npm package. It checks the archive's SHA-256, then the extracted library's, and fetches libraries before sidecars. Where: `scripts/fetch-deps.js`.
- **Bundled by `tauri.build.conf.json` only**, like the notices, so `cargo build` and `pnpm tauri dev` work without it; a debug build reads `app/src-tauri/libraries/`, a release build the `libraries/` folder of its resources. Where: `tools.rs`, ARCHITECTURE §8.
- **`Progress::of` and `pdf::digits` are shared**: the percentage was written three times (images to PDF, split, and now here), the page-number width twice with names that must stay in step. Where: `job.rs`, `pdf.rs`.
- **Open point: `fetch-deps --target` replaces the library in `libraries/`**, one target at a time; both macOS targets use the same file name. Release builds run one target per runner, so this is enough for now.

### First sidecar builds (#38)

- **FFmpeg 8.1.4 and qpdf 12.4.2 are pinned from the `deps-2026-12-03` release**, built by `deps.yml` for Windows x64, macOS (Apple Silicon and Intel) and Linux x64, with their sources and build scripts published in the same release. `pnpm fetch-deps` now gets both and checks their SHA-256. Where: `deps/sidecars.json`.
- **`dev` is the repository's default branch**, because GitHub only lets a workflow be started by hand from the default branch, and every pull request goes into `dev`.
- **Open point: `deps.yml` cannot open its own pull request.** The repository does not allow GitHub Actions to create pull requests, so its last step failed after pushing `chore/deps-<date>`; the pins were carried onto `dev` by hand (the workflow's branch started before later merges). Either allow it in Settings → Actions → General ("Allow GitHub Actions to create and approve pull requests"), or change the step to print the branch for a person to open.

### PDF-03 Compress a PDF (#39)

- **Two steps, as ARCHITECTURE §5.4 says.** The engine loads the PDF with `lopdf`, re-encodes its oversized images and saves the result to a hidden file in the destination; qpdf then rewrites that file into a second hidden file, which becomes `<name>-compressed.pdf`. qpdf never reads the original. Where: `pdf_compress.rs`.
- **Levels: Light 200 dpi / mozjpeg quality 85, Recommended (default) 150 dpi / 75, Strong 100 dpi / 60.** 150 dpi keeps scanned text sharp at 100 % zoom. In the tests, three A4 pages of 3000 x 4000 photo-like JPEGs (12.4 MB) become 0.13 MB at Recommended, and one page of 2400 x 3200 (2.6 MB) gives 352 KB, 61 KB and 8 KB for the three levels. The pictures in the tests are synthetic; the values have not been tuned on real scans. Where: `PdfCompressLevel`.
- **Which images are touched.** An image is re-encoded only when it is larger than the level's resolution, and replaced only when the new stream is smaller. Its drawn size is read from the page content (`q`, `Q`, `cm`, `Do`), the largest when it is drawn several times; an image whose drawn size is unknown (only drawn inside a form XObject, or not drawn) is capped at an A4 page's long side at the level's resolution. Only 8-bit grey or RGB images (device or ICC-based), stored as JPEG or Flate, are re-encoded, as JPEG; masks, images with an `SMask` or `Mask`, images used as a mask, CMYK, indexed, JBIG2, JPEG 2000 and inline images are left as they are. An image that cannot be decoded is left as it is too, since viewers may still show it. Images are processed one at a time off the async runtime, cancellation is checked between them, and progress goes from 0 to 90 % across the images. Where: `pdf_compress.rs`.
- **qpdf flags (12.4.2): `--object-streams=generate --compress-streams=y --recompress-flate --compression-level=9 --warning-exit-0`.** The last one keeps a file qpdf repairs with warnings (exit code 3) from failing the job. Input and output are separate absolute arguments through the runner's guard; `--replace-input` is never used and the guard refuses it. Where: `pdf_compress.rs`.
- **"Not smaller" is a done item with no output and a notice.** `ItemState::Done` now carries an optional `notice` (an `OpError`, absent otherwise, so the TypeScript type gains only `notice?: OpError`). An operation returns `OpError::new(NOT_SMALLER).named(path)`; the queue ends the item done, keeps no output and sets `notice` to that code with the file's `name`, so the job is done and sends `job-done`. The screen and the queue are meant to show the existing `error-not-smaller` message ("… is already as small as it can be, so the original was kept.") from `notice.code`, as a note rather than an error, with no retry; that wiring is not part of this change. Unlike IMG-02, which keeps a copy marked `kept_original`, nothing is written, as the story asks. Where: `job.rs`, `queue.rs`, `operation.rs`.
- **The engine runs sidecars through one runner the app sets at start** (`sidecar::set_runner`), like the PDFium folder. `pnpm tauri dev` and the tests use `Runner::fetched`, which reads the binaries `pnpm fetch-deps` placed in `app/src-tauri/binaries/` under their target names (`qpdf-x86_64-pc-windows-msvc.exe`); an installed app uses `Runner::new` on its executable's folder, where Tauri's `externalBin` puts `qpdf.exe`. Runner errors become codes in one place: a missing, unpinned, altered or unstartable binary is `tool-missing`, a refusal by the guard or a failed run `job-failed`. A refusal is a bug in an operation, never the user's doing, so it gets no message of its own: it is logged as `sidecar-unsafe-arguments` with the operation id (ARCHITECTURE §6.1 now says so). Where: `crates/engine/src/sidecar.rs`, `crates/sidecar/src/runner.rs`, `tools.rs`.
- **Shared helpers.** `picture::mozjpeg` (the mozjpeg encoder with its unwinding guard) is now used by image compression and PDF compression; `OpError::named` replaces the copies in merge and images to PDF; `TOOL_MISSING` moved to `operation.rs` for PDFium and sidecars. Where: `picture.rs`, `operation.rs`.
- **Open point: `externalBin` is still not set** (DIST-01), so an installed build has no qpdf and PDF compression fails there with `tool-missing`; `pnpm tauri dev` works after `pnpm fetch-deps`.
- **Open point: images are re-encoded one after the other.** A 50-page scan takes some seconds per level; images could be processed in parallel with `rayon` if users find it slow. Images inside form XObjects keep the A4 cap rather than their real drawn size.

### MEDIA-01 Convert a video (#40)

- **One FFmpeg run per file, with fixed arguments per target.** MP4, MOV and MKV get H.264 (`libx264 -preset medium -crf 20`) and AAC 192 kb/s; WEBM gets VP9 (`libvpx-vp9 -crf 31 -b:v 0 -deadline good -cpu-used 4 -row-mt 1`) and Opus 128 kb/s; AVI gets MPEG-4 Part 2 tagged `XVID` (`-q:v 3`) and constant-bitrate MP3 192 kb/s, since variable-bitrate MP3 in AVI drifts in some players. MP4 and MOV add `-movflags +faststart`. CRF 20 and the bitrates aim at "looks like the original", not at a small file: that is MEDIA-02's presets. Every codec is in our reduced build, which was not changed. Where: `media_convert.rs`, ARCHITECTURE §8.
- **What every target shares.** `-map 0:v:0 -map 0:a:0?`: the first picture and the first sound if any; subtitles, data tracks (GPS, timecode) and attachments are left out, since most targets refuse them. `-pix_fmt yuv420p`, so a 10-bit phone video plays everywhere. `crop=trunc(iw/2)*2:trunc(ih/2)*2` drops the last row or column of an odd-sized video, which libx264 refuses in 4:2:0, rather than rescaling it. No timestamp or sync option: FFmpeg keeps the input's timestamps and applies its rotation by default. `-f <muxer>` names the container, since the reserved output ends in `.part`. Where: `media_convert.rs`.
- **Accepted inputs are the four video kinds the engine detects**: MP4 (and M4V), MOV, MKV and WEBM. AVI, WMV, FLV and MPEG-TS files are classified `unknown` and so refused before the job starts, although our FFmpeg can read them. Resource `Media`: one video at a time.
- **Progress comes from the runner as it was**: the duration from FFmpeg's own input analysis (`Duration:` on standard error), the position from `-progress pipe:1` (`out_time_us`), every half second; 99 % at most until FFmpeg says it has finished. **Time left stays computed in the interface** from the job's start and that percentage (JOB-01), so `Progress` and the events are unchanged: the interface reads `job-progress` → `items[].progress` (`{ type: "percent", value }`). FFmpeg does the work in its own process; the async runtime only reads its output.
- **An input FFmpeg cannot use is `file-damaged`**, named after the file. The runner watches FFmpeg's standard error for `Error opening input file` (damaged or not a media file) and `matches no streams` (no video stream for `-map 0:v:0`); when the run then fails, it returns the new `SidecarError::UnreadableInput`, which the engine maps to `file-damaged`. FFmpeg's messages are not translated, so they are the same on every system; its exit code alone does not say which error it was. Any other failure stays `job-failed`, a missing FFmpeg `tool-missing`. `FILE_DAMAGED` moved to `operation.rs`, now that it is not only a PDF code. Where: `crates/sidecar/src/runner.rs`, `tool.rs`, `crates/engine/src/sidecar.rs`.
- **The tests make their own videos with the fetched FFmpeg.** Our build has no `lavfi` test sources and no raw video input, so the tests write a small AVI of Motion JPEG pictures and PCM sound themselves, then turn it into an H.264 + AAC MOV with FFmpeg. It cannot be HEVC: the build has the HEVC decoder but no encoder (no x265). The tests read the results with FFmpeg too (`-i` for the duration and the codecs, `-debug_ts` for the first timestamp of each stream), started with `std::process::Command` from the test code only. Where: `crates/engine/tests/media_convert.rs`.
- **Open point: no size estimate yet** (`estimate_output_size`), so a conversion is not checked against the free space before it starts; a converted HEVC video can be about twice its original size.
- **Open point: the interface is not wired.** The Convert video screen (`convert-video` in `catalog.ts`) still has no `operation`, so it is refused before Rust is called; wiring it to `media_convert` and its texts are left to the interface part of this story.
- **Open point: the FFmpeg progress fixtures are still hand-written** (`fixtures/sidecar/ffmpeg-*.txt`). A real recording of the reduced build gives a first percentage well above 0 on a short clip, so replacing them also means changing the runner test that expects 0 first.
- **Hand test still open:** convert a real iPhone HEVC MOV (rotated, 10-bit HDR) and a 1 GB video on Windows, and play the results in the Films & TV app and VLC.

### MEDIA-03 Extract the audio of a video (#41)

- **One probe, then one FFmpeg run per file.** The probe runs FFmpeg once with `-i <input>` (the new `Runner::describe`) and returns its description of the input on standard error; that one description answers two questions: whether the input has a sound at all, and the codec of the first one. The extraction then maps only `0:a:0` with `-vn`. Where: `crates/sidecar/src/runner.rs`, `crates/engine/src/sidecar.rs`, `media_extract_audio.rs`.
- **MP3 re-encodes with `libmp3lame -q:a 2` (VBR quality 2); M4A copies an AAC stream and re-encodes anything else with `aac -b:a 192k`; WAV copies a `pcm_s16le` stream and re-encodes anything else with `pcm_s16le`.** The copy-versus-re-encode decision is one helper (`copy_audio`) fed by the codec read from the description, so a source already in the target codec is never re-encoded. The muxer is named with `-f` (`mp3`, `ipod`, `wav`), since the reserved output ends in `.part`. Where: `media_extract_audio.rs`.
- **A video without a sound fails with the new `no-audio-track`** code, named after the file, rather than `file-damaged`: the file is fine, it just has nothing to extract. The code has English and French messages; adding it to the interface's `ERROR_CODES` (`app/ui/src/lib/errors.ts`) is left to the interface part of this story. Where: `media_extract_audio.rs`, `locales/`.
- **The output is `<name>-audio.<ext>`**, through the usual output rules: a hidden partial file renamed only on success, never over an existing name. Where: `media_extract_audio.rs`.
- **The tests make their own videos with the fetched FFmpeg**, as MEDIA-01 does: an AAC MOV at 96 kb/s and a `pcm_s16le` MOV for the copy cases, and a MOV with no sound for the error. "Copied" is proven by the codec staying the same and the bitrate unchanged; "re-encoded" by the codec changing. Where: `crates/engine/tests/media_extract_audio.rs`.
- **Open point: the interface is not wired.** The Extract audio screen (`extract-audio` in `catalog.ts`) still has no `operation`, so it is refused before Rust is called; wiring it to `media_extract_audio` and adding `no-audio-track` to `ERROR_CODES` are left to the interface part of this story.

### MEDIA-02 Compress a video with a preset (#42)

- **Four presets, one H.264 MP4 recipe each.** All write 8-bit 4:2:0 (`-pix_fmt yuv420p`) MP4 with `-movflags +faststart`, map the first picture and sound (`-map 0:v:0 -map 0:a:0?`) and crop odd sizes to even. WhatsApp: cap the shorter side at 720 ("up to 720p"), CRF 28, AAC 128 kb/s. Discord: same 720p, target 10 MB in two passes, AAC 96 kb/s. Email: same 720p, target 20 MB in two passes, AAC 96 kb/s. Smaller: same resolution, CRF 28, AAC 128 kb/s. The arguments live in `media/presets.rs` with a unit test each, and the shared mapping, crop and `+faststart` moved there from `media_convert.rs` so the two operations cannot drift. Where: `media/presets.rs`, `media/mod.rs`, ARCHITECTURE §8.
- **"Up to 720p" caps the shorter side**, so a portrait phone video keeps its shape: `scale=if(gte(iw\,ih)\,-2\,min(iw\,720)):if(gte(iw\,ih)\,min(ih\,720)\,-2)`, chained after the crop, never enlarging and keeping even sizes (`-2`). Where: `media/presets.rs`.
- **Two passes compute the video bitrate from the duration**: `(target bytes × 8 × 0.97) / seconds − audio bitrate`, where MB is decimal (10 000 000 / 20 000 000 bytes) and the 0.97 leaves room for the sound and the container. Pass 1 writes `-pass 1 -an` and discards its output, pass 2 writes the output, and the statistics go in a fresh folder in the destination (`tempfile::tempdir_in`), removed when it drops at the end, on failure and on cancel. The duration comes from the new `Runner::duration`, which reads the `Duration:` line of the description `Runner::describe` (MEDIA-03) already returns, so there is one probe. Where: `crates/sidecar/src/runner.rs`, `crates/engine/src/sidecar.rs`, `video_compress.rs`.
- **A computed video bitrate below 150 kb/s is refused with the new `video-too-long-for-preset` code**, named after the file, before any encoding: at 720p that is no longer watchable. The message suggests trimming first (MEDIA-05) or choosing Smaller. Adding the code to the interface's `ERROR_CODES` (`app/ui/src/lib/errors.ts`) is left to the interface part of this story. Where: `video_compress.rs`, `locales/`.
- **The reduced FFmpeg has no `null` muxer**, so pass 1 writes `-f mp4` to the null device (`NUL` on Windows, `/dev/null` elsewhere, the new `socle-sidecar::NULL_DEVICE`) instead of `-f null`; the mp4 muxer writes to the device and discards it. Where: `socle-sidecar`, `video_compress.rs`.
- **The output is `<name>-compressed.mp4`** through the usual output rules. Progress maps pass 1 to 0–50 % and pass 2 to 50–100 % through the new `sidecar::run_half`. Where: `video_compress.rs`.
- **The media test helpers moved to `crates/engine/tests/media/`**, shared by convert and compress and parametrised by width, height and fps, so a 1080p clip or a long one-frame-per-second clip can be made quickly. Where: engine tests.
- **The screen sends the preset with `video_compress`** and lists `video-too-long-for-preset` in `ERROR_CODES`, so the warning names the file. The screen accepts every video kind as MEDIA-01 and MEDIA-03 do; an AVI is refused by Rust when the job starts. Where: `tools/compress-video/page.tsx`, `lib/catalog.ts`, `lib/errors.ts`.
- **Hand test still open:** a 3-minute 1080p phone video with Discord (at most 10 MB) and Email (at most 20 MB) on Windows, played in the Films & TV app.

### DL-01 Download a video from a link

- **yt-dlp 2026.11.23 is pinned from its official release, not built.** `deps/sidecars.json` gives per target the release binary (`yt-dlp.exe` for Windows x64, `yt-dlp_macos` for both Macs, `yt-dlp_linux` for Linux x64) and its SHA-256, computed from the downloaded files and checked against the release's `SHA2-256SUMS`; the entry has a `source` (the release page), which `update-sidecar-manifest` leaves as it is and the licence notices print. Licence: Unlicense; `deps/licenses/yt-dlp.txt` is the release's `LICENSE` and `THIRD_PARTY_LICENSES.txt` (the Python runtime and libraries bundled in the program). `pnpm fetch-deps` needed no change. Where: `deps/`, `scripts/update-sidecar-manifest.js`.
- **The guard gives yt-dlp an allow-list, not a deny-list.** yt-dlp accepts shortened option names (`--exe` is `--exec`), runs commands, reads configuration, cookies and link lists from files, so only the options the app uses pass, written in full, each with the kind of value it may have: `--paths` an existing folder (`Arg::Folder`), `--output` a plain file name (never `-`, no separator, no `..`). A link (`Arg::Link`) is accepted only for yt-dlp, as the last argument after `--`, and only `http`/`https`. Every run starts with `--ignore-config --no-plugin-dirs --no-js-runtimes --no-remote-components --no-playlist --no-warnings --newline --progress --progress-template <JSON>` and `--ffmpeg-location` set to the app's FFmpeg, checked against its pin like yt-dlp itself. Where: `crates/sidecar/src/guard.rs`, `tool.rs`, `runner.rs`, `invocation.rs`.
- **Links as items.** `Operation::takes_links` (true for `media_download` only) makes the queue check each "path" as a link (`media_download::check_link`: `http`/`https`, a host, no space or control character, at most 4096 bytes) instead of reading a file, with kind `unknown` and size 0, and require a destination folder. `start_job` skips the given-files check for such an operation (a link is not a path) and, with no folder on the screen or in Settings, sends the download to the system Downloads folder. Retry works as for files: same link, same folder. Where: `operation.rs`, `queue.rs`, `app/src-tauri/src/jobs.rs`.
- **Format: the best MP4 up to 1080p.** `bv*[height<=?1080][ext=mp4]+ba[ext=m4a]/b[height<=?1080][ext=mp4]/bv*[height<=?1080]+ba/b[height<=?1080]/wv*+ba/w`, with `--merge-output-format mp4 --remux-video mp4`, so the result is always MP4 without re-encoding. `<=?` lets a format with no known height through; the last two choices give a video offered only above 1080p in its lowest quality rather than failing. Options: `MediaDownloadOptions { quality: "best-1080" }` (`serde(default, deny_unknown_fields)`), room left for DL-04 (sound only) and DL-05 (a chosen height). Where: `media_download.rs`.
- **Resume and cancel.** yt-dlp writes into the destination folder under `.socle-download-<first 8 bytes of SHA-256 of link and quality>`, keeping its `.part` files there; the same link and quality give the same name, so a retry after a cut resumes (`--continue` is yt-dlp's default). A failed download keeps its partial files for that retry; a cancelled one removes them. When yt-dlp succeeds, the file is adopted as an output (`output::adopt`: it must be a hidden file directly in the destination) and renamed `<title>.mp4` by the no-clobber rename, numbered when taken; the title is printed by yt-dlp after the move and made a safe file name (no reserved characters, no leading dot, no Windows device name, at most 80 characters, `video` when empty). Two downloads of the same link at once get different names and the second does not resume. Where: `media_download.rs`, `output.rs`, `job.rs`.
- **Progress.** yt-dlp prints one JSON line per step (`status`, `downloaded_bytes`, `total_bytes`, `total_bytes_estimate`); the picture and the sound come one after the other, so the finished ones are added to the current one and the percentage never goes back; 99 % at most until yt-dlp ends, 100 once the output is adopted. No speed or time left: the interface computes time left from the percentage, as for conversions. Where: `crates/sidecar/src/progress.rs`.
- **Link analysis.** `analyze_link(url)` (Tauri command, `links.rs`) runs `--dump-single-json --no-simulate --skip-download --write-thumbnail` into a folder of its own inside the app's temporary folder, removed afterwards, with a 2-minute limit (then `network-error`). It returns `DownloadInfo { url, title, site, duration_seconds, thumbnail, has_video, qualities }`; `site` is the page's domain without `www.`; each quality is a height with an estimated size (the site's size, else bit rate times duration, plus the best sound when the picture has none). **The thumbnail is a `data:` URL**, not the site's address, since the webview loads no remote content (CSP `img-src 'self' data:`); only JPEG, PNG and WebP up to 2 MB. A playlist or channel is `link-unsupported`. New crate: `base64` 0.23 (MIT or Apache-2.0) to make the data URL. Where: `media_download.rs`.
- **Error codes: four, all with existing English and French messages.** yt-dlp's `ERROR:` line is read into a reason (`LinkProblem`): unsupported site or no video → `link-unsupported`; private, sign-in, password, removed, geo-blocked or HTTP 404/410 → `link-private` (its message already says "private or no longer available"); no connection → `network-error`; any other yt-dlp failure → `download-failed`. yt-dlp's own text is logged (info level for a link problem, debug for its standard error, which names the link), never sent to the interface. Where: `crates/sidecar/src/error.rs`, `crates/engine/src/sidecar.rs`.
- **The reminder setting is `download_reminder_seen`** (bool, default false) in the settings file, `SettingsView` and `SettingsChanges`, like `welcome_seen`. Where: `crates/store/src/settings.rs`, `app/src-tauri/src/settings.rs`.
- **Tests need no network.** `crates/engine/tests/media_download.rs` serves, from a local HTTP server, a page describing its video in JSON-LD (as many sites do), an H.264 + AAC MP4 made with the fetched FFmpeg and a JPEG thumbnail; the cut test breaks the connection halfway and refuses the resume, then retries and checks yt-dlp asked for the rest with `Range`. The video comes from MEDIA-02's shared helpers (`tests/media/`). Unit tests cover the guard, the error lines (`fixtures/sidecar/yt-dlp-errors.txt`) and the progress lines (`fixtures/sidecar/yt-dlp-progress.txt`).
- **Open point: no JavaScript runtime.** yt-dlp runs with `--no-js-runtimes --no-remote-components` until DL-03 brings Deno, so YouTube may offer fewer formats or refuse some videos. Updating yt-dlp without an app release is DL-02; the runner's data-folder `components/` path is untouched for it.
- **Open point: partial files after a failure stay until a retry.** On Windows they are visible (`.socle-download-….mp4.part`) in the destination, and nothing removes them if the person never retries.
- **Open point: no free-space check for downloads**: an item from a link has size 0 and no estimate.
- **The screen is wired.** The Tauri adapter maps `analyze_link`'s snake_case `DownloadInfo` to the interface's and turns a rejected code into `{ ok: false, error }`; `download-video` runs `media_download` with `{ quality: 'best-1080' }`, and its quality list offers only that choice until DL-04 and DL-05. The reminder shows on the first download only and saves `download_reminder_seen`. The queue shows the analysed title (`Job.title`, kept by the interface through `list_jobs` and retries) instead of the link. An unknown duration shows `download-duration-unknown`. `THUMBNAIL_NAME` and `UNTITLED` are file names, not error codes, so the locale check skips them. Where: `lib/api/tauri.ts`, `tools/download-video/`, `screens/queue/`, `scripts/check-locales.js`.
- **Hand test still open:** download from YouTube, TikTok, Instagram, Facebook, X and Vimeo on Windows; a private and a removed video; pull the network cable mid-download, then retry; cancel and check nothing is left in Downloads.
