# Add features with modules

Personas: everyone  
Goal: heavy features install only when someone needs them, safely, without blocking work.

| ID | Story | Release |
| --- | --- | --- |
| MOD-01 | Install a module when I open its feature | 0.5 |
| MOD-02 | Keep working while a module installs | 0.5 |
| MOD-03 | Manage and remove modules | 0.5 |
| MOD-04 | Import a module from a USB key | 0.5 |
| MOD-05 | Load only verified modules | 0.5 |

---

### MOD-01 Install a module when I open its feature
Release: 0.5 · Persona: everyone · Status: todo · Depends on: UPD-04

As a user, I open a feature that needs a module and install it after seeing its size, so that I only download what I use.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4 Modules · ARCHITECTURE §10.4

### MOD-02 Keep working while a module installs
Release: 0.5 · Persona: everyone · Status: todo · Depends on: MOD-01

As a user, I reduce the install and keep working, and a notification tells me when the module is ready, so that I do not wait.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4 Modules

### MOD-03 Manage and remove modules
Release: 0.5 · Persona: everyone · Status: todo · Depends on: MOD-01

As a user, I see installed modules with their size and remove one, so that I free space.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4 Modules

### MOD-04 Import a module from a USB key
Release: 0.5 · Persona: everyone · Status: todo · Depends on: MOD-01

As a user with no good connection, I import a module file from a USB key, so that I get the feature offline.

_Acceptance criteria are written when this version starts._

Refs: PLAN §4 Modules · ARCHITECTURE §10.2

### MOD-05 Load only verified modules
Release: 0.5 · Persona: everyone · Status: todo · Depends on: MOD-01

As a user, I am protected by fingerprint checks at install and at every load, so that a changed or fake module never runs.

_Acceptance criteria are written when this version starts._

Refs: PLAN §7 · ARCHITECTURE §10.4
