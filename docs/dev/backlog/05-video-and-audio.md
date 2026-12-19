# Work with video and audio

Personas: everyone  
Goal: convert, shrink and cut media for messaging apps, email and the web, with presets that just work.

| ID | Story | Release |
| --- | --- | --- |
| MEDIA-01 | Convert a video | 0.1 |
| MEDIA-02 | Compress a video by what I want to do with it | 0.1 |
| MEDIA-03 | Extract the audio of a video | 0.1 |
| MEDIA-04 | Compress a video with my own settings | 0.2 |
| MEDIA-05 | Trim a video or audio clip | 0.2 |
| MEDIA-06 | Convert audio files | 0.1 |

---

### MEDIA-01 Convert a video
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-05, JOB-01

As a user, I convert videos to MP4, MOV, MKV, AVI or WEBM, so that they play on any device.

- Given a MOV from a phone (HEVC), when I convert it to MP4, then the result plays in common players with sound in sync.
- Given WEBM as target, when I convert, then VP9 and Opus are used; for MP4, MOV and MKV, H.264 and AAC; for AVI, MPEG-4 and MP3.
- Given a 1 GB video, when it converts, then progress and time left are shown and the interface stays responsive.
- Given a video already in the chosen container with its codecs (for example a MOV in H.264 and AAC to MOV), when it is converted, then it is skipped with a message; a MOV in HEVC to MOV is still converted.

Refs: PLAN §4 · ARCHITECTURE §8

### MEDIA-02 Compress a video by what I want to do with it
Release: 0.1 · Persona: everyone · Status: done · Depends on: MEDIA-01

As a user, I compress a video for a message, an email or a target size, so that it fits where I want to send it without settings.

- Given the compress screen, when I open it, then four presets are named by intention — For a message, For an email, Target size and Lighter, same resolution — with platform names only as examples and search words; For a message is the default, from the engine.
- Given a 3-minute 1080p video, when I choose For an email, then the result is at most 18 MB (under Gmail's 25 MB once sent), 720p at most, made in two passes.
- Given Target size, when I type a size in MB (1 to 4000, default 10), then the result aims at it in two passes; a video too long for it is still made, at the lowest watchable quality, and may be larger.
- Given For an email, when a video is too long for 18 MB at watchable quality (about 9.5 minutes), then it is refused with a message suggesting trimming or Lighter, same resolution.
- Given Lighter, same resolution, when I choose it, then the result keeps the picture size.
- Given each preset, when tests run, then its arguments match ARCHITECTURE §8 and produce a valid file.

Refs: PLAN §4 · ARCHITECTURE §8

### MEDIA-03 Extract the audio of a video
Release: 0.1 · Persona: everyone · Status: done · Depends on: MEDIA-01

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
Release: 0.1 · Persona: everyone · Status: done · Depends on: MEDIA-03

As a user, I convert audio between MP3, WAV, FLAC, AAC, OGG and M4A, so that it plays where I need it.

- Given MP3, WAV, FLAC, AAC, OGG or M4A files, one or several, when I choose MP3, WAV, FLAC, AAC, OGG or M4A, then each becomes a new file in that format next to the original or in the chosen folder, and the originals are untouched.
- Given each target, when it is written, then MP3 is LAME VBR quality 2, AAC (.aac) and M4A are AAC at 192 kb/s, OGG is Vorbis quality 5, FLAC is lossless FLAC, WAV is 16-bit PCM; when the source already has the target's codec and the container allows it, the sound is copied without re-encoding.
- Given the title, artist and album of a file, when it is converted, then they are kept where the target format can hold them.
- Given a file already in the chosen format, when I look at the file list, then it is marked as already in that format and is not converted.
- Given a lossy file (MP3, AAC, OGG, M4A) and FLAC or WAV chosen, when I look at the screen, then a short note says a lossless format keeps the sound as it is and cannot restore what was lost.
- Given a long file, when it converts, then progress shows and Cancel stops it; a damaged file fails with its own message and the other files still convert.

Refs: PLAN §4 · ARCHITECTURE §8
