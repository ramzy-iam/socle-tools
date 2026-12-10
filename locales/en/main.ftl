app-name = Socle Tools

## Shell

nav-home = Home
nav-queue = Queue
nav-tools = Tools
nav-assistants = AI assistants
nav-settings = Settings
nav-main = Main
nav-more = Assistants and settings
nav-queue-running = { $count ->
    [one] { $count } job running
   *[other] { $count } jobs running
  }
sidebar-label = Sidebar
sidebar-collapse = Collapse sidebar
sidebar-expand = Expand sidebar
sidebar-collapse-hint = Collapse sidebar (Ctrl/Cmd+B)
sidebar-expand-hint = Expand sidebar (Ctrl/Cmd+B)
back-to = Back to { $destination }
skip-to-content = Skip to content
main-label = Main content
settings-nav-label = Settings sections
palette-key-escape = Esc
palette-key-up = ↑
palette-key-down = ↓
palette-key-enter = ↵
shortcut-key-queue = J
shortcut-key-settings = ,
shortcut-key-search = K

## Categories

category-pdf-name = PDF
category-images-name = Images
category-video-name = Video and audio

## Tools of 0.1

tool-merge-pdf-name = Merge PDF
tool-merge-pdf-description = Combine PDFs in order
tool-split-pdf-name = Split PDF
tool-split-pdf-description = Extract pages
tool-compress-pdf-name = Compress PDF
tool-compress-pdf-description = Smaller for email
tool-pdf-images-name = PDF to images
tool-pdf-images-description = PNG, JPG or WEBP
tool-images-pdf-name = Images to PDF
tool-images-pdf-description = One page per image
tool-convert-images-name = Convert images
tool-convert-images-description = HEIC, WEBP, AVIF, PNG, JPG…
tool-compress-images-name = Compress images
tool-compress-images-description = Lighter, same look
tool-resize-images-name = Resize images
tool-resize-images-description = By width, height or percent
tool-convert-video-name = Convert video
tool-convert-video-description = MP4, MOV, MKV, AVI, WEBM
tool-compress-video-name = Compress video
tool-compress-video-description = WhatsApp, Discord, email
tool-extract-audio-name = Extract audio
tool-extract-audio-description = MP3, M4A or WAV
tool-download-video-name = Download video
tool-download-video-description = Save a video from a link

## Screens

home-title = Home

queue-title = Queue

assistants-title = AI assistants
assistants-description = Let Claude, VS Code or Cursor use Socle Tools for you.

settings-title = Settings
settings-nav-general = General
settings-general-title = General
settings-general-description = Language, theme and where your results go.

storage-title = Storage
storage-description = What the app keeps on this computer, and what can be freed.

about-title = About
about-description = Version, licences and how to report a problem.

welcome-title = Welcome
welcome-description = What the app does, in a few words.

not-found-title = Page not found
not-found-description = This page does not exist. Head back home.

## MEDIA-01

files-empty-video = No video yet. Add one to start.
files-empty-media = No video or audio yet. Add one to start.
add-videos = Add videos
add-media = Add files

format-mp4 = MP4
format-mov = MOV
format-mkv = MKV
format-webm = WEBM
format-avi = AVI
format-mp3 = MP3
format-m4a = M4A
format-wav = WAV

convert-video-action = Convert video

compress-video-preset = Preset
compress-video-whatsapp = WhatsApp
compress-video-whatsapp-detail = 720p, good quality
compress-video-discord = Discord
compress-video-discord-detail = 10 MB or less
compress-video-email = Email
compress-video-email-detail = 20 MB or less
compress-video-smaller = Smaller
compress-video-smaller-detail = Same size, lighter
compress-video-action = Compress video

extract-audio-format = Format
extract-audio-action = Extract audio

download-video-subtitle = From YouTube, TikTok, Instagram, Facebook, X, Vimeo…
download-link-label = Video link
download-link-placeholder = Paste the link of a video page
download-link-clear = Clear the link
download-paste = Paste
download-checking = Checking the link…
download-audio-only = Audio only
download-quality-audio-detail = MP3 · 192 kbps
download-quality-resolution = { $height }p · { $format }
download-recommended = Recommended
download-smallest = Smallest video
download-sizes-note = Sizes are estimates. Only the qualities this video offers are listed.
download-reminder-title = Respect the platform and the creator
download-reminder = Download only what you have the right to keep. Shown once.
download-component-title = Some sites need a small extra download the first time
download-component-body = It is about { $size }. It is saved once and reused for later downloads.
download-component-download = Download
download-component-not-now = Not now
download-component-cancel = Cancel
download-component-retry = Try again
download-component-installing = Downloading the extra part… { $progress }%
download-component-progress-label = Downloading the extra part
download-saved = Saved in Downloads
download-duration-unknown = Unknown length
download-meta = { $site } · { $duration } · up to { $quality }
download-meta-audio = { $site } · { $duration } · audio only
download-action = Download { $quality } · { $size }
download-action-no-size = Download { $quality }
download-action-audio = Download audio · { $size }
download-action-audio-no-size = Download audio
download-action-idle = Download
error-link-unsupported = This link cannot be downloaded. Copy the address of the video page and try again.
error-link-private = This video is private or no longer available. Check that it opens in your browser.
error-component-download-failed = The extra part could not be downloaded. Check your connection, then try again.
error-component-damaged = The extra part arrived damaged and was deleted. Try again, and report the problem if it keeps happening.
quality-4k = 4K
quality-2k = 2K
quality-full-hd = Full HD
quality-hd = HD
quality-sd = SD
duration-seconds = { $seconds } s
duration-minutes = { $minutes } min
duration-minutes-seconds = { $minutes } min { $seconds } s

## MEDIA-02

error-video-too-long-for-preset = { $name } is too long to reach this size at watchable quality. Trim it first, or choose Smaller.

## MCP-01

assistants-allow-title = Allow AI assistants
assistants-allow-description = They can compress, convert, merge or download files with the app's tools, and only in the folders below. Online assistants receive the results they ask for (file names, extracted text). Your files are not uploaded.
assistants-off-description = Nothing can use Socle Tools until you turn this on. Assistants then work on your files with the app's tools, and only in the folders you allow. Online assistants receive the results they ask for (file names, extracted text). Your files are not uploaded.
assistants-list-title = Assistants
assistants-status-connected = Connected
assistants-status-available = Not connected
assistants-status-not-installed = Not installed on this computer
assistants-connect = Connect
assistants-connect-for = Connect { $name }
assistants-cancel = Cancel
assistants-name-claude-desktop = Claude Desktop
assistants-name-claude-code = Claude Code
assistants-name-codex = Codex
assistants-name-antigravity = Antigravity
assistants-name-opencode = OpenCode
assistants-name-vs-code = VS Code
assistants-name-cursor = Cursor
assistants-short-name-claude-desktop = Claude
assistants-short-name-vs-code = VS Code
assistants-short-name-cursor = Cursor
assistants-access-full = Full access
assistants-access-ask-download = Asks before downloading
assistants-access-ask-every = Asks before every action
assistants-access-custom = Custom
assistants-menu-label = { $name } options
assistants-menu-permissions = Permissions…
assistants-menu-disconnect = Disconnect
assistants-connect-title = Connect { $name }
assistants-connect-description = Socle Tools will add this entry to the assistant's configuration. Nothing else in the file changes.
assistants-connect-file = Configuration file
assistants-connect-entry = Entry to add
assistants-connect-confirm = Add to { $name }
assistants-connect-error = The configuration file could not be written. Check that the assistant is installed and try again.
assistants-permissions-title = { $name } permissions
assistants-permissions-description = What it can do without asking you.
assistants-permissions-access = Access
assistants-permissions-ask-title = Ask first
assistants-permissions-ask-description = Works on your files, asks before downloading.
assistants-permissions-full-title = Full access
assistants-permissions-full-description = Never asks. For tasks you leave running.
assistants-permissions-each = Each action
assistants-permissions-note = On means no prompt. The assistant always stays in your allowed folders, and every action is in Activity.
assistants-permissions-done = Done
assistants-permission-process-files-title = Work on files in allowed folders
assistants-permission-process-files-description = Compress, convert, merge… Originals are never changed.
assistants-permission-download-title = Download from the internet
assistants-permission-download-description = Videos and audio from a link.
assistants-permission-other-title = Another kind of action
assistants-permission-other-description = Added by a later version. Asks first until you change it.
assistants-folders-title = Allowed folders
assistants-folders-count = { $count ->
    [one] 1 folder
   *[other] { $count } folders
  }
assistants-folders-empty = No folder yet. Add one so assistants can work on your files.
assistants-folder-add = Add a folder
assistants-folder-remove = Remove { $path }
assistants-activity-title = Activity
assistants-activity-summary = last 30 days · { $count ->
    [one] 1 action
   *[other] { $count } actions
  }
assistants-activity-local-short = Kept on this computer only
assistants-activity-local = Kept on this computer only, never sent anywhere.
assistants-activity-clear = Clear
assistants-activity-empty = Nothing yet. Every action an assistant takes appears here.
assistants-activity-time = Time
assistants-activity-assistant = Assistant
assistants-activity-action = Action
assistants-activity-result = Result
assistants-activity-done = Done
assistants-activity-allowed = Allowed by you
assistants-activity-refused-folder = Refused · folder not allowed
assistants-activity-refused-declined = Refused · you declined
assistants-activity-files = { $count ->
    [one] 1 file
   *[other] { $count } files
  }
assistants-request-download-title = { $name } wants to download a video
assistants-request-download-description = It will be saved in { $folder }. { $name } is waiting for your answer; it gives up after 2 minutes.
assistants-request-generic-title = { $name } asks for your permission
assistants-request-generic-description = { $name } is waiting for your answer; it gives up after 2 minutes.
assistants-request-always = Always allow this from { $name }
assistants-request-hint = You can change this in Settings — AI assistants.
assistants-request-not-now = Not now
assistants-request-allow = Allow

## IMG-01

files-title = Files
file-title = File
add-images = Add images
add-pdfs = Add PDFs
add-pdf = Add a PDF
files-empty-image = No images yet. Add a few to start.
files-empty-pdf = No PDF yet. Add one to start.
file-pages = { $count ->
    [one] { $count } page
   *[other] { $count } pages
  }
file-dimensions = { $width } × { $height } px
remove-file = Remove { $name }
move-file = Move { $name }
move-file-hint = Use the up and down arrow keys to move this file.
file-moved = { $name } is now at position { $position } of { $total }.
output-folder = Saved next to the originals, never overwritten
output-folder-in = Saved in { $folder }, never overwritten
job-queued = Waiting to start
job-progress = { $progress }%
job-cancel = Cancel
job-done = { $count ->
    [one] Done. { $count } file saved
   *[other] Done. { $count } files saved
  }
job-cancelled = Cancelled. Nothing was written.
job-failed-title = This job stopped
job-announce-progress = { $tool }: { $progress }%
job-announce-done = { $tool }: { $count ->
    [one] done, 1 file saved
   *[other] done, { $count } files saved
  }
job-announce-failed = { $tool }: stopped
error-not-smaller = { $name } is already as small as it can be, so the original was kept.
file-unsupported-yet = Not supported yet. This format comes in a later version.
error-image-format-unsupported = { $name } is in a picture format this tool cannot work on yet. It comes in a later version.
error-image-too-large = { $name } has too many pixels to be processed safely. Choose a smaller picture, then try again.
error-image-unreadable = Socle Tools could not read { $name }. Check that the picture still opens, then try again.
error-image-invalid-options = Some settings for this picture are not valid. Change them, then try again.
error-image-encode-failed = The new picture could not be prepared. Try again, and report the problem if it keeps happening.
error-image-write-failed = The new picture could not be saved. Check that the folder can be written to, then try again.
error-image-resize-failed = { $name } could not be resized. Try again, and report the problem if it keeps happening.

format-pdf = PDF
format-jpg = JPG
format-png = PNG
format-webp = WEBP
format-heic = HEIC
format-gif = GIF
format-avif = AVIF
format-tiff = TIFF
format-bmp = BMP

convert-to = Convert to
quality = Quality
quality-webp-lossless = WEBP is lossless in this version, so quality does not apply.
background = Background
background-hint = Transparent areas use this colour.
keep-metadata = Keep metadata
keep-metadata-hint = Off keeps the date taken and removes the GPS position. On keeps all the details the picture carries, GPS included.
convert-cta = { $count ->
    [one] Convert { $count } image
   *[other] Convert { $count } images
  }
convert-cta-plain = Convert images

compress-level = Level
level-light = Light
level-recommended = Recommended
level-strong = Strong
images-level-recommended-hint = Much lighter, same look
images-level-strong-hint = Smallest size, images softer
allow-lossy-png = Allow lossy PNG
allow-lossy-png-hint = Off keeps PNG lossless.
compress-images-cta = { $count ->
    [one] Compress { $count } image
   *[other] Compress { $count } images
  }
compress-images-cta-plain = Compress images

pdf-level-light-hint = Best quality, smaller saving
pdf-level-recommended-hint = Much smaller, pages stay sharp
pdf-level-strong-hint = Smallest size, images softer
compress-pdf-cta = { $count ->
    [one] Compress { $count } PDF
   *[other] Compress { $count } PDFs
  }
compress-pdf-cta-plain = Compress PDFs

resize-by = Resize by
resize-longest = Longest side
resize-width = Width
resize-height = Height
resize-percent = Percent
field-error-size = Enter a whole number between 1 and 30000.
field-error-percent = Enter a whole percentage between 1 and 1000.
do-not-enlarge = Do not enlarge
do-not-enlarge-hint = Images already smaller than the target stay as they are.
unit-px = px
unit-percent = %
resize-cta = { $count ->
    [one] Resize { $count } image
   *[other] Resize { $count } images
  }
resize-cta-plain = Resize images

merge-options = Options
merge-bookmarks = Add a bookmark per file
merge-cta = { $count ->
    [one] Merge { $count } PDF
   *[other] Merge { $count } PDFs
  }
merge-cta-plain = Merge PDFs

split-mode = How to split
split-every = Every page
split-pages = Choose pages
pages-to-extract = Pages to extract
pages-hint = For example 1-3, 7, 10-12.
pages-error-missing = { $pages ->
    [one] This PDF has { $pages } page. Page { $page } does not exist.
   *[other] This PDF has { $pages } pages. Page { $page } does not exist.
  }
pages-error-format = Use page numbers and ranges, like 1-3, 7, 10-12.
split-cta-every = Split into pages
split-cta-pages = Extract pages

pdf-images-format = Format
pdf-images-resolution = Resolution
dpi-72 = 72 dpi
dpi-150 = 150 dpi
dpi-300 = 300 dpi
pdf-images-cta = { $count ->
    [one] Make { $count } image
   *[other] Make { $count } images
  }
pdf-images-cta-plain = Make images

page-size = Page size
page-size-a4 = A4
page-size-letter = Letter
page-size-fit = Fit image
margins = Margins
unit-mm = mm
field-error-margin = Enter a margin between 0 and 50 mm.
images-pdf-cta = { $count ->
    [one] Create a PDF from { $count } image
   *[other] Create a PDF from { $count } images
  }
images-pdf-cta-plain = Create PDF

## IMG-02

queue-item-kept-original = Original kept — it was already as small as it can be.
queue-item-larger-than-original = Slightly larger than the original — the photo details were removed.

## START-03

home-drop-title = Drop your files here
home-drop-description = PDF, images or video. Nothing leaves this computer.
home-choose-files = Choose files
home-or = or
home-search-label = What do you want to do?
home-search-placeholder = What do you want to do? Try “compress”, “HEIC”, “WhatsApp”…
home-search-no-results = No tool for that yet. Try “compress”, “convert” or “merge”.
home-results-label = Matching tools
home-common-tasks = Common tasks
home-shortcut-compress-pdf = Make a PDF smaller
home-shortcut-convert-images = iPhone photos to JPG
home-shortcut-compress-video = Video for WhatsApp
home-shortcut-download-video = Save a video from a link
home-looking-for = Looking for something else?
home-browse-all = Browse all tools

browse-title = All tools

palette-title = Command palette
palette-search-label = Search tools and actions
palette-tools = Tools
palette-go-to = Go to
palette-empty = No tool or action for that yet. Try “compress”, “convert” or “merge”.
palette-hint-move = to move
palette-hint-open = to open
palette-hint-close = to close

action-queue = Queue
action-queue-keywords = jobs progress waiting
action-settings = Settings
action-settings-keywords = preferences language theme folder
action-report = Report a problem
action-report-keywords = problem bug issue feedback report

tool-merge-pdf-keywords = combine join order
tool-split-pdf-keywords = extract pages range cut
tool-compress-pdf-keywords = smaller reduce email size shrink
tool-pdf-images-keywords = png jpg export pages images
tool-images-pdf-keywords = scan photos document pages create
tool-convert-images-keywords = heic iphone jpg png webp avif photo convert
tool-compress-images-keywords = smaller reduce photo lighter shrink
tool-resize-images-keywords = width height smaller pixels percent
tool-convert-video-keywords = mp4 mov mkv avi webm play device convert
tool-compress-video-keywords = smaller whatsapp discord email size compress
tool-extract-audio-keywords = mp3 sound music audio extract
tool-download-video-keywords = link youtube tiktok instagram save video download

dropped-title = What do you want to do?
dropped-cancel = Cancel
dropped-empty = Drop files anywhere in the window to see the tools that fit them.
dropped-supported = Socle Tools opens PDFs, images, video and audio.
dropped-files-ready = { $count ->
    [one] 1 file ready
   *[other] { $count } files ready
  }
dropped-kind-pdf = { $count ->
    [one] 1 PDF
   *[other] { $count } PDFs
  }
dropped-kind-image = { $count ->
    [one] 1 image
   *[other] { $count } images
  }
dropped-kind-video = { $count ->
    [one] 1 video
   *[other] { $count } videos
  }
dropped-kind-audio = { $count ->
    [one] 1 audio file
   *[other] { $count } audio files
  }
dropped-summary-formats = { $summary } ({ $formats })
dropped-for-kind = For the { $kind }
dropped-unsupported = These files are not supported yet: { $names }. Socle Tools opens PDFs, images, video and audio.
dropped-unreadable = Socle Tools could not open { $names }. Drop files rather than folders, and check that each file still opens.
dropped-notice-added = { $count ->
    [one] 1 file added to { $tool }
   *[other] { $count } files added to { $tool }
  }
dropped-notice-none = No file added to { $tool }
dropped-notice-skipped = { $count ->
    [one] 1 skipped: { $names }
   *[other] { $count } skipped: { $names }
  }
dropped-notice-dismiss = Close

## START-02

welcome-headline = Everyday files, done on your computer.
welcome-intro = Compress, convert and merge PDFs, images and videos. Free, open source, and yours to keep.
welcome-promise-private = Your files never leave this computer
welcome-promise-originals = Originals are never changed
welcome-promise-offline = Works offline, no account
welcome-get-started = Get started
welcome-drop-hint = or drop files anywhere
welcome-replay = Replay
welcome-animation-alt = The Socle mark: the block falls and the pink cornerstone rises to hold it
language-trigger = Language: { $language }
language-menu = Language
settings-language-title = Language
settings-language-description = Detected from your system.
settings-theme-title = Theme
settings-theme-description = Follows your system unless you choose.
theme-system = System
theme-light = Light
theme-dark = Dark
theme-menu = Theme
theme-trigger = Theme: { $theme }
about-version = Version { $version }
about-licence = Free and open source software under the GPL-3.0. Made by Socle.
about-third-party-licences = Third-party licences
about-source-code = Source code
about-problem-title = Something not working?
about-problem-description = Your report becomes a ticket on GitHub, so it can be fixed in a next version. It opens in your browser with the app version and your system already filled in. File names and contents are never included, and nothing is sent until you submit it.
about-report = Report a problem
about-report-body =
    What happened:

    Steps to reproduce:
    1.

    Socle Tools { $version }
    System: { $system }

about-open-logs = Open logs folder

## JOB-09

storage-total = Socle Tools uses { $size }
storage-reclaimable = { $size } can be freed. Your files and results are not counted and are never touched.
storage-free-up = Free up { $size }
storage-free-up-none = Nothing to free
storage-freeing = Freeing up…
storage-can-be-freed = Can be freed
storage-essential = Essential
storage-kept = Kept
storage-loading = Measuring what the app keeps on this computer…
storage-load-error = Could not measure the space used. Your files are untouched.
storage-retry = Try again
storage-clear = Clear
storage-clear-category = Clear { $name }
storage-clearing = Clearing…
storage-cleared = { $size } freed. Your files and results were not touched.
storage-nothing-to-free = Nothing left to free. Your files and results were not touched.
storage-components-name = Downloaded components
storage-components-description = Extra parts some tools added later. Downloaded again only if you need them.
storage-temporary-name = Temporary files
storage-temporary-description = Left by jobs that were cancelled. Also cleaned at every start.
storage-logs-name = Technical logs
storage-logs-description = Useful if you report a problem.
storage-job-history-name = Job history
storage-job-history-description = The last 30 days of jobs.
storage-assistant-activity-name = Assistant activity
storage-assistant-activity-description = What your AI assistants did, kept on this computer for 30 days.
storage-essential-name = Socle Tools, its tools and your settings
storage-essential-description = Everything the app needs to work. Removed only when you uninstall it.
storage-legend-essential = Essential
storage-legend-components = Components
storage-legend-temporary = Temporary files
storage-legend-logs = Logs
storage-legend-job-history = Job history
storage-legend-assistant-activity = Activity
storage-confirm-title = Free up { $size }?
storage-confirm-body = Temporary files, logs, job history, assistant activity and downloaded components will be deleted. Your files and results are never touched. Components download again only if a tool needs them.
storage-confirm-cancel = Cancel
storage-confirm-action = Free up
error-storage-not-removable = The app itself cannot be removed.
error-storage-failed = Some files could not be removed. Try again, or restart the app.
dialog-close = Close

output-folder-title = Where results go
output-folder-description = Originals are never changed or overwritten.
output-folder-originals = Next to originals
output-folder-one = One folder
output-folder-change = Change
output-folder-choosing = Choosing…
output-folder-error = Could not open the folder picker. Try again.

## JOB-01

unit-byte = B

queue-clear-finished = Clear finished
queue-remove = Remove { $title } from the list
queue-remove-hint = Remove from the list
queue-section-progress = In progress
queue-section-finished = Finished
queue-empty-title = Nothing running
queue-empty-description = Jobs you start, and jobs your AI assistant starts, appear here.
queue-assistant = Assistant
queue-tool-format = { $tool } to { $format }
queue-and-more = { $count ->
    [one] and 1 more
   *[other] and { $count } more
  }
queue-files-skipped = { $skipped } of { $total } skipped
queue-kind-pdf = PDF
queue-kind-photo = Photo
queue-kind-video = Video
queue-kind-audio = Audio
queue-kind-file = File
queue-rest-files = { $count ->
    [one] 1 more file
   *[other] { $count } more files
  }
queue-cancel = Cancel
queue-retry = Retry
queue-retry-skipped = { $count ->
    [one] Retry 1 skipped file
   *[other] Retry { $count } skipped files
  }
queue-show-in-folder = Show in folder
queue-show-folders = Show folders
queue-folder-files = { $count ->
    [one] 1 file
   *[other] { $count } files
  }
queue-report = Report this problem
queue-details = Details
queue-error-code = Code: { $code }
queue-waiting = Waiting to start
queue-working = Working
queue-state-queued = Queued
queue-state-done = Done
queue-state-failed = Failed
queue-state-skipped = Skipped
queue-state-cancelled = Cancelled
queue-time-left = { $count ->
    [one] about 1 minute left
   *[other] about { $count } minutes left
  }
queue-progress = { $percent }%
queue-progress-label = { $tool } progress
queue-outputs = { $count ->
    [one] 1 result
   *[other] { $count } results
  }
error-file-unreadable = Socle Tools could not read { $name }. Check that the file still opens, then try again.
error-path-not-local = { $name } points to a device, not to a file in a folder. Choose a file from a folder, then try again.
error-file-not-regular = { $name } is not a file Socle Tools can work on. Choose a file rather than a folder or a device.
error-operation-duplicate = The app found the same tool twice and cannot start. Reinstall Socle Tools, then try again.
error-output-create-failed = The result file could not be created. Check that the destination folder can be written to, then try again.
error-output-name-invalid = The name of { $name } cannot be used for the result. Rename the file, then try again.
error-folder-unavailable = The destination folder cannot be reached. Check that it exists and is available, then try again.
error-pdf-encrypted = { $name } is protected by a password. Remove the password first, then try again.
error-file-damaged = { $name } seems damaged. Try another copy of the file.
error-no-audio-track = { $name } has no sound to extract. Choose a video that has an audio track.
error-file-missing = { $name } cannot be found any more. Check that it has not been moved or deleted.
error-permission-denied = Socle Tools is not allowed to read { $name }. Check the file's permissions.
error-disk-full = There is not enough free space on the disk. Free some space, then try again.
error-unsupported-format = { $name } is in a format this tool cannot read. Convert it first, or choose another file.
error-network-error = The download stopped because the connection was lost. Check your connection, then try again.
error-download-failed = The video could not be downloaded. Check the link, then try again.
error-tool-missing = A part of the app is missing. Reinstall Socle Tools, then try again.
error-job-failed = The job stopped before finishing. Try again.
error-nothing-to-retry = These files no longer need to be tried again. Start a new job if needed.
error-operation-panicked = The tool stopped unexpectedly while working on the file. The file was not changed. Try again, and report the problem if it keeps happening.
error-cancelled = The work was cancelled before it finished.
error-unknown = Something went wrong. Try again, and report the problem if it keeps happening.

## START-05

error-settings-language-unknown = This language is not available in this version. Choose another one.
error-settings-output-folder-invalid = This folder cannot be used. Choose a folder on this computer.
error-settings-newer-version = This settings file was written by a newer version of Socle Tools. Update the app to change your settings.
error-settings-save-failed = Your settings could not be saved. Check that there is free space on the disk, then try again.

## FND-07

startup-failed-title = Socle Tools could not start
startup-failed-message = Socle Tools could not open its settings or its data on this computer. Restart your computer, then try again. If it keeps happening, report the problem with these details: { $details }

## FND-03

error-options-invalid = Some settings for this tool are not valid. Change them, then try again.
error-file-kind-not-accepted = { $name } is not a kind of file this tool can work on. Choose another file.
error-unknown-tool = This tool is not available in this version of the app. Update Socle Tools, then try again.
error-too-many-paths = Too many files were chosen at once. Choose fewer files, then try again.
error-classify-failed = Socle Tools could not check the chosen files. Try again.
error-test-wait-failed = This test file failed on purpose, to check how the queue shows a failure.
error-job-no-files = No file was chosen. Add at least one file, then try again.
error-job-unknown = This job is no longer in the queue.
error-job-not-finished = This job is still running. Cancel it first, or wait for it to finish.
error-path-not-allowed = Socle Tools can only open the files you added and the results it made. Add the file again, then try again.
error-output-missing = This result cannot be found any more. Check that it has not been moved or deleted.
