# Socle Tools — instructions for agents

Read this before any work on Socle Tools: code, interface, documentation or design. Every agent working in this repository follows it.

## The vision (always check suggestions against it)

- **Socle is an umbrella brand, not a tool.** It creates useful things that support people, and will launch several other projects, each answering a real problem.
- **For everyone**: general public and developers, in many languages. Not centred on one country or one audience.
- **Open source and free by default.** A paid service, if any, is an option on top, never a lock on the base.
- **Sober, modern, human.** Calm and trustworthy, with a touch of warmth; it should also feel innovative and catch the eye.
- **Socle Tools** (the offline desktop app for files, this repository) is the **first** Socle project, not the definition of the brand.

## How to work with the maintainer

- All documentation, code and comments are written in English.
- Propose before modifying anything in the brand (logo, colours, voice); change only after an explicit go-ahead.
- When asked for an exploration, present it neutrally; give an opinion when asked, honest and argued, never just to please.
- Keep only the files that are needed; no decorative emojis.

## Where things are

| Path | What it is |
| --- | --- |
| `docs/dev/PLAN.md` | Product plan: why, principles, users, features, app shell, AI assistants, languages, roadmap, decisions |
| `docs/dev/ARCHITECTURE.md` | How it is built: crates, processes, engine, sidecars, interface, MCP, downloads, data, security, build, tests |
| `docs/dev/DEVELOPMENT.md` | Toolchain, setup on Windows, macOS and Linux, commands, code conventions, branches, pull requests, definition of done |
| `docs/dev/MANIFEST-KEY.md` | How the maintainer makes, stores and replaces the key that signs component updates |
| `docs/dev/backlog/` | User stories by area with acceptance criteria and dependencies; `docs/dev/backlog/releases/0.1.md` is the ordered list for the first version |
| `docs/dev/prototype.html` | Clickable prototype of the screens; open it in a browser. The starting point for the interface, not shipped; screens may improve on it and the app is the reference where they differ |
| `TRADEMARKS.md` | The names and logos are trademarks, outside the GPL-3.0; what others may and may not do with them |
| `app/src-tauri/icons/` | App icons for Tauri (macOS `.icns`, Windows `.ico`, PNG sizes) |
| `app/ui/src/assets/brand/` | Socle Tools lockups (colour, reversed), the Socle symbol and the welcome animation (light, dark), all SVG |
| `app/ui/src/assets/fonts/` | Hanken Grotesk and JetBrains Mono (WOFF2), `fonts.css` and their SIL OFL licences |
| `app/ui/src/styles/` | Design tokens: `socle.css` (CSS variables, light and dark) and `socle.tailwind.css` (Tailwind v4 and shadcn/ui mapping) |

## Brand decisions

- Colours: **Pine #0B4F4A + Pink #FF7AA2**, kept after exploring other accents. Do not reopen unless the maintainer asks.
- One logo for the whole brand. A product is named "Socle" + a plain word ("Socle Tools") and uses the Socle Tools lockup in `app/ui/src/assets/brand/`. App icons carry no text. Brand files are never redrawn or recoloured in code.
- The code is GPL-3.0-only; the names, logos and icons are not (`TRADEMARKS.md`). No logo of another brand is added to the repository.

## Design decisions

- The brand gradient is for the welcome screen and marketing only, never as a background inside the app.
- Pink appears once per screen at most (the current page, files arriving, the active palette item).
- Dark mode primary button: Pine 500 with white text, like light mode.
- Plain words in the interface: no internal tool names (FFmpeg, yt-dlp, qpdf); those belong in licences and logs.
- Home is one place to start (drop zone + "What do you want to do?" + four shortcuts); every tool is in the sidebar by category. Tool screens have a Back button that names where it returns.
- Page descriptions sit under the title. Languages are listed by their own name, without codes. Theme choice shows an icon and a label.
- Keyboard hints: one key per box, same size everywhere.
- Sidebar toggle: a directional icon (panel close when open, panel open when collapsed), smaller and quieter than the navigation items, with a line between it and the pages when collapsed.
- AI assistants (potential improvement, not built; do not build it): one list; each connected assistant has a ⋯ menu (Permissions…, Disconnect); permissions open in a dialog (Ask first / Full access, a switch per kind of action). Allowed folders and Activity always apply; Activity stays on the computer, 30 days, clearable.
- shadcn/ui components are restyled with the tokens in `app/ui/src/styles/`; the default shadcn look is never shipped.

## Writing code

### Principles

- **Keep it simple.** Early returns instead of nested `if`/`else`, no nested ternaries, flat control flow. A function does one step; split it when it does several.
- **Do not over-engineer.** Build what the story needs, nothing for an imagined future: no abstraction, option, trait or setting with a single use.
- **DRY when it is real.** Extract shared logic on its third appearance, or when two copies must always change together. Two similar cases may stay duplicated if a shared helper would need flags or couple unrelated code.
- **One source of truth.** Constants, ids, types and settings keys are defined once and imported: the operation registry, the generated bindings, the design tokens, the Fluent keys.
- **Clear names.** Domain words from the glossary below, never `data`, `temp`, `res`, `handle`. One word per concept, everywhere.
- **Keep layers apart.** The engine knows nothing of Tauri or the interface. Components display, stores hold state, the engine decides. Pass functions and components only what they use, not whole objects.
- **Fail loudly.** Never swallow an error (`catch {}`, `let _ =`, `.ok()` without a reason). Errors carry context. Validate at the boundaries (Tauri commands, MCP tools, files read from disk, network) and trust the data inside.
- **No dead code.** Remove unused imports, branches, variables and commented-out code.
- **Idiomatic and consistent.** Follow the language, the libraries' own patterns and `docs/dev/DEVELOPMENT.md`. When the codebase already does something one way, do it the same way.

### Rules that are never broken

- An original file is never opened for writing; every output goes through the output rules (`docs/dev/ARCHITECTURE.md` §5.2).
- Sidecars are started only through the runner and its guard (`docs/dev/ARCHITECTURE.md` §6.1).
- CPU-heavy work never runs on the async runtime: use `rayon` or `spawn_blocking`. Long loops check cancellation.
- No visible text and no colour in code: Fluent keys and design tokens only (`docs/dev/DEVELOPMENT.md` §4).
- Logs never contain file contents; secrets are never committed.
- `.env` files are never opened, read, searched, copied or printed, by any tool or command; `.claude/settings.json` and `opencode.json` deny it.
- No `unsafe` without a comment explaining why.
- A new dependency is explained in the pull request: what it does, its size, its licence.

### Comments

Only where they matter: why a choice was made, a constraint that is not obvious, a workaround with its link. No comment that repeats the code, no TODO without a story id. No emojis anywhere: code, comments, commits, pull requests, documentation, logs.

### Scope and honesty

- Change only what the story asks. A problem found elsewhere is noted in the pull request, not fixed in passing.
- If a story is unclear or contradicts the plan or the architecture, stop and ask.
- Report what was not done, not tested or failed. Claim only what was checked.

### Before opening a pull request

Run `pnpm check`, then read the whole diff once against the principles above: repeated logic, deep nesting, vague names, swallowed errors, dead code, debug output, unnecessary comments.

### Finding code with graphify

- Look up code in the graph before any search or file read: `graphify def NAME`, `graphify callers NAME`, `graphify callees NAME`, `graphify importers FILE`, `graphify tests NAME`, `graphify outline FILE`; `graphify query "<question>"` for a feature that spans files; `graphify section "<heading>"` for a Markdown section. Then read only the lines they point to.
- `graphify-out/` is not committed. When it is missing, run `graphify update .` first: it builds the code graph with no LLM and no token cost.
- After changing code, run `graphify update .`.
- Put these rules in every subagent prompt that explores code.

## Pull requests

Short and written for a person: what changed and why, how it was checked, screenshots for interface changes. Plain words, no marketing tone, no headings for three lines, no empty checklists. Title, branch and the rest of the workflow: `docs/dev/DEVELOPMENT.md` §5.

```
feat(pdf): PDF-03 Compress a PDF

Adds the pdf_compress operation and its screen. Images inside the PDF are
re-encoded first, then qpdf rewrites the file.

Checked: tests for the three presets and for a protected PDF (refused with a
clear message). Tried on Windows with a 120-page scan: 48 MB to 9 MB.
```

## Glossary

| Word | Meaning |
| --- | --- |
| Operation | One feature of the engine, registered once (`pdf_compress`); also an MCP tool if assistants return (potential improvement) |
| Job | One run of an operation on one or more files, in the queue |
| Item | One file inside a job; has its own state |
| Output | A file produced by an item, written through the output rules |
| Preset | A named set of options (WhatsApp, Email) |
| Sidecar | An external program shipped with the app: FFmpeg, qpdf, yt-dlp |
| Component | A sidecar or runtime updated on its own (yt-dlp, Deno) |
| Module | An optional download that adds features (Transcription, OCR) |
| Allowed folder | A folder an AI assistant may read and write in (potential improvement, not built) |

## Keeping things aligned

- The maintainer refines screens in the prototype (`docs/dev/prototype.html`); each refinement becomes stories in `docs/dev/backlog/`, and for those stories the prototype is the reference. Elsewhere screens may improve on it: say so in the pull request.
- A story's `Status:` line is the source of truth for its progress; update it in the story file, not in the release list.
- A change to how something is built updates `docs/dev/ARCHITECTURE.md`; a change to what the product does updates `docs/dev/PLAN.md`.
