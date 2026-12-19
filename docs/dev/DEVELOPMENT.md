# Socle Tools — Development

How to set up a computer, run the app, and the concrete conventions and workflow. The principles for writing code and pull requests are in `AGENTS.md`; what to build is in `docs/dev/backlog/`; how it is built is in `docs/dev/ARCHITECTURE.md`.

---

## 1. Toolchain

| Tool | Version | Pinned in |
| --- | --- | --- |
| Rust | Exact stable version, edition 2024; rustup installs it on its own | `rust-toolchain.toml` (with `rustfmt` and `clippy` components) |
| Node.js | LTS major (24 today) | `.nvmrc` and `engines` in `package.json` |
| pnpm | Exact version; any installed pnpm switches to it by itself | `packageManager` in `package.json` |
| Tauri | 2.x | `Cargo.toml` (`tauri`) and `package.json` (`@tauri-apps/cli`, `@tauri-apps/api`) |
| Sidecars and PDFium | Exact versions with SHA-256 | `deps/` (fetched by `scripts/fetch-deps`) |
| cargo-deny, cargo-about | Exact versions | `scripts/licenses.js` (`pnpm check-licenses` names the install command when one is missing or at another version) |

- Versions are fixed when FND-01 creates the workspace, to the latest stable releases at that date. They change only through a pull request (Dependabot opens them), never as a side effect of another change.
- The Tauri CLI is a project dependency: run it with `pnpm tauri …`, never from a global install.
- No Docker for local work: the app needs the system's own webview and window. Containers are used only in CI, for example to build FFmpeg for Linux.

## 2. Setting up a computer

### Windows 10 or 11 (PowerShell)

```
winget install --id Git.Git -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --id Rustlang.Rustup -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id pnpm.pnpm -e
winget install --id Mozilla.sccache -e
git config --global core.longpaths true
```

- WebView2 is already present on Windows 11 and up-to-date Windows 10; otherwise `winget install --id Microsoft.EdgeWebView2Runtime -e`.
- Close and reopen PowerShell, then check that `rustup default` shows a `-pc-windows-msvc` toolchain.
- On Windows 11, a Dev Drive (Settings → System → Storage → Disks & volumes) makes Rust builds and `pnpm install` noticeably faster.
- sccache shares one Rust build cache across every worktree: set the user environment variable `RUSTC_WRAPPER` to `sccache` (`[Environment]::SetEnvironmentVariable('RUSTC_WRAPPER', 'sccache', 'User')`), then close and reopen PowerShell.

The engine reads HEIC and AVIF through libheif, a C library linked into the app (ARCHITECTURE §5.4). On every system it comes from vcpkg at the commit `VCPKG_COMMIT` in `deps/sources.sh`, the one CI builds from, built statically with the libde265 (HEIC) and dav1d (AVIF) decoders. On Windows, building it needs CMake and NASM:

```
winget install --id Kitware.CMake -e
winget install --id NASM.NASM -e
git clone https://github.com/microsoft/vcpkg C:\vcpkg
git -C C:\vcpkg checkout <VCPKG_COMMIT from deps/sources.sh>
C:\vcpkg\bootstrap-vcpkg.bat -disableMetrics
[Environment]::SetEnvironmentVariable('VCPKG_ROOT', 'C:\vcpkg', 'User')
```

- NASM installs to `%LOCALAPPDATA%\bin\NASM` without adding itself to `PATH`: add that folder to the user `PATH`, then close and reopen PowerShell.
- Then build libheif once (several minutes): `C:\vcpkg\vcpkg install "libheif[core,libde265,dav1d]:x64-windows-static-md"`. List the features as shown: the default `hevc` feature adds the x265 encoder, which the app does not use (HEIC is read only).
- `libheif-sys` finds the libraries through `VCPKG_ROOT` and remembers what it found: after changing the installed features, run `cargo clean -p libheif-sys`.
- When `VCPKG_COMMIT` changes: check out the new commit, run `bootstrap-vcpkg` again, then `vcpkg upgrade --no-dry-run` and `cargo clean -p libheif-sys`.
- People who use the app need none of this: libheif is inside the app.

### macOS

```
xcode-select --install
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
brew install node pnpm pkgconf
```

libheif, from vcpkg as on Windows (Apple Silicon: `arm64-osx`; an Intel Mac uses `x64-osx` and also needs `brew install nasm`):

```
git clone https://github.com/microsoft/vcpkg ~/vcpkg
git -C ~/vcpkg checkout <VCPKG_COMMIT from deps/sources.sh>
~/vcpkg/bootstrap-vcpkg.sh -disableMetrics
~/vcpkg/vcpkg install "libheif[core,libde265,dav1d]:arm64-osx"
```

Then add `export PKG_CONFIG_PATH="$HOME/vcpkg/installed/arm64-osx/lib/pkgconfig"` and `export SYSTEM_DEPS_LIBHEIF_LINK=static` to `~/.zprofile` and open a new terminal. `libheif-sys` finds libheif through pkg-config; vcpkg builds only static libraries here, and the second variable links them that way.

### Linux (Debian, Ubuntu)

```
sudo apt install build-essential curl wget file libwebkit2gtk-4.1-dev libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
sudo apt install git zip unzip tar pkg-config nasm
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Then Node.js LTS (from nodejs.org or a version manager) and pnpm. Other distributions: see the Tauri prerequisites page.

libheif, from vcpkg as on Windows:

```
git clone https://github.com/microsoft/vcpkg ~/vcpkg
git -C ~/vcpkg checkout <VCPKG_COMMIT from deps/sources.sh>
~/vcpkg/bootstrap-vcpkg.sh -disableMetrics
~/vcpkg/vcpkg install "libheif[core,libde265,dav1d]:x64-linux"
```

Then add `export PKG_CONFIG_PATH="$HOME/vcpkg/installed/x64-linux/lib/pkgconfig"` and `export SYSTEM_DEPS_LIBHEIF_LINK=static` to `~/.profile` and log in again, as on macOS.

### Licence tools (every system)

`pnpm check` and installer builds use two Cargo tools, installed once per computer at the versions `scripts/licenses.js` pins:

```
cargo install --locked cargo-deny@0.22.2
cargo install --locked --features cli cargo-about@0.9.3
```

### Windows Subsystem for Linux

On Windows 11, WSL2 with WSLg opens Linux apps in their own window: use it to try the Linux build (an AppImage from CI) without a second computer.

## 3. Everyday commands

| Task | Command |
| --- | --- |
| First setup after cloning | `pnpm install`, then `pnpm fetch-deps` (PDFium and the sidecars for this computer, see below) |
| PDFium | `pnpm fetch-deps` first downloads the PDFium archive that `deps/libraries.json` pins for this computer, checks its SHA-256, and places the library alone (`pdfium.dll`, `libpdfium.so`, `libpdfium.dylib`) in `app/src-tauri/libraries/`. The engine's PDF → images tests and `pnpm tauri dev` read it there, so run it once before `pnpm check`; the tests fail with a message naming the command when it is missing. Installer builds (`pnpm build`) bundle it |
| Sidecars | `pnpm fetch-deps` then downloads the FFmpeg and qpdf builds that `deps/sidecars.json` pins for this computer into `app/src-tauri/binaries/`, and keeps a file only if its SHA-256 matches; `--target <triple>` fetches another target's. It fails with a clear message while no `deps-<date>` release is pinned (the `deps.yml` workflow publishes one). The engine's PDF compression tests and `pnpm tauri dev` run the qpdf placed there, and fail with a message naming the command when it is missing; the runner's own tests use a stand-in program |
| Run the app with live reload | `pnpm tauri dev` |
| Rust tests | `cargo test --workspace` |
| Interface tests | `pnpm test` |
| Everything CI checks, locally | `pnpm check` (rust and scripts in parallel, then ui: `cargo fmt --check`, clippy with warnings as errors, cargo test, Prettier, type check, lint, interface tests, the tests of the scripts, locale check, licence check); `pnpm check --changed` runs only the groups the branch touched compared with `origin/dev` |
| Locale check alone | `pnpm check-locales` |
| Licence check alone | `pnpm check-licenses`: `cargo-deny` (licences, advisories, sources; duplicate crates only warn) and every npm package, against the one allow list in `deny.toml`. Needs the network for the advisory database |
| Third-party notices | `pnpm third-party-licenses` writes `target/notices/THIRD_PARTY_LICENSES.txt` (Rust crates through `cargo-about`, npm production packages, fonts, sidecars from `deps/sidecars.json`) |
| Format | `cargo fmt` and `pnpm format` |
| Regenerate the TypeScript bindings | Automatic in `pnpm tauri dev`; `pnpm bindings` otherwise. `cargo test` fails when the committed file is out of date |
| Make the key that signs the component manifest | Maintainer only, once: `cargo run -p socle-net --features keygen --bin manifest-key -- <file outside the repository>` writes the public key to `deps/manifest.pub` (compiled into the app) and the secret key to that file, which becomes the `MANIFEST_SIGNING_KEY` repository secret of `yt-dlp-watch.yml`; every step in `docs/dev/MANIFEST-KEY.md` |
| Build an installer for this computer | `pnpm fetch-deps`, then `pnpm build`: `tauri build` with `app/src-tauri/tauri.build.conf.json`, which generates the third-party notices first and bundles them with PDFium and the sidecars (`externalBin`). A plain `pnpm tauri build` has no notices, and About cannot open them |

FND-01 creates these scripts, except `fetch-deps` (FND-05), `bindings` (FND-06), `check-licenses`, `third-party-licenses` and `build` (FND-09), and `check` (a later build chore); this table is their contract. A change to a command updates this table in the same pull request.

### Checks

Run the smallest check for what you changed while working: `cargo test -p <crate> --test <file>` for a Rust test, `pnpm --filter socle-tools-ui exec vitest run <path>` for an interface test. Before committing, run `pnpm check --changed`, which runs only the groups (rust, ui, scripts) the branch touched compared with `origin/dev`. Both stream every step's output live, each line prefixed with its group (`[rust]`, `[ui]`, `[scripts]`), and repeat a failed step's full output at the end; `node scripts/check.js` without `--verbose` prints only the start and result of each step. Run the full `pnpm check` once, before the pull request. Never run two full checks at the same time on one machine: the parallel load makes Vitest workers time out.

The repository root is a pnpm workspace (`pnpm-workspace.yaml`) whose only package is `app/ui`; run every command from the root. Prettier leaves the brand assets, Markdown and generated bindings untouched (`.prettierignore`). Every text file uses LF line endings, whatever the local Git settings (`.gitattributes`).

The repository starts with the resources the app needs already at their final paths: app icons in `app/src-tauri/icons/`, brand SVGs and fonts in `app/ui/src/assets/`, tokens in `app/ui/src/styles/`. FND-01 creates the Tauri and Vite project around them without overwriting them (Tauri's templates bring their own icons). The main stylesheet imports `tailwindcss`, then `styles/socle.tailwind.css` and `assets/fonts/fonts.css`.

## 4. Code conventions

The principles are in `AGENTS.md` (Writing code); this section holds the concrete rules.

### Rust

- `rustfmt` with default settings; `clippy` with warnings as errors, plus `unwrap_used` and `expect_used` denied outside tests.
- Errors: `thiserror` in the crates (`engine`, `sidecar`, `mcp`, `net`, `store`); `anyhow` only in `app/src-tauri` and scripts. Engine errors are codes with arguments (`docs/dev/ARCHITECTURE.md` §5.1), never sentences.
- Logs with `tracing`; paths only at debug level (`docs/dev/ARCHITECTURE.md` §11).
- Paths with `std::path::Path` and the Tauri path API only; never a path built from strings or hard-coded separators.
- Operation ids are `family_action` in snake case (`pdf_compress`, `image_convert`) and never change once released (they would also be the MCP tool names if assistants return, `docs/dev/PLAN.md` §6).
- Unit tests next to the code (`#[cfg(test)]`); tests that use files live in `tests/` and use `fixtures/`.

### Interface (TypeScript and React)

- TypeScript strict; no `any` without a comment saying why.
- ESLint (`typescript-eslint`, `react-hooks`, `jsx-a11y`) and Prettier, both run in CI.
- File names in kebab case (`queue-item.tsx`), components in PascalCase (`QueueItem`).
- A tool screen lives in `app/ui/src/tools/<operation-id>/`: the screen, its options form and its tests.
- Rust is called only through the generated bindings, never by command name.
- Texts: every visible string is a Fluent key in `locales/en/main.ftl` and `locales/fr/main.ftl`. Keys are kebab case, prefixed by area: `home-title`, `tool-pdf-compress-title`, `error-pdf-encrypted`.
- Colours, sizes and radii come from the tokens in `app/ui/src/styles/`, through Tailwind classes or CSS variables.
- Logical CSS properties (`ms-2`, `margin-inline-start`), never left or right, so right-to-left languages work.
- No fixed width on anything that holds text: columns and buttons take the width of their content, so longer languages (French, German) never overlap.
- Long text: a file or video name is cut in the middle with its extension kept, and shows in full on hover; a button or state label is never cut (when space runs out, the button becomes an icon with a tooltip and an accessible name); a message wraps.
- Icons from Lucide, imported one by one.
- The interface starts from `docs/dev/prototype.html`; when a screen may differ from it is set in `AGENTS.md` (Keeping things aligned).

## 5. Workflow

### Branches and commits

- Two long-lived branches, both protected; nobody pushes to them directly:
  - `dev`: where finished work comes together. Every story branch starts from `dev` and its pull request targets `dev`.
  - `main`: released versions only. It changes only when a version is released, and every release tag (`v0.1.0`) is on `main`.
- Branch names use the Conventional Commits types, then the story id when there is one: `<type>/<story-id>-<short-name>`.

  | Type | For | Example |
  | --- | --- | --- |
  | `feat/` | A story that adds a feature | `feat/pdf-03-compress` |
  | `fix/` | A bug fix | `fix/job-05-error-message`, `fix/queue-cancel-crash` |
  | `docs/` | Documentation only | `docs/arch-sidecar-guard` |
  | `chore/` | Tooling, CI, dependencies | `chore/fnd-01-ci-cache` |
  | `refactor/` | Code reorganised with no visible change | `refactor/engine-output-rules` |

- Lower case, words separated by hyphens, no accents or spaces, two to four words after the id. Branches are deleted after merge (automatic on GitHub).
- Commit messages follow Conventional Commits, with the area as scope: `feat(engine): add pdf_compress operation`, `fix(ui): keep queue open on navigation`, `docs(backlog): detail DL-05`.
- Pull requests into `dev` are squash-merged; the squash title is the pull request title.
- A release is a pull request from `dev` to `main`, titled `release: v0.1.0`, merged with a merge commit (not squashed, so that `dev` and `main` keep the same history). The maintainer then tags `main` and the release pipeline builds from that tag.
- After a merge into `dev`, the next story starts from the updated `dev` (`git switch dev`, `git pull`). With two leads at once, the second branch is rebased on `dev` after the first is merged.
- GitHub settings: `main` is the default branch, the one visitors see; pull requests still target `dev`, so they name it (`gh pr create --base dev`). Squash merging and merge commits allowed, rebase merging off; branches deleted after merge. A ruleset on `dev` and `main` requires a pull request and the `ci` check of `ci.yml` to pass, and forbids force pushes and deletion (FND-11).

### Pull requests

- **Open it as a draft** (`gh pr create --draft`): while it is a draft, each push runs only the quick checks. Mark it ready for review when the work is finished; that runs `pnpm check` on Windows, macOS and Linux, and GitHub does not merge a draft. Pull requests carry no installers; to try a branch by hand, run `ci` on it from the Actions tab (Run workflow).
- **One story = one pull request** (backlog rule). Title in Conventional Commits form with the story id, since it becomes the squash commit: `<type>(<area>): <ID> <story title>`, for example `feat(pdf): PDF-03 Compress a PDF`.
- The description is written as `AGENTS.md` asks (Pull requests). It also links the story, says how each acceptance criterion is checked (test name or manual step), shows light and dark screenshots for interface changes, and names the documents updated.
- When work starts, the story's `Status:` line changes to `in progress` in the same branch; the pull request sets it to `done`.

### Definition of done

A story is done when all of these are true:

1. Each acceptance criterion is covered by an automated test, or by a manual check described in the pull request when it cannot be automated.
2. `pnpm check` passes on Windows. Once FND-11 is done, CI is also green on Windows, macOS and Linux.
3. Its texts exist in English and French; its errors have plain messages.
4. The documents are aligned, as `AGENTS.md` (Keeping things aligned) says.
5. No new licence or advisory warning from `cargo-deny` or the npm checks.
6. The maintainer has reviewed and merged it.

### Who decides

- Agents propose and implement; the maintainer reviews and merges every pull request.
- A story that reveals a gap in the plan or the architecture stops until the gap is fixed there (backlog rule). The agent proposes the fix; the maintainer accepts it.
- Brand and design: `AGENTS.md` (How to work with the maintainer, Brand decisions).

## 6. Working with agents

Development is done by AI agents, run from T3 Code: Claude Code (on the maintainer's Claude subscription) and OpenCode (on DeepSeek). Every agent reads `AGENTS.md`.

### Roles

| Role | Does | Model | File |
| --- | --- | --- | --- |
| **Maintainer** (a person) | Picks the next story, approves the plan, tries the result on Windows, reviews and merges | — | — |
| **Lead** | One story end to end: plan, Rust, Tauri command, interface wiring (mock replaced for that feature), tests, pull request. Hands mechanical tasks to the helper | Claude Opus | `.claude/agents/lead.md` |
| **Helper** | Mechanical tasks from the lead: French translations, test fixtures, story statuses, alignment checks. Never code logic | Claude Sonnet | `.claude/agents/helper.md` |
| **Reviewer** | Reads every pull request against its story, `AGENTS.md` and the architecture; reports problems, never edits | DeepSeek V4 Pro | `.opencode/agents/reviewer.md` |

The lead runs as the main Claude Code session, so that it can wait for the maintainer's approval and call the helper. Whoever writes the code writes its tests. The reviewer uses a different model from the lead.

Skills live in `.agents/skills/`: `rust-skills` and `vercel-react-best-practices` for the lead; `code-review`, `rust-skills` and `vercel-react-best-practices` for the reviewer; none for the helper. graphify is not a skill of the project: it is optional on the maintainer's machine (`graphify update .` builds `graphify-out/`; `.graphifyignore` sets what it leaves out). `find-skills` is for the maintainer only: agents never install skills. Claude Code reads project skills from `.claude/skills/`, where each entry is a relative symlink to `.agents/skills/`. On Windows, turn on Developer Mode and run `git config --global core.symlinks true` before cloning, or the links arrive as plain text files.

### How many at once

- One lead at a time during the skeleton (backlog step 1), since each story depends on the previous one.
- From step 2, at most two leads, each on its own story and its own Git worktree, typically while the maintainer reviews the other one.
- One reviewer only. The reviewer and the helper run when needed, not continuously.

### A story, step by step

1. The maintainer picks the next `todo` story whose dependencies are `done`, and starts the lead on it.
2. The lead proposes a plan; the maintainer approves or corrects it.
3. The lead implements and tests, hands mechanical tasks to the helper, runs `pnpm check`, and opens the pull request.
4. The reviewer reads the pull request; the lead fixes what is justified.
5. `pnpm check` passes (and CI on the three systems once FND-11 is done); the maintainer tries it on Windows, reviews and merges.

### Cost

- Claude: the subscription covers the lead and the helper. One story per session; start a new session for the next story.
- DeepSeek: paid per use from a prepaid balance. Long reviews run off-peak, when the price is lower.
- No secret (signing keys, tokens) is ever given to an agent.
