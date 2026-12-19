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
| JOB-10 | One simple queue for every tool | 0.1 |
| JOB-11 | Skip the files a tool cannot process and retry only those | 0.1 |
| JOB-12 | Remove finished jobs from the queue | 0.1 |
| JOB-13 | Open results saved in several folders | 0.1 |
| JOB-14 | Read the queue at a glance | 0.1 |
| JOB-15 | Start more work while a job runs | 0.1 |

---

### JOB-01 Follow my jobs in the queue
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-03, FND-06

As a user, I see every running and waiting job with its progress, so that I know what is happening and can keep working.

- Given I start a job, when it runs, then the queue shows its tool, files, progress and time left (or "working" when unknown).
- Given a job is running, when I open another tool and start another job, then both appear in the queue and the interface stays responsive.
- Given jobs started by an AI assistant, when they run, then they appear in the same queue with an "Assistant" label.

Refs: PLAN §5 · ARCHITECTURE §5.3

AI assistant parts are not in any release (later).

Changed by JOB-10 (one list in two sections).

### JOB-02 Cancel a job
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-01

As a user, I cancel a job that I started by mistake or that takes too long, so that I stay in control.

- Given a running job, when I click Cancel, then it stops within 2 seconds and is marked cancelled.
- Given a cancelled batch, when I look at the destination, then files already finished are kept and no partial file remains.

Refs: ARCHITECTURE §5.2, §5.3

### JOB-03 Find the result of a job
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-01

As a user, I open the result of a finished job in one click, so that I can use it right away.

- Given a finished job, when I click "Show in folder", then the file manager opens with the output selected.
- Given a finished job, when I look at it, then I see the output names and sizes, and the size saved for compression jobs ("4.2 MB → 1.1 MB").

Refs: PLAN §5

Changed by JOB-13 (results in several folders).

### JOB-04 Choose where results go
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-04, FND-07

As a user, I choose whether results go next to the originals or in a folder of my choice, so that I find them where I expect.

- Given the default setting, when a job finishes, then outputs are next to their originals.
- Given I choose a folder in Settings or on the tool screen, when a job finishes, then outputs are written there, still without overwriting anything.

Refs: PLAN §5 · ARCHITECTURE §5.2

### JOB-05 Understand an error and what to do
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-08

As a user, I read errors in plain words with what to do next, so that I can fix the problem myself.

- Given a password-protected PDF, when I try to merge it, then the message says the PDF is protected and suggests removing the password first.
- Given a damaged file, when it fails, then the message names the file and says it seems damaged; technical details are folded under "Details".
- Given a job that failed with an unexpected error (no known error code, a crash, a missing part of the app), when I want help, then a "Report this problem" button opens the prefilled report (FEED-04); a known error shows what to do and Retry, without that button.
- Given any message, when it is shown, then it uses plain words and never the name of an internal tool (no FFmpeg, yt-dlp, qpdf); every engine error code has a translated message, and CI fails on an error code without one.

Refs: PLAN §5 · ARCHITECTURE §5.1

### JOB-06 Process a batch where some files fail
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-01

As a user, I process many files at once and get every good result even if some files fail, so that one bad file does not waste the batch.

- Given 20 photos where 2 are damaged, when the batch ends, then 18 results are written and the 2 failures are listed with their reason.
- Given a failed item, when I click "Retry", then only that item runs again.

Refs: PLAN §2 · ARCHITECTURE §5.3

Changed by JOB-11 (skipped files, Retry only those as a new job).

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
Release: 0.1 · Persona: everyone · Status: done · Depends on: FND-07

As a user, I see how much space Socle Tools uses and clear what is not essential, so that I get disk space back without breaking the app or touching my files.

- Given Settings → Storage, when it opens, then I see the space used by temporary files, job history, assistant activity, technical logs and downloaded components, each with its size, and the essential part (the app, bundled tools, settings) shown as not removable.
- Given a category, when I click Clear (or Remove for components), then only that category is deleted and its size updates; a removed component is downloaded again only when a tool needs it.
- Given "Free up space", when I confirm, then every non-essential category is cleared at once and the space recovered is shown.
- Given any of these actions, when it runs, then no file of mine and no result produced by a tool is ever deleted.

Refs: PLAN §5 · ARCHITECTURE §11

AI assistant parts are not in any release (later).

Changed by START-12 (Clear on every row).

### JOB-10 One simple queue for every tool
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-01, JOB-03, JOB-06

As a user, I see every job in one plain list, the same for every tool, so that I understand at a glance what runs, what is done and what needs me.

- Given the queue, when it shows jobs, then there are two sections, In progress then Finished, and one row per job: the tool with its format ("Convert images to JPG"), the first file and "and N more", the state and one action (Cancel, Show in folder or Retry); two formats are two jobs.
- Given a long file name, when it is shown, then it stays on one line, is cut in the middle with its extension kept, and shows in full on hover.
- Given a job's state, when it is shown, then Done is plain text and only problems and the size gained are coloured; a second line on the right appears only for the progress, skipped files or a size gain ("24.6 MB → 9.5 MB −61%"); a failure explains itself under the row (JOB-14).
- Given finished jobs, when they are listed, then failed jobs come first, then jobs done with skipped files ("1 of 8 skipped"), then done ones.
- Given a job of several files, when I click its row or "and N more", then it opens: up to 5 files with their kind (photo, video, PDF, audio); beyond that, problem and running files first and the rest summed up by state.
- Given jobs started by an assistant, when they are listed, then they use the same rows with the Assistant label.

Refs: PLAN §5 · ARCHITECTURE §5.3 · prototype: Queue

AI assistant parts are not in any release (later).

### JOB-11 Skip the files a tool cannot process and retry only those
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-06, JOB-10

As a user, I get every result a batch can give and retry only the files that were skipped, so that one bad file does not cost me the batch.

- Given a tool that makes one result per file, when a file cannot be processed, then it is skipped and the job goes on; the job ends done with "N of M skipped".
- Given a tool that combines files (Merge PDFs, Images to PDF), when one file cannot be used, then the job fails with the reason.
- Given a job with skipped files, when I click Retry, then only those files run again, as a new job.

Refs: PLAN §2 · ARCHITECTURE §5.3 · prototype: Queue

### JOB-12 Remove finished jobs from the queue
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-10

As a user, I remove finished jobs I no longer need, so that the queue stays short.

- Given a finished job, when I hover or focus its row, then a × removes it from the queue.
- Given "Clear finished", when I click it, then every finished job is removed at once.
- Given either action, when it runs, then no result file is touched.

Refs: PLAN §5 · ARCHITECTURE §5.3 · prototype: Queue

### JOB-13 Open results saved in several folders
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-03, JOB-10

As a user, I open the folder of my results even when they went to several places, so that I find each one.

- Given a finished job, when I hover Show in folder, then the path where results were saved shows.
- Given results in several folders, when the job is finished, then the action reads "Show folders" and opens a menu of those folders; choosing one opens it.

Refs: PLAN §5 · prototype: Queue

### JOB-14 Read the queue at a glance
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-10, JOB-05

As a user, I see at once what runs, what is done and what needs me, in any language, so that the queue is calm and easy to read.

- Given any job, when it is listed, then the tool name is the largest text, the source file sits under it, and the state and action sit in columns aligned from row to row, sized by their content, so that no label overlaps another in French or German.
- Given a job's state, when it is shown, then it has an icon: Done in normal text with a green check, Failed in red, Waiting and Cancelled in grey; green is used only for the check and the size gained, and a running job has its tile and bar in Pine.
- Given a failed job, when it is shown, then its message sits in a short alert under the row with Retry and Details together, and "Report this problem" only for an unexpected error (JOB-05).
- Given a finished job that produced files, when it is shown, then at most 3 are listed under it, then "and N more".

Refs: PLAN §5 · prototype: Queue

### JOB-15 Start more work while a job runs
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-10, DL-08

As a user, I start another job in the same tool while the first one runs, and every tool page starts empty when I come back, so that the queue is the one place that follows running work.

- Given a job running, when I look at its tool, then the file picker, the options and the main button are usable; the main button is disabled only while the job is being handed to the queue.
- Given I start a job, when it is queued, then the files (or the link on Download media) are cleared, the options stay as I chose them, and the job's progress shows under the button with Cancel.
- Given a job running, when I start another one in the same tool, then the page shows the new job and the first one keeps running in the queue.
- Given I leave any tool, when I come back, then the page is empty, even while its job runs; the job is in the queue.

Refs: PLAN §5 · prototype: tool screens, Download media
