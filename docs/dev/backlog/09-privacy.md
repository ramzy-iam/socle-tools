# Protect my privacy

Personas: everyone  
Goal: see what files say about you and remove it before sharing them, and create strong passwords.

| ID | Story | Release |
| --- | --- | --- |
| PRIV-01 | See and remove personal details in photos | 0.3 |
| PRIV-02 | Remove metadata from PDF and Office files | 0.3 |
| PRIV-03 | Generate passwords | 0.3 |
| PRIV-04 | See and remove personal details in videos | 0.3 |

---

### PRIV-01 See and remove personal details in photos
Release: 0.3 · Persona: everyone · Status: todo · Depends on: IMG-01

As a user, I see what my photos reveal (where they were taken, who took them, with what device) and remove it into new files, so that sharing them does not reveal where I live or who I am.

Decided scope (ARCHITECTURE §5.5): two choices, "Personal details" (recommended: Location, Identity and Hidden content) and "Everything" (also the device and camera settings; keeps only the date taken, orientation and colour profile); the date taken is always kept; HEIC supports "Everything" first. The tool sits in the Privacy category of the sidebar; the prototype shows it ("Privacy", "Personal details · 0.3", "Personal details · all").

_Acceptance criteria are written when this version starts._

Refs: PLAN §4 · ARCHITECTURE §5.5

### PRIV-02 Remove metadata from PDF and Office files
Release: 0.3 · Persona: everyone · Status: todo · Depends on: PRIV-01

As a user, I remove author and other metadata from PDF and Office files, so that documents I share stay anonymous.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4

### PRIV-03 Generate passwords
Release: 0.3 · Persona: everyone · Status: todo · Depends on: FND-02

As a user, I generate strong passwords or passphrases and copy them, so that I protect my accounts and PDFs.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4

### PRIV-04 See and remove personal details in videos
Release: 0.3 · Persona: everyone · Status: todo · Depends on: PRIV-01, MEDIA-01

As a user, I see what my videos reveal (location, who filmed them, device) and remove it without re-encoding, so that sharing a video does not reveal where I was or who I am.

Decided scope (ARCHITECTURE §5.5): the same groups, the same two choices and the same screen as photos, for MP4 and MOV; GPS data tracks (GoPro, dashcams) are removed; streams are copied, never re-encoded; the creation date is kept.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4 · ARCHITECTURE §5.5
