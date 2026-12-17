# Get Socle Tools

Personas: visitor, maintainer  
Goal: anyone finds, trusts and downloads the right version, through the channel that suits them.

| ID | Story | Release |
| --- | --- | --- |
| DIST-01 | Release pipeline for three systems | 0.1 |
| DIST-02 | Understand Socle Tools from the README and download page | 0.1 |
| DIST-03 | Signed installers on Windows and macOS | 0.2 |
| DIST-04 | Install with winget, Homebrew or Flathub | 0.6 |
| DIST-05 | Download through a mirror or a torrent | 0.6 |
| DIST-06 | Use the portable version from a USB key | 0.6 |

---

### DIST-01 Release pipeline for three systems
Release: 0.1 · Persona: maintainer · Status: done · Depends on: FND-01, FND-05, FND-09, FND-11, FND-13

As a maintainer, I tag a version and get installers for every system on GitHub Releases, so that releasing is one step.

- Given a tag `v0.1.0`, when `release.yml` runs, then it publishes installers for Windows x64, macOS Apple Silicon and Intel, Linux x64 (AppImage, `.deb`), with `SHA256SUMS` and `THIRD_PARTY_LICENSES`.
- Given an installer, when it is installed, then FFmpeg, qpdf and yt-dlp sit next to the executable as the runner expects (Tauri `externalBin`, ARCHITECTURE §6.2) and PDFium is in the resources; on macOS `libpdfium.dylib` is signed with the app; a PDF compress and a video convert run in the installed app.
- Given a tag, when `release.yml` builds the app, then every installer carries the libheif build of `deps/sources.sh` (moved from FND-13, which comes before `release.yml`) and opens a HEIC and an AVIF fixture.
- Given the installers, when their size is checked, then each stays within the size target of PLAN §9, or the release fails.
- Given an unsigned 0.1 build, when the release notes are read, then they explain how to open it on Windows and macOS.

Refs: PLAN §9 · ARCHITECTURE §10.1, §14

### DIST-02 Understand Socle Tools from the README and download page
Release: 0.1 · Persona: visitor · Status: todo · Depends on: DIST-01

As a visitor, I understand in a few seconds what Socle Tools does and download the right file, so that I try it.

- Given the README, when I read it, then I see the Socle Tools lockup, one sentence, a screenshot, the feature list, the privacy promise and a download link per system.
- Given the download section, when I choose my system, then I know which file to take (Apple Silicon or Intel explained simply).

Refs: PLAN §1 · BRAND §7

### DIST-03 Signed installers on Windows and macOS
Release: 0.2 · Persona: maintainer · Status: todo · Depends on: DIST-01

As a user, I install without security warnings because installers are signed (SignPath, Apple notarisation), so that I trust the app.

_Acceptance criteria are written when this version starts._

Refs: PLAN §11 · ARCHITECTURE §12

### DIST-04 Install with winget, Homebrew or Flathub
Release: 0.6 · Persona: everyone · Status: todo · Depends on: DIST-03

As a user, I install and update Socle Tools with my system's package manager, so that it fits how I already work.

_Acceptance criteria are written when this version starts._

Refs: PLAN §9

### DIST-05 Download through a mirror or a torrent
Release: 0.6 · Persona: everyone · Status: todo · Depends on: DIST-01

As a user with a slow connection, I download from SourceForge mirrors or the official torrent, so that the download finishes.

_Acceptance criteria are written when this version starts._

Refs: PLAN §9 · ARCHITECTURE §10.1

### DIST-06 Use the portable version from a USB key
Release: 0.6 · Persona: everyone · Status: todo · Depends on: DIST-01

As a user, I run Socle Tools from a folder or USB key without installing it, with its data kept next to it, so that I use it on any computer.

_Acceptance criteria are written when this version starts._

Refs: PLAN §9 · ARCHITECTURE §11
