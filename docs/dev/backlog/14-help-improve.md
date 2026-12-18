# Help improve Socle Tools

Personas: everyone, contributor  
Goal: the project learns what people use, need and struggle with, without spying on anyone, and the community can help.

| ID | Story | Release |
| --- | --- | --- |
| FEED-01 | Share anonymous usage statistics if I want | 0.6 |
| FEED-02 | Suggest a feature | 0.6 |
| FEED-03 | Translate Socle Tools on Weblate | 0.6 |
| FEED-04 | Report a problem | 0.1 |
| FEED-05 | Report a problem without a GitHub account | 0.1 |

---

### FEED-01 Share anonymous usage statistics if I want
Release: 0.6 · Persona: everyone · Status: todo · Depends on: FND-07

As a user, I choose at first launch whether to share anonymous statistics (feature, system, version only) and change it anytime, so that I help without giving anything personal.

_Acceptance criteria are written when this version starts._

Refs: PLAN §10

### FEED-02 Suggest a feature
Release: 0.6 · Persona: everyone · Status: todo · Depends on: —

As a user, I click "Suggest a feature" and reach GitHub Discussions, so that I ask for what I need and vote for others' ideas.

_Acceptance criteria are written when this version starts._

Refs: PLAN §10

### FEED-03 Translate Socle Tools on Weblate
Release: 0.6 · Persona: contributor · Status: todo · Depends on: FND-08

As a translator, I translate or review a language on Weblate and my work arrives as a pull request, so that I help without coding.

_Acceptance criteria are written when this version starts._

Refs: PLAN §8 · ARCHITECTURE §13

### FEED-04 Report a problem
Release: 0.1 · Persona: everyone · Status: done · Depends on: JOB-05, FND-10, DIST-01

As a user, I report a problem from the app in a few clicks, so that it becomes a ticket the project can fix in a next version.

- Given Settings → About, the command palette or the details of an error, when I click "Report a problem", then the browser opens a new GitHub issue from the project's template, filled with the app version, the system and, from an error, its error code.
- Given the prefilled issue, when I read it, then it contains no file name, path or file content; nothing is sent before I submit it myself.
- Given "Copy diagnostic info", when I click it, then the recent technical logs are copied for me to paste if I choose; the logs never contain file contents (FND-10).
- Given the repository, when the release is prepared, then it has a "Bug report" issue template matching the prefilled fields.

Refs: PLAN §5, §10 · ARCHITECTURE §11

### FEED-05 Report a problem without a GitHub account
Release: 0.1 · Persona: everyone · Status: done · Depends on: FEED-04

As a user without a GitHub account, I report a problem by email, so that I can still help without signing up anywhere.

- Given Settings → About or the details of an unexpected error, when "Report a problem" is shown, then a link under it reads "No GitHub account? Send by email".
- Given that link, when I click it, then my email app opens a new message to the project's support address, with a subject naming the app and its version, and a body with the version, the system and, from an error, its error code: the same fields as the GitHub issue.
- Given the prefilled email, when I read it, then it contains no file name, path or file content, and nothing is sent until I send it myself; the app makes no network call.
- Given the support address `socle@heyramzy.com`, when the app or the README needs it, then it is defined once and imported; it stays active even if Socle moves to its own domain, since installed versions keep it.

Refs: PLAN §5 · prototype: About
