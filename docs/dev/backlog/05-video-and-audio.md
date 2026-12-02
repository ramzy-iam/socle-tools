# Work with video and audio

Personas: everyone  
Goal: convert, shrink and cut media for messaging apps, email and the web, with presets that just work.

| ID | Story | Release |
| --- | --- | --- |
| MEDIA-01 | Convert a video | 0.1 |
| MEDIA-02 | Compress a video with a preset | 0.1 |
| MEDIA-03 | Extract the audio of a video | 0.1 |
| MEDIA-04 | Compress a video with my own settings | 0.2 |
| MEDIA-05 | Trim a video or audio clip | 0.2 |
| MEDIA-06 | Convert audio files | 0.2 |

---

### MEDIA-01 Convert a video
Release: 0.1 · Persona: everyone · Status: todo · Depends on: FND-05, JOB-01

As a user, I convert videos to MP4, MOV, MKV, AVI or WEBM, so that they play on any device.

- Given a MOV from a phone (HEVC), when I convert it to MP4, then the result plays in common players with sound in sync.
- Given WEBM as target, when I convert, then VP9 and Opus are used; for MP4, MOV and MKV, H.264 and AAC; for AVI, MPEG-4 and MP3.
- Given a 1 GB video, when it converts, then progress and time left are shown and the interface stays responsive.

Refs: PLAN §4 · ARCHITECTURE §8

### MEDIA-02 Compress a video with a preset
Release: 0.1 · Persona: everyone · Status: todo · Depends on: MEDIA-01

As a user, I pick WhatsApp, Discord, Email or Smaller, so that my video fits where I want to send it without settings.

- Given a 3-minute 1080p video, when I choose Discord, then the result is at most 10 MB, 720p at most, made in two passes.
- Given Email, when the job ends, then the result is at most 20 MB.
- Given a video too long to reach the target with watchable quality, when I choose the preset, then a warning suggests trimming first.
- Given each preset, when tests run, then its arguments match ARCHITECTURE §8 and produce a valid file.

Refs: PLAN §4 · ARCHITECTURE §8

### MEDIA-03 Extract the audio of a video
Release: 0.1 · Persona: everyone · Status: todo · Depends on: MEDIA-01

As a user, I save the sound of a video as an audio file, so that I listen to it or reuse it.

- Given a video, when I choose MP3, then an MP3 of the full soundtrack is written.
- Given M4A or WAV, when I choose it, then the audio is copied without re-encoding when the source allows it.

Refs: PLAN §4 · ARCHITECTURE §8

### MEDIA-04 Compress a video with my own settings
Release: 0.2 · Persona: everyone · Status: todo · Depends on: MEDIA-02

As a user, I choose resolution, quality or a target size, so that I control the result.

_Acceptance criteria are written when this version starts._

Refs: ARCHITECTURE §8

### MEDIA-05 Trim a video or audio clip
Release: 0.2 · Persona: everyone · Status: todo · Depends on: MEDIA-01

As a user, I choose a start and an end on a preview and keep only that part, so that I share just the moment I want.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4

### MEDIA-06 Convert audio files
Release: 0.2 · Persona: everyone · Status: todo · Depends on: MEDIA-01

As a user, I convert audio between MP3, WAV, FLAC, AAC, OGG and M4A, so that it plays where I need it.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4
