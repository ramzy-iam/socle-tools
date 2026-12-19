<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="app/ui/src/assets/brand/socle-tools-reversed.svg">
    <img src="app/ui/src/assets/brand/socle-tools-colour.svg" alt="Socle Tools" width="280">
  </picture>
</p>

A free desktop app for everyday file tasks. It works offline and never touches your originals.

![The Socle Tools home screen: a drop zone, a search box and four shortcuts](docs/assets/screenshot-home.png)

## What it does

- **PDF**: merge, split, compress, pages to images, images to PDF.
- **Images**: convert (iPhone photos included), compress, resize.
- **Video and audio**: convert, compress for WhatsApp, Discord or email, extract the sound.
- **Download** a video or its audio from a link, in the quality you choose.

Every tool accepts several files at once. Windows, macOS and Linux. English and French first.

## Your files stay yours

Everything runs on your computer: no account, no upload, no ads, no tracking. Every tool writes a new file; your originals are never changed or deleted. The internet is used only to download a video from a link and to get updates or the extra parts the app asks you about.

## Download

The first version, 0.1, is about to be released. Take the file for your computer from the [latest release](https://github.com/socle-hq/socle-tools/releases/latest):

| Your computer | File to take | |
| --- | --- | --- |
| Windows 10 or 11 | `Socle-Tools_<version>_x64-setup.exe` | [Download](https://github.com/socle-hq/socle-tools/releases/latest) |
| Mac with Apple Silicon (M1 and later) | `Socle-Tools_<version>_aarch64.dmg` | [Download](https://github.com/socle-hq/socle-tools/releases/latest) |
| Mac with Intel | `Socle-Tools_<version>_x64.dmg` | [Download](https://github.com/socle-hq/socle-tools/releases/latest) |
| Linux | `Socle-Tools_<version>_amd64.AppImage` (or the `.deb` for Ubuntu and Debian) | [Download](https://github.com/socle-hq/socle-tools/releases/latest) |

**Which Mac do I have?** Open the Apple menu, then **About This Mac**. If the line **Chip** says Apple M1, M2, M3 or later, take the Apple Silicon file. If the line **Processor** says Intel, take the Intel file.

**First launch.** Version 0.1 is not signed yet, so Windows and macOS ask for confirmation the first time you open it. [Open Socle Tools the first time](docs/INSTALL.md) explains what to do on each system.

## Run from source

For developers who want to run the app from the code:

1. Set up your computer once. The steps for Windows, macOS and Linux are in [DEVELOPMENT.md §2](docs/dev/DEVELOPMENT.md#2-setting-up-a-computer).
   - **Rust**: install [rustup](https://rustup.rs); it picks the version the project needs from `rust-toolchain.toml` by itself.
   - **Node.js 24** or later.
   - **pnpm**: `npm install -g pnpm`; it then switches to the version written in `package.json` by itself.
   - **libheif**, for iPhone photos: built once with vcpkg, as DEVELOPMENT.md explains.
2. Then:

   ```
   git clone https://github.com/socle-hq/socle-tools.git
   cd socle-tools
   pnpm install
   pnpm fetch-deps
   pnpm tauri dev
   ```

`pnpm fetch-deps` downloads the PDF library and the video and PDF tools the app uses, and checks each file. The first `pnpm tauri dev` compiles everything and takes several minutes; later runs start in seconds.

## Project

| Document | What it says |
| --- | --- |
| [docs/dev/PLAN.md](docs/dev/PLAN.md) | What the app does and why |
| [docs/dev/ARCHITECTURE.md](docs/dev/ARCHITECTURE.md) | How it is built |
| [docs/dev/DEVELOPMENT.md](docs/dev/DEVELOPMENT.md) | How to set up and work on the code |
| [docs/dev/backlog/](docs/dev/backlog/) | What is built next |

Built with Rust, Tauri and React.

## Contributing

Bug reports and ideas are welcome; pull requests are not open yet. Without a GitHub account, write to socle@heyramzy.com. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## Licence

The code is under the [GNU General Public License v3.0 only](LICENSE). The names Socle and Socle Tools and their logos are trademarks, not covered by this licence: see [TRADEMARKS.md](TRADEMARKS.md).
