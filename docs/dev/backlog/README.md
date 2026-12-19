# Socle Tools backlog

User stories of every version of Socle Tools, organised by **user journey** (what a person wants to do), not by code module. Each story says which version it belongs to. [PLAN.md](../PLAN.md) says what Socle Tools does, [ARCHITECTURE.md](../ARCHITECTURE.md) how it works; this backlog says what to build next and how to check it is done.

## How to use it

| You want to… | Read |
| --- | --- |
| Build a version | `releases/<version>.md` ([0.1](releases/0.1.md)): the ordered list of stories and the exit criteria |
| Work on one topic (e.g. PDF) | The journey file ([03-pdf-and-documents.md](03-pdf-and-documents.md)) |
| Work on one story (e.g. PDF-03) | That story only, through the tables below |
| Find every story of a version | This page, or `grep -n "Release: 0.2" docs/dev/backlog/*.md` |

## Rules

- **One story = one pull request**, with its acceptance criteria turned into tests. An agent splits a story into technical tasks itself.
- **Every story starts the same way**, so it can be searched:

  ```
  ### PDF-03 Compress a PDF
  Release: 0.1 · Persona: everyone · Status: todo · Depends on: FND-05, JOB-01
  ```

  Then one "As a…, I…, so that…" sentence, the acceptance criteria as Given / When / Then bullets, and `Refs` to the plan and the architecture (`PLAN §n` is section n of [`docs/dev/PLAN.md`](../PLAN.md), `ARCHITECTURE §n` of [`docs/dev/ARCHITECTURE.md`](../ARCHITECTURE.md), `DEVELOPMENT §n` of [`docs/dev/DEVELOPMENT.md`](../DEVELOPMENT.md)).
- **Release**: `0.1` to `0.6` (see [PLAN.md §13](../PLAN.md#13-roadmap)), then `1.0.0-rc` and `1.0`, which add no new stories; `later` means not planned in any release, a potential improvement (see [Potential improvements](#potential-improvements)). Only the current version's stories are detailed; the others are one sentence until their version starts.
- **Status**: `todo`, `in progress`, `done`, `later`.
- **IDs never change.** A story moved to another version keeps its ID and its file; only its `Release:` line changes. New stories take the next number of their journey.
- **A story that adds an operation** is done only when its texts exist in English and French and its errors have plain messages (JOB-05).
- **When a version starts**, create `releases/<version>.md` with its goal, ordered stories and exit criteria, and detail its stories.
- A story that reveals a gap in the plan or the architecture is not started until the gap is fixed there.

## Journeys

| Journey | Personas | 0.1 | 0.2 | 0.3 | 0.4 | 0.5 | 0.6 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Foundations](00-foundations.md) | maintainer | FND-01 … FND-15 (15) |  |  |  |  |  |
| [Get started](01-get-started.md) | everyone | START-01 … START-06, START-11 … START-15 (11) | START-07, START-10 |  |  |  | START-08, START-09 |
| [Run and follow jobs](02-run-and-follow-jobs.md) | everyone | JOB-01 … JOB-06, JOB-09 … JOB-14 (12) | JOB-07, JOB-08 |  |  |  |  |
| [Work with PDF and documents](03-pdf-and-documents.md) | everyone | PDF-01 … PDF-05 (5) | PDF-06 … PDF-09 (4) |  |  | PDF-10, PDF-11 |  |
| [Work with images](04-images.md) | everyone | IMG-01, IMG-02, IMG-03 | IMG-04 |  | IMG-05 |  |  |
| [Work with video and audio](05-video-and-audio.md) | everyone | MEDIA-01, MEDIA-02, MEDIA-03 | MEDIA-04, MEDIA-05, MEDIA-06 |  |  |  |  |
| [Download online videos](06-download.md) | everyone | DL-01 … DL-05, DL-07 (6) | DL-06 |  |  |  |  |
| [Get text from images, scans and voice](07-text-and-voice.md) | everyone |  |  |  | TEXT-01 | TEXT-02, TEXT-03, TEXT-04 |  |
| [Work with archives](08-archives.md) | everyone |  |  | ARC-01, ARC-02, ARC-03 |  |  |  |
| [Protect my privacy](09-privacy.md) | everyone |  |  | PRIV-01 … PRIV-04 (4) |  |  |  |
| [Work with AI assistants](10-ai-assistants.md) | assistant user, AI assistant |  |  |  |  |  |  |
| [Add features with modules](11-modules.md) | everyone |  |  |  |  | MOD-01 … MOD-05 (5) |  |
| [Stay up to date on any connection](12-stay-up-to-date.md) | everyone | UPD-01, UPD-07 | UPD-04 … UPD-06, UPD-08 (4) |  |  |  |  |
| [Get Socle Tools](13-distribution.md) | visitor, maintainer | DIST-01, DIST-02 | DIST-03 |  |  |  | DIST-04, DIST-05, DIST-06 |
| [Help improve Socle Tools](14-help-improve.md) | everyone, contributor | FEED-04, FEED-05 |  |  |  |  | FEED-01, FEED-02, FEED-03 |

Total: 112 stories — 54 in 0.1, 20 in 0.2, 7 in 0.3, 2 in 0.4, 10 in 0.5, 8 in 0.6, 11 later.

## 0.1 — First base

The ordered list and the exit criteria are in [releases/0.1.md](releases/0.1.md).

## 0.2 — Complete everyday

| ID | Story | File |
| --- | --- | --- |
| START-07 | Open files with Socle Tools from my file manager | [01-get-started.md](01-get-started.md#start-07-open-files-with-socle-tools-from-my-file-manager) |
| START-10 | Drop a folder and get the files inside | [01-get-started.md](01-get-started.md#start-10-drop-a-folder-and-get-the-files-inside) |
| JOB-07 | See my recent jobs | [02-run-and-follow-jobs.md](02-run-and-follow-jobs.md#job-07-see-my-recent-jobs) |
| JOB-08 | Get notified when a long job finishes | [02-run-and-follow-jobs.md](02-run-and-follow-jobs.md#job-08-get-notified-when-a-long-job-finishes) |
| PDF-06 | Rotate, reorder and delete pages | [03-pdf-and-documents.md](03-pdf-and-documents.md#pdf-06-rotate-reorder-and-delete-pages) |
| PDF-07 | Protect a PDF with a password | [03-pdf-and-documents.md](03-pdf-and-documents.md#pdf-07-protect-a-pdf-with-a-password) |
| PDF-08 | Remove a password I know | [03-pdf-and-documents.md](03-pdf-and-documents.md#pdf-08-remove-a-password-i-know) |
| PDF-09 | Sign a PDF | [03-pdf-and-documents.md](03-pdf-and-documents.md#pdf-09-sign-a-pdf) |
| IMG-04 | Crop and rotate images | [04-images.md](04-images.md#img-04-crop-and-rotate-images) |
| MEDIA-04 | Compress a video with my own settings | [05-video-and-audio.md](05-video-and-audio.md#media-04-compress-a-video-with-my-own-settings) |
| MEDIA-05 | Trim a video or audio clip | [05-video-and-audio.md](05-video-and-audio.md#media-05-trim-a-video-or-audio-clip) |
| MEDIA-06 | Convert audio files | [05-video-and-audio.md](05-video-and-audio.md#media-06-convert-audio-files) |
| DL-06 | Download several links at once | [06-download.md](06-download.md#dl-06-download-several-links-at-once) |
| UPD-01 | See available updates with their size | [12-stay-up-to-date.md](12-stay-up-to-date.md#upd-01-see-available-updates-with-their-size) |
| UPD-04 | Resume an interrupted download | [12-stay-up-to-date.md](12-stay-up-to-date.md#upd-04-resume-an-interrupted-download) |
| UPD-05 | Pause downloads on a metered connection | [12-stay-up-to-date.md](12-stay-up-to-date.md#upd-05-pause-downloads-on-a-metered-connection) |
| UPD-06 | Import an update from a USB key | [12-stay-up-to-date.md](12-stay-up-to-date.md#upd-06-import-an-update-from-a-usb-key) |
| UPD-07 | Install only signed updates | [12-stay-up-to-date.md](12-stay-up-to-date.md#upd-07-install-only-signed-updates) |
| UPD-08 | Download from a mirror when the main server fails | [12-stay-up-to-date.md](12-stay-up-to-date.md#upd-08-download-from-a-mirror-when-the-main-server-fails) |
| DIST-03 | Signed installers on Windows and macOS | [13-distribution.md](13-distribution.md#dist-03-signed-installers-on-windows-and-macos) |

## 0.3 — Privacy and archives

| ID | Story | File |
| --- | --- | --- |
| ARC-01 | Create a ZIP, 7z or TAR archive | [08-archives.md](08-archives.md#arc-01-create-a-zip-7z-or-tar-archive) |
| ARC-02 | Extract a ZIP, 7z or TAR archive | [08-archives.md](08-archives.md#arc-02-extract-a-zip-7z-or-tar-archive) |
| ARC-03 | Extract a RAR or ISO file | [08-archives.md](08-archives.md#arc-03-extract-a-rar-or-iso-file) |
| PRIV-01 | See and remove personal details in photos | [09-privacy.md](09-privacy.md#priv-01-see-and-remove-personal-details-in-photos) |
| PRIV-02 | Remove metadata from PDF and Office files | [09-privacy.md](09-privacy.md#priv-02-remove-metadata-from-pdf-and-office-files) |
| PRIV-03 | Generate passwords | [09-privacy.md](09-privacy.md#priv-03-generate-passwords) |
| PRIV-04 | See and remove personal details in videos | [09-privacy.md](09-privacy.md#priv-04-see-and-remove-personal-details-in-videos) |

## 0.4 — On-device AI

| ID | Story | File |
| --- | --- | --- |
| IMG-05 | Remove the background of an image | [04-images.md](04-images.md#img-05-remove-the-background-of-an-image) |
| TEXT-01 | Extract text from an image or a scanned PDF | [07-text-and-voice.md](07-text-and-voice.md#text-01-extract-text-from-an-image-or-a-scanned-pdf) |

## 0.5 — Modules

| ID | Story | File |
| --- | --- | --- |
| PDF-10 | Convert Word, Excel and PowerPoint to PDF | [03-pdf-and-documents.md](03-pdf-and-documents.md#pdf-10-convert-word-excel-and-powerpoint-to-pdf) |
| PDF-11 | Convert a PDF to an editable Word document | [03-pdf-and-documents.md](03-pdf-and-documents.md#pdf-11-convert-a-pdf-to-an-editable-word-document) |
| TEXT-02 | Transcribe an audio or video file | [07-text-and-voice.md](07-text-and-voice.md#text-02-transcribe-an-audio-or-video-file) |
| TEXT-03 | Record and transcribe from the microphone | [07-text-and-voice.md](07-text-and-voice.md#text-03-record-and-transcribe-from-the-microphone) |
| TEXT-04 | Extract text in other scripts | [07-text-and-voice.md](07-text-and-voice.md#text-04-extract-text-in-other-scripts) |
| MOD-01 | Install a module when I open its feature | [11-modules.md](11-modules.md#mod-01-install-a-module-when-i-open-its-feature) |
| MOD-02 | Keep working while a module installs | [11-modules.md](11-modules.md#mod-02-keep-working-while-a-module-installs) |
| MOD-03 | Manage and remove modules | [11-modules.md](11-modules.md#mod-03-manage-and-remove-modules) |
| MOD-04 | Import a module from a USB key | [11-modules.md](11-modules.md#mod-04-import-a-module-from-a-usb-key) |
| MOD-05 | Load only verified modules | [11-modules.md](11-modules.md#mod-05-load-only-verified-modules) |

## 0.6 — Reach

| ID | Story | File |
| --- | --- | --- |
| START-08 | Use the app in my language (18 languages) | [01-get-started.md](01-get-started.md#start-08-use-the-app-in-my-language-18-languages) |
| START-09 | Use the app in a right-to-left language | [01-get-started.md](01-get-started.md#start-09-use-the-app-in-a-right-to-left-language) |
| DIST-04 | Install with winget, Homebrew or Flathub | [13-distribution.md](13-distribution.md#dist-04-install-with-winget-homebrew-or-flathub) |
| DIST-05 | Download through a mirror or a torrent | [13-distribution.md](13-distribution.md#dist-05-download-through-a-mirror-or-a-torrent) |
| DIST-06 | Use the portable version from a USB key | [13-distribution.md](13-distribution.md#dist-06-use-the-portable-version-from-a-usb-key) |
| FEED-01 | Share anonymous usage statistics if I want | [14-help-improve.md](14-help-improve.md#feed-01-share-anonymous-usage-statistics-if-i-want) |
| FEED-02 | Suggest a feature | [14-help-improve.md](14-help-improve.md#feed-02-suggest-a-feature) |
| FEED-03 | Translate Socle Tools on Weblate | [14-help-improve.md](14-help-improve.md#feed-03-translate-socle-tools-on-weblate) |

## Potential improvements

Not planned in any release (`Release: later`). Kept for when the maintainer brings them back; nothing here is built until then. The prototype and the `mcp` crate stay as they are.

| ID | Story | File |
| --- | --- | --- |
| MCP-01 | Turn on AI assistants | [10-ai-assistants.md](10-ai-assistants.md#mcp-01-turn-on-ai-assistants) |
| MCP-02 | Connect an AI assistant in one click | [10-ai-assistants.md](10-ai-assistants.md#mcp-02-connect-an-ai-assistant-in-one-click) |
| MCP-03 | Choose the folders an assistant can use | [10-ai-assistants.md](10-ai-assistants.md#mcp-03-choose-the-folders-an-assistant-can-use) |
| MCP-04 | Let an assistant process my files | [10-ai-assistants.md](10-ai-assistants.md#mcp-04-let-an-assistant-process-my-files) |
| MCP-05 | Start the app for an assistant when it is closed | [10-ai-assistants.md](10-ai-assistants.md#mcp-05-start-the-app-for-an-assistant-when-it-is-closed) |
| MCP-06 | Confirm a download asked by an assistant | [10-ai-assistants.md](10-ai-assistants.md#mcp-06-confirm-a-download-asked-by-an-assistant) |
| MCP-07 | See what assistants did | [10-ai-assistants.md](10-ai-assistants.md#mcp-07-see-what-assistants-did) |
| MCP-08 | Connect an assistant over local HTTP | [10-ai-assistants.md](10-ai-assistants.md#mcp-08-connect-an-assistant-over-local-http) |
| MCP-09 | Choose what each assistant may do without asking | [10-ai-assistants.md](10-ai-assistants.md#mcp-09-choose-what-each-assistant-may-do-without-asking) |
| UPD-02 | Update the app without downloading the tools again | [12-stay-up-to-date.md](12-stay-up-to-date.md#upd-02-update-the-app-without-downloading-the-tools-again) |
| UPD-03 | Update tools and components separately | [12-stay-up-to-date.md](12-stay-up-to-date.md#upd-03-update-tools-and-components-separately) |

## 1.0.0-rc and 1.0

No new stories: feature freeze, bug fixes, accessibility and performance pass, complete documentation, then the stable release. Their checklists are written in `releases/1.0.md` when 0.6 is done.
