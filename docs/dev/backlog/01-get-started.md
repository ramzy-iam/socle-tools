# Get started

Personas: everyone  
Goal: someone who has never used Socle Tools installs it and finishes a first task in under a minute.

| ID | Story | Release |
| --- | --- | --- |
| START-01 | Install Socle Tools on my computer | 0.1 |
| START-02 | See a welcome screen on first launch | 0.1 |
| START-03 | Find a tool from Home or by typing | 0.1 |
| START-04 | Drop files and get the right tools | 0.1 |
| START-05 | Choose my language and theme | 0.1 |
| START-06 | Use the app with the keyboard and a screen reader | 0.1 |
| START-07 | Open files with Socle Tools from my file manager | 0.2 |
| START-08 | Use the app in my language (18 languages) | 0.6 |
| START-09 | Use the app in a right-to-left language | 0.6 |
| START-10 | Drop a folder and get the files inside | 0.2 |
| START-11 | See a splash screen when the app opens | 0.1 |
| START-12 | Plainer screens, without a template look | 0.1 |
| START-13 | Back goes up one level | 0.1 |
| START-14 | Choose the theme from a menu | 0.1 |
| START-15 | Keyboard and readability fixes from the audit | 0.1 |
| START-16 | Small fixes from the Mac review | 0.1 |

---

### START-01 Install Socle Tools on my computer
Release: 0.1 · Persona: everyone · Status: todo · Depends on: DIST-01

As a user, I download the installer for my system and install Socle Tools in a few clicks, so that I can use it without technical help.

- Given the releases page, when I look for my system, then I find one installer for Windows x64, macOS Apple Silicon, macOS Intel and Linux x64 (AppImage, `.deb`), each with its size.
- Given the installer, when I run it, then Socle Tools installs without extra downloads and opens.
- Given a computer without a graphics card or extra drivers, when I use any 0.1 feature, then it works.

Refs: PLAN §2, §9 · ARCHITECTURE §10.1

### START-02 See a welcome screen on first launch
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-08

As a new user, I see a short welcome on first launch, so that I understand what the app does and that my files stay on my computer.

- Given a first launch, when the splash has played, then the welcome screen plays the Socle animation once on the brand panel (the gradient is used on this screen only), without a Replay button, and shows the Socle Tools lockup, one sentence on what the app does and three promises: files never leave the computer, originals are never changed, works offline with no account.
- Given the welcome screen, when I look for the language, then a language menu sits in its top-right corner, before anything else needs reading.
- Given the welcome screen, when I want a light or dark look, then a light/dark switch next to the language menu changes the theme at once and saves it.
- Given the welcome screen, when I click "Get started" or drop files, then I reach Home (or the tools for those files) and the welcome does not appear again.
- Given dark mode, when the welcome screen shows, then the panel and the animation use their dark versions.

Refs: PLAN §5 · ARCHITECTURE §7.2

### START-03 Find a tool from Home or by typing
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-02

As a user, I start from one place and find a tool by saying what I want to do, so that I get to the right tool quickly without reading a long list.

- Given Home, when it opens, then it shows a greeting, one card with the drop zone and the field "What do you want to do?", four common tasks as shortcuts, and a "Browse all tools" link; the full list of tools is in the sidebar, by category.
- Given I type everyday words such as "smaller", "heic", "iphone" or "whatsapp" in that field, when results appear, then the matching tools are listed by name and description, and arrows and Enter open one.
- Given Ctrl/Cmd+K anywhere, when the command palette opens, then it finds tools and actions (Queue, Settings, Report a problem) the same way.
- Given a tool opened from Home, a category or the palette, when I click Back above its title, then I return where I came from, and the button names that place.
- Given a tool from a later version, when I browse or search, then it is not shown.

Refs: PLAN §5 · ARCHITECTURE §7.1

Changed by START-12 (no greeting on Home) and START-13 (Back only on tool screens).

### START-04 Drop files and get the right tools
Release: 0.1 · Persona: everyone · Status: done · Depends on: START-03

As a user, I drop files anywhere in the window and see the tools that fit them, so that I do not need to know which tool to open.

- Given I drop three PDFs on Home, when they are classified, then PDF tools are suggested and choosing one opens it with the three files.
- Given I drop a mix of images and videos, when they are classified, then tools for each kind are suggested with the number of files concerned.
- Given I drop a file no tool supports, when it is classified, then a message says which kinds of files are supported.
- Given a tool screen is open, when I drop files on it, then compatible files are added and incompatible ones are listed as skipped.

Refs: PLAN §5 · ARCHITECTURE §7.2

### START-05 Choose my language and theme
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-07, FND-08

As a user, I get the app in my system's language and theme and can change both, so that it feels natural to me.

- Given a system in French, when the app first starts, then it is in French; in an unsupported language, it is in English.
- Given Settings → General, when I open the language menu, then each language appears once, in its own name (English, Français), with a note that more languages come as translations are ready; choosing one switches every text without restart.
- Given the theme choice, when I look at it, then it offers System, Light and Dark, each with an icon and a label, System first and selected by default; System follows the operating system, Light and Dark force a theme.

Refs: PLAN §5, §8 · ARCHITECTURE §7

Changed by START-14 (theme menu, no "more languages" note).

### START-06 Use the app with the keyboard and a screen reader
Release: 0.1 · Persona: everyone · Status: done · Depends on: START-03

As a user who does not use a mouse or uses a screen reader, I can do every task, so that the app is usable by everyone.

- Given any screen, when I use only the keyboard, then every action is reachable, focus is visible and the order is logical.
- Given a screen reader, when I go through Home, a tool and the queue, then every control has a meaningful label and progress is announced.
- Given the interface in light and dark, when contrast is checked, then it meets WCAG 2.1 AA; with reduced motion on, transitions are removed.

Refs: PLAN §12 · ARCHITECTURE §7.2

### START-07 Open files with Socle Tools from my file manager
Release: 0.2 · Persona: everyone · Status: todo · Depends on: START-04

As a user, I right-click files and choose "Open with Socle Tools", so that I start from where my files are.

_Acceptance criteria are written when this version starts._

Refs: ARCHITECTURE §4

### START-08 Use the app in my language (18 languages)
Release: 0.6 · Persona: everyone · Status: todo · Depends on: FND-08, FEED-03

As a user, I use Socle Tools in any of the 18 languages of the plan, so that I understand every screen.

Spanish, Portuguese (Brazil) and Indonesian were brought forward to 0.1 on 2026-12-18 (drafted by AI, native reading pending); the story stays open for the other languages.

_Acceptance criteria are written when this version starts._

Refs: PLAN §8

### START-09 Use the app in a right-to-left language
Release: 0.6 · Persona: everyone · Status: todo · Depends on: START-08

As an Arabic-speaking user, I get a mirrored layout that reads right to left, so that the app feels native.

_Acceptance criteria are written when this version starts._

Refs: PLAN §8 · ARCHITECTURE §7.2

### START-10 Drop a folder and get the files inside
Release: 0.2 · Persona: everyone · Status: todo · Depends on: START-04, FND-12

As a user, I drop a folder of photos or PDFs and get the tools for the files inside, so that I do not have to open the folder and select them first.

- Given a folder dropped on the window, when it is read, then the supported files directly inside it (not those in its sub-folders) are added as if I had dropped them, and Rust records them as given (FND-12).
- Given a folder with no supported file directly inside, when it is dropped, then the message says the folder holds no file the app can work on.

Refs: PLAN §5 · ARCHITECTURE §7.2, §12

### START-11 See a splash screen when the app opens
Release: 0.1 · Persona: everyone · Status: done · Depends on: START-02

As a user, I see a short splash every time the app opens, the first time included, so that the start feels calm and I know it is loading.

- Given any launch, the first included, when the app starts, then it opens on the splash: the animated logo in the centre, on a blueprint grid with corner marks, in the light or dark theme.
- Given the splash, when about 2.8 s have passed, then it fades out to Home, or to the welcome screen on the first launch; if the app is still loading, it waits on the last frame; it cannot be skipped.
- Given reduced motion, when the splash shows, then the logo appears without animation.

Refs: PLAN §5 · ARCHITECTURE §7.2 · prototype: Splash

### START-12 Plainer screens, without a template look
Release: 0.1 · Persona: everyone · Status: done · Depends on: START-03, START-04

As a user, I get screens that go straight to what I came for, so that the app feels calm and made with care rather than generated from a template.

- Given Home, when it opens, then there is no greeting and the drop zone comes first.
- Given a category page, All tools, the Queue or Settings, when it opens, then no filler line sits under the title; tool screens keep their short description.
- Given a category page or Files dropped, when it lists tools, then they are rows; All tools keeps its grid; no tool card lifts on hover.
- Given small labels ("Tools", "For the 3 PDFs", "or"), when they show, then they are in normal case, not capitals.
- Given the AI assistants list, when it shows an assistant, then it uses the product's own icon (a neutral app icon when there is none), never letters.
- Given a video without a picture preview, when it is listed, then a neutral frame stands in for the picture.
- Given any screen, when text and corners are drawn, then their sizes come from the design scale only.
- Given files ready on Files dropped, when the card shows, then it is neutral: pink stays on the current page marker only.
- Given an action, when it is labelled, then the same word is used everywhere: Clear on every Storage row, Not now to decline an assistant request, Browse all tools on the empty Queue.
- Given a tool screen while its job runs, when I look at the main button, then it is disabled.

Refs: PLAN §5 · ARCHITECTURE §7 · prototype: Home, Files dropped, All tools, categories, Queue, Settings, Storage, About, AI assistants, Download video

AI assistant parts are not in any release (later).

### START-13 Back goes up one level
Release: 0.1 · Persona: everyone · Status: done · Depends on: START-03

As a user, I go back from a tool to the page that opened it, so that I never wonder where Back takes me.

- Given a tool screen, when I click Back, then I return to the page that opened the tool (Home, its category or All tools) and the button names it; the palette and Files dropped count as Home.
- Given a sidebar page (Home, Queue, a category, All tools, Settings and its tabs, AI assistants), when it opens, then it has no Back.
- Given a tool's states (running, done, error) or its dialogs, when they change, then Back still goes to the same place.
- Given the mouse back button, Alt+← or ⌘+[, when I use it, then it does what Back does, and nothing where there is no Back.

Refs: PLAN §5 · ARCHITECTURE §7.1 · prototype: every tool screen

AI assistant parts are not in any release (later).

### START-14 Choose the theme from a menu
Release: 0.1 · Persona: everyone · Status: done · Depends on: START-05

As a user, I pick System, Light or Dark from one menu, in Settings and on the welcome, so that the choice is the same everywhere.

- Given Settings → General, when I open the theme menu, then it offers System, Light and Dark; a choice changes the theme at once and System follows the computer.
- Given the welcome, when I look beside the language menu, then the same theme menu shows as an icon only.
- Given a language menu, when it opens, then it no longer says that more languages are coming.

Refs: PLAN §5, §8 · ARCHITECTURE §7 · prototype: Settings, Welcome

### START-15 Keyboard and readability fixes from the audit
Release: 0.1 · Persona: everyone · Status: done · Depends on: START-06

As a user, I choose options with the keyboard and read figures and selections easily, so that every screen is comfortable to use.

- Given a selector or the Compress PDF level cards, when I use the arrow keys, then the option changes; Home and End go to the first and last; only the chosen option is in the tab order.
- Given dark mode, when a selector shows its chosen option, then it is lighter than the background with a white, bolder label; light mode is unchanged.
- Given "Save a video from a link" on Home or "Download video" in a tool list, when I click it, then the Download video screen opens.
- Given tool options, when they are laid out, then selectors fill the panel width and every group title sits 16 px above its control.
- Given sizes and times, when they show, then they use the same aligned figures as file rows; monospace is kept for colours, paths and error codes.
- Given a queued job, when it waits, then it shows an empty, still progress bar; percentages read "48%".
- Given reduced motion, when something loads, then its indicator pulses gently instead of freezing.

Refs: PLAN §12 · ARCHITECTURE §7.2 · prototype: tool screens, Home, Queue, Download video, Storage

### START-16 Small fixes from the Mac review
Release: 0.1 · Persona: everyone · Status: done · Depends on: START-15

As a user, I get the same calm, clear feedback on every system, so that the small touches stay consistent after the Mac review.

- Given the sidebar toggle, when I hover it, then its tooltip names the action and shows the shortcut as keys, one key per box: "⌘ B" on a Mac, "Ctrl B" elsewhere.
- Given a link on Download video, when its details are being read, then a loading skeleton with the shape of the details panel (thumbnail, title and meta lines, a few quality rows) stands in for them, instead of the "Checking the link" line alone.
- Given Storage, when I clear something, then "<size> freed. Your files and results were not touched." shows as a toast that closes by itself after a few seconds or with its close button, instead of a line in the page.

Refs: PLAN §5 · ARCHITECTURE §7
