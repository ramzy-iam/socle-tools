# Download online videos

Personas: everyone  
Goal: save a video or its sound from a link, with downloads that keep working when sites change.

| ID | Story | Release |
| --- | --- | --- |
| DL-01 | Download a video from a link | 0.1 |
| DL-02 | Keep downloads working when sites change | 0.1 |
| DL-03 | Get the extra part only when a site needs it | 0.1 |
| DL-04 | Download the audio only | 0.1 |
| DL-05 | Choose quality and format | 0.1 |
| DL-06 | Download several links at once | 0.2 |
| DL-07 | Clear the link field | 0.1 |
| DL-08 | One tool for a video or a sound | 0.1 |
| DL-09 | Keep Downloads clean and show honest progress | 0.1 |
| DL-10 | Repair downloads on their own | 0.1 |

---

### DL-01 Download a video from a link
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-05, JOB-01

As a user, I paste a link from YouTube, TikTok, Facebook, Instagram, X or Vimeo and download the video, so that I can watch it offline.

- Given a supported link, when I paste it, then the title, duration and thumbnail appear, then Download saves an MP4 in the best quality up to 1080p.
- Given the first download, when it starts, then a one-time reminder asks me to respect the platform's terms and copyright.
- Given a cut connection, when it comes back, then I can retry and the download continues where possible.
- Given an unsupported or private link, when I paste it, then a plain message explains it cannot be downloaded.
- Given a site refuses the video (HTTP 403), when the download fails, then a plain message says the site refused it for now and suggests waiting or another quality.

Refs: PLAN §4 · ARCHITECTURE §5.4, §6.3

### DL-02 Keep downloads working when sites change
Release: 0.1 · Persona: everyone · Status: done · Depends on: DL-01

As a user, I get yt-dlp updates without waiting for an app release, so that downloads keep working.

- Given a new yt-dlp in the signed manifest, when the app checks (at most once a day, not on a metered connection), then it downloads it, checks its SHA-256 and uses it from the next download.
- Given a manifest with an invalid signature, when it is fetched, then it is ignored and the current yt-dlp stays.
- Given the `yt-dlp-watch.yml` workflow, when yt-dlp publishes a release, then a tested, signed manifest is published.

Refs: ARCHITECTURE §6.3, §10.3

### DL-03 Get the extra part only when a site needs it
Release: 0.1 · Persona: everyone · Status: done · Depends on: DL-02

As a user, the app offers the small extra component only when a link or a download fails without it, so that the installer stays light and downloads run on their own while they can.

- Given a YouTube or other link, when I analyse and download it, then no extra part is offered up front and the download runs without it.
- Given a link or download that fails because the site needs the extra part, when the error shows, then it offers "Download the extra part" with its size; after my agreement it installs, then reads the link again or restarts the download.
- Given the component is downloaded, when its SHA-256 does not match, then it is deleted and the download is not attempted.
- Given the component, when it is listed in Settings → Storage, then it appears as a downloaded part that can be removed and downloaded again when needed.

Refs: ARCHITECTURE §6.3

### DL-04 Download the audio only
Release: 0.1 · Persona: everyone · Status: done · Depends on: DL-01

As a user, I save only the sound of an online video as MP3, so that I listen to it offline.

- Given Audio chosen above the quality list (DL-08), when I download, then the sound is saved as an MP3 (192 kbps) and the button reads "Download audio" with its size.
- Given a link without video, when it is analysed, then MP3 audio is the only choice and is selected.

Refs: PLAN §4

### DL-05 Choose quality and format
Release: 0.1 · Persona: everyone · Status: done · Depends on: DL-01

As a user, I pick the quality and format among those available, so that I save space or get the best image.

- Given a pasted link, when it is analysed, then a "Quality" list shows each resolution the video offers, from the highest (for example 4K 2160p, 2K 1440p) to the lowest (480p), each with its common name, its resolution, its format and an estimated size, then "Audio only" last.
- Given the list, when it first shows, then the best quality up to Full HD (1080p) is selected and marked "Recommended", and the lowest video quality is marked "Smallest video".
- Given I choose another quality, when the choice changes, then the download button shows it with its size ("Download 4K · 1.9 GB").
- Given a quality the video does not offer, when the list is built, then it is not shown; sizes are labelled as estimates.
- Given a Mac and 2K or 4K selected, when I look under the list, then a line says QuickTime cannot open this quality and most other players can.

Refs: PLAN §4

### DL-06 Download several links at once
Release: 0.2 · Persona: everyone · Status: todo · Depends on: DL-01

As a user, I paste several links and download them in a row, so that I do not repeat the same steps.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4

### DL-07 Clear the link field
Release: 0.1 · Persona: everyone · Status: done · Depends on: DL-01

As a user, I empty the link field in one click, so that I can paste another link quickly.

- Given the link field is empty, when the screen opens, then it says what to paste: "Paste the link of a video page".
- Given the field holds a link, when I click the clear button (×) inside it, then it empties and the screen returns to its empty state.

Refs: PLAN §4 · prototype: Download video

### DL-08 One tool for a video or a sound
Release: 0.1 · Persona: everyone · Status: done · Depends on: DL-01, DL-04

As a user, I paste a link to a video or a sound in one tool, Download media, and choose whether I keep the video or only its sound, so that I do not look for a separate audio tool.

- Given the tool lists, Home and search, when I look for it, then it is named "Download media", described "From a video or audio link", and words such as audio, music, mp3 or podcast find it.
- Given a link with a picture, when it is analysed, then a Video / Audio choice sits above the quality list: Video lists the heights with the recommended one selected, Audio lists MP3 audio; switching back to Video selects the recommended height again.
- Given a link without a picture, when it is analysed, then there is no Video choice and MP3 audio is selected.
- Given I leave Download media, when I come back, then the screen is empty, even while a download runs; the download is in the queue (JOB-15).

Refs: PLAN §4 · prototype: Download media

### DL-09 Keep Downloads clean and show honest progress
Release: 0.1 · Persona: everyone · Status: done · Depends on: DL-08, JOB-09

As a user, I see only the finished video in my folder and a progress bar that tells the truth, so that I am not left with strange files or a download that seems stuck at 99%.

- Given a download running, when I open the destination folder, then no unfinished piece is there: the pieces are kept in the app's own working folder and only the finished file appears, under its title.
- Given a download that failed or was cut when the app closed, when I retry it, then it resumes from the pieces already downloaded.
- Given unfinished pieces untouched for 7 days, when the app starts, then they are deleted.
- Given Settings → Storage, when it opens, then unfinished downloads are counted in temporary files and can be cleared, except those of a download that is running.
- Given a video whose picture and sound come separately, when it downloads, then one bar covers both, from 0 to 100, and never moves back.
- Given a download running, when I look at its progress, then it shows the speed and the time left.
- Given picture and sound downloaded, when they are being put together, then the progress says "Finishing…" with a moving bar instead of a fixed percentage.

Refs: PLAN §4 · ARCHITECTURE §5.2, §5.4, §6.3 · prototype: Download media

### DL-10 Repair downloads on their own
Release: 0.1 · Persona: everyone · Status: done · Depends on: DL-02, JOB-09

As a user, downloads repair themselves when a site changed or after I freed space, so that I never have to understand or reinstall the download part.

- Given I free the downloaded components in Settings → Storage, when the app next checks for updates, then the newest download part is fetched again within about an hour instead of a day.
- Given a download that fails for an unknown reason, when a newer download part exists, then it is installed and the download is tried again once, in the same job; the person only sees the final result.
- Given Settings → About, when it opens, then it shows the version of the download part in use.

Refs: PLAN §4 · ARCHITECTURE §6.3, §10.3
