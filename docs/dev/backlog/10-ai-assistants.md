# Work with AI assistants

Personas: assistant user, AI assistant  
Not planned in any release: kept as a potential improvement (decision of 2026-12-09, see `docs/dev/PLAN.md` §6). Nothing here is built until the maintainer brings it back.

Goal: an AI assistant processes the user's files through Socle Tools, only where the user allows, with every action visible.

| ID | Story | Release |
| --- | --- | --- |
| MCP-01 | Turn on AI assistants | later |
| MCP-02 | Connect an AI assistant in one click | later |
| MCP-03 | Choose the folders an assistant can use | later |
| MCP-04 | Let an assistant process my files | later |
| MCP-05 | Start the app for an assistant when it is closed | later |
| MCP-06 | Confirm a download asked by an assistant | later |
| MCP-07 | See what assistants did | later |
| MCP-08 | Connect an assistant over local HTTP | later |
| MCP-09 | Choose what each assistant may do without asking | later |

---

### MCP-01 Turn on AI assistants
Release: later · Persona: assistant user · Status: later · Depends on: FND-02, FND-07

As a user of an AI assistant, I turn on the AI assistants feature in Settings, so that nothing can use the app until I decide.

- Given a new install, when an assistant connects, then it is refused with "Turn on AI assistants in Socle Tools settings".
- Given Settings → AI assistants, when I turn it on, then a screen explains what assistants can do and that online assistants receive the results they ask for.

Refs: PLAN §6 · ARCHITECTURE §9.3

### MCP-02 Connect an AI assistant in one click
Release: later · Persona: assistant user · Status: later · Depends on: MCP-01

As a user, I connect my assistant with one button, so that I do not edit configuration files by hand.

- Given Settings → AI assistants, when it opens, then one list, which folds open or closed like Allowed folders and Activity, shows each supported assistant with its own icon (a neutral app icon when there is none): connected ones with their status and current access, others with a Connect button, and those not installed greyed out with the reason.
- Given a supported assistant (Claude Desktop, Claude Code, Codex, Antigravity, OpenCode, VS Code or Cursor) is installed, when I click Connect, then the app shows the entry it will add, then writes `socle-tools --mcp` to its configuration without touching other entries.
- Given a connected assistant, when I open its ⋯ menu, then it offers "Permissions…" (MCP-09) and "Disconnect".

Refs: PLAN §6 · ARCHITECTURE §9.3

### MCP-03 Choose the folders an assistant can use
Release: later · Persona: assistant user · Status: later · Depends on: MCP-01

As a user, I choose which folders assistants may read and write, so that they cannot reach the rest of my computer.

- Given allowed folders `Documents/Work`, when an assistant asks for `Documents/Private/a.pdf`, then the call is refused.
- Given a symbolic link inside an allowed folder pointing outside, when an assistant uses it, then the call is refused.
- Given no allowed folder, when an assistant calls a tool, then it is told to ask the user to add one.
- Given a path on a network share (`\\server\share\file.pdf`), when an assistant asks to process it, then it is refused with `path-not-local` and no network connection is made.

Refs: PLAN §6 · ARCHITECTURE §9.3

### MCP-04 Let an assistant process my files
Release: later · Persona: assistant user, AI assistant · Status: later · Depends on: MCP-03, JOB-01

As a user, I ask my assistant "compress every PDF in this folder" and it uses Socle Tools, so that repetitive tasks are done for me.

- Given the 0.1 operations, when the assistant lists tools, then it sees `pdf_merge`, `pdf_split`, `pdf_compress`, `pdf_to_images`, `images_to_pdf`, `image_convert`, `image_compress`, `image_resize`, `media_convert`, `video_compress`, `media_extract_audio`, `media_download`, with their input schemas.
- Given a tool call, when the job runs, then it appears in the app queue with the same row as any job (JOB-10) and the Assistant label, and the assistant receives progress, then output paths and sizes.
- Given an operation added in a later version, when it is registered, then its MCP tool exists without extra code.

Refs: PLAN §6 · ARCHITECTURE §9.2

### MCP-05 Start the app for an assistant when it is closed
Release: later · Persona: assistant user · Status: later · Depends on: MCP-04

As a user, my assistant can use Socle Tools even when the window is closed, so that I do not have to open it first.

- Given the app is closed, when the assistant starts `socle-tools --mcp`, then the app starts in the background with a tray icon and the call succeeds.
- Given the app is already open, when the bridge starts, then it connects to it; no second instance starts.

Refs: ARCHITECTURE §4, §9.1

### MCP-06 Confirm a download asked by an assistant
Release: later · Persona: assistant user · Status: later · Depends on: MCP-04, DL-01

As a user, I approve any download an assistant asks for, so that nothing comes from the internet without my agreement.

- Given an assistant calls `media_download` and its downloads are set to "Ask every time" (the default), when the call arrives, then the app shows the link and asks Allow or Not now, and the assistant waits.
- Given I choose Not now or do not answer within 2 minutes, when the call ends, then the assistant is told it was refused.

Refs: PLAN §6 · ARCHITECTURE §9.3

### MCP-07 See what assistants did
Release: later · Persona: assistant user · Status: later · Depends on: MCP-04

As a user, I see every action taken by an assistant, so that I can check what happened to my files.

- Given assistant calls, when I open Settings → AI assistants → Activity, then I see time, assistant, action and result for each, including refusals.
- Given the Activity section, when the page opens, then it is collapsed with a summary ("last 30 days · 3 actions"), and it says the log stays on this computer only.
- Given the activity list, when I click Clear, then the log is emptied; entries older than 30 days are removed automatically.

Refs: PLAN §6 · ARCHITECTURE §9.3

### MCP-08 Connect an assistant over local HTTP
Release: later · Persona: assistant user · Status: later · Depends on: MCP-04

As a user of an assistant that cannot start programs, I enable a local HTTP connection protected by a token, so that it can still use Socle Tools.

_Acceptance criteria are written when this version starts._

Refs: PLAN §6 · ARCHITECTURE §9.3

### MCP-09 Choose what each assistant may do without asking
Release: later · Persona: assistant user · Status: later · Depends on: MCP-06

As a user, I choose per assistant which kinds of actions run without my approval, so that it can finish a task while I am away, and I can take any permission back at any time.

- Given Settings → AI assistants, when I look at a connected assistant, then its row shows its current access ("Asks before downloading", "Full access" or "Custom"), and its ⋯ menu offers "Permissions…" and "Disconnect"; "Permissions…" opens a dialog with two choices, "Ask first" (the default: works on files without asking, asks before downloading) and "Full access" (never asks), and a switch per kind of action: in 0.1, "Work on files in allowed folders" and "Download from the internet".
- Given an action that asks first, when the assistant calls a tool of that kind, then the app shows the request with Allow and Refuse, and a box "Always allow this from <assistant>".
- Given an action that is switched on (no prompt), when the assistant calls it, then it runs without a prompt, still only in allowed folders, appears in the queue and is recorded in Activity.
- Given a permission is per assistant, when another assistant asks, then its own settings apply.
- Given a new kind of action is added later (for example installing a module in 0.5), when it ships, then it appears in the expanded list, asking first by default.

Refs: PLAN §6 · ARCHITECTURE §9.3
