# Run and follow jobs

Personas: everyone  
Goal: every task runs in a visible queue, can be cancelled, never touches originals, and ends with a result that is easy to find or an error that is easy to understand.

| ID | Story | Release |
| --- | --- | --- |
| JOB-01 | Follow my jobs in the queue | 0.1 |
| JOB-02 | Cancel a job | 0.1 |
| JOB-03 | Find the result of a job | 0.1 |
| JOB-04 | Choose where results go | 0.1 |
| JOB-05 | Understand an error and what to do | 0.1 |
| JOB-06 | Process a batch where some files fail | 0.1 |
| JOB-07 | See my recent jobs | 0.2 |
| JOB-08 | Get notified when a long job finishes | 0.2 |
| JOB-09 | Free up space used by the app | 0.1 |

---

### JOB-01 Follow my jobs in the queue
Release: 0.1 · Persona: everyone · Status: todo · Depends on: FND-03, FND-06

As a user, I see every running and waiting job with its progress, so that I know what is happening and can keep working.

- Given I start a job, when it runs, then the queue shows its tool, files, progress and time left (or "working" when unknown).
- Given a job is running, when I open another tool and start another job, then both appear in the queue and the interface stays responsive.
- Given jobs started by an AI assistant, when they run, then they appear in the same queue with an "Assistant" label.

Refs: PLAN §5 · ARCHITECTURE §5.3

### JOB-02 Cancel a job
Release: 0.1 · Persona: everyone · Status: todo · Depends on: JOB-01

As a user, I cancel a job that I started by mistake or that takes too long, so that I stay in control.

- Given a running job, when I click Cancel, then it stops within 2 seconds and is marked cancelled.
- Given a cancelled batch, when I look at the destination, then files already finished are kept and no partial file remains.

Refs: ARCHITECTURE §5.2, §5.3

### JOB-03 Find the result of a job
Release: 0.1 · Persona: everyone · Status: todo · Depends on: JOB-01

As a user, I open the result of a finished job in one click, so that I can use it right away.

- Given a finished job, when I click "Show in folder", then the file manager opens with the output selected.
- Given a finished job, when I look at it, then I see the output names and sizes, and the size saved for compression jobs ("4.2 MB → 1.1 MB").

Refs: PLAN §5

### JOB-04 Choose where results go
Release: 0.1 · Persona: everyone · Status: todo · Depends on: FND-04, FND-07

As a user, I choose whether results go next to the originals or in a folder of my choice, so that I find them where I expect.

- Given the default setting, when a job finishes, then outputs are next to their originals.
- Given I choose a folder in Settings or on the tool screen, when a job finishes, then outputs are written there, still without overwriting anything.

Refs: PLAN §5 · ARCHITECTURE §5.2

### JOB-05 Understand an error and what to do
Release: 0.1 · Persona: everyone · Status: todo · Depends on: FND-08

As a user, I read errors in plain words with what to do next, so that I can fix the problem myself.

- Given a password-protected PDF, when I try to merge it, then the message says the PDF is protected and suggests removing the password first.
- Given a damaged file, when it fails, then the message names the file and says it seems damaged; technical details are folded under "Details".
- Given a failed job, when I want help, then a "Report this problem" button opens the prefilled report (FEED-04).
- Given any message, when it is shown, then it uses plain words and never the name of an internal tool (no FFmpeg, yt-dlp, qpdf); every engine error code has a translated message, and CI fails on an error code without one.

Refs: PLAN §5 · ARCHITECTURE §5.1

### JOB-06 Process a batch where some files fail
Release: 0.1 · Persona: everyone · Status: todo · Depends on: JOB-01

As a user, I process many files at once and get every good result even if some files fail, so that one bad file does not waste the batch.

- Given 20 photos where 2 are damaged, when the batch ends, then 18 results are written and the 2 failures are listed with their reason.
- Given a failed item, when I click "Retry", then only that item runs again.

Refs: PLAN §2 · ARCHITECTURE §5.3

### JOB-07 See my recent jobs
Release: 0.2 · Persona: everyone · Status: todo · Depends on: JOB-03

As a user, I see the jobs of the last 30 days and open their results, so that I find something I did yesterday.

_Acceptance criteria are written when this version starts._

Refs: ARCHITECTURE §5.3

### JOB-08 Get notified when a long job finishes
Release: 0.2 · Persona: everyone · Status: todo · Depends on: JOB-01

As a user, I get a system notification when a long job finishes while the window is hidden, so that I do not have to watch it.

_Acceptance criteria are written when this version starts._

Refs: PLAN §5

### JOB-09 Free up space used by the app
Release: 0.1 · Persona: everyone · Status: todo · Depends on: FND-07

As a user, I see how much space Socle Tools uses and clear what is not essential, so that I get disk space back without breaking the app or touching my files.

- Given Settings → Storage, when it opens, then I see the space used by temporary files, job history, assistant activity, technical logs and downloaded components, each with its size, and the essential part (the app, bundled tools, settings) shown as not removable.
- Given a category, when I click Clear (or Remove for components), then only that category is deleted and its size updates; a removed component is downloaded again only when a tool needs it.
- Given "Free up space", when I confirm, then every non-essential category is cleared at once and the space recovered is shown.
- Given any of these actions, when it runs, then no file of mine and no result produced by a tool is ever deleted.

Refs: PLAN §5 · ARCHITECTURE §11
