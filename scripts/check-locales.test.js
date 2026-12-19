'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { check } = require('./check-locales.js')

const CHECKER = path.join(__dirname, 'check-locales.js')

// Builds a minimal repository under a fresh temporary directory and returns
// its root. Any missing part (app/ui/src, errors.ts) is simply not checked.
function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-locales-'))
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content)
  }
  return root
}

function withCleanup(t, root) {
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
}

function errorsTs(codes) {
  const entries = codes.map((code) => `  '${code}',`).join('\n')
  return `export const ERROR_CODES = [\n${entries}\n] as const\n`
}

test('fails when a key is missing from English', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\nnav-home = Home\n',
    'locales/fr/main.ftl': 'hello = Bonjour\nnav-home = Accueil\nnav-extra = En plus\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('nav-extra') && m.includes('missing from English')))
})

test('key present in English and missing in French is reported without failing', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\nnav-home = Home\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, true)
  assert.equal(report.errors.length, 0)
  assert.ok(report.warnings.some((m) => m.includes('nav-home') && m.includes('missing')))
})

test('fails on a duplicate key', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hi\nhello = Hello\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('duplicate key "hello"')))
})

test('fails on a malformed message', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello { $name\n',
    'locales/fr/main.ftl': 'hello = Bonjour { $name }\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('unbalanced braces')))
})

test('fails when an error code has no message in either locale', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\nerror-unknown = Something went wrong.\n',
    'locales/fr/main.ftl': 'hello = Bonjour\nerror-unknown = Un problème est survenu.\n',
    'app/ui/src/lib/errors.ts': errorsTs(['disk-full']),
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('disk-full') && m.includes('error-disk-full')))
})

test('fails when an error message has no code', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\nerror-disk-full = Disk is full.\nerror-extra = Orphan.\n',
    'locales/fr/main.ftl': 'hello = Bonjour\nerror-disk-full = Disque plein.\n',
    'app/ui/src/lib/errors.ts': errorsTs(['disk-full']),
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('error-extra') && m.includes('no code in ERROR_CODES')))
})

test('allows error-unknown with no code', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\nerror-unknown = Something went wrong.\n',
    'locales/fr/main.ftl': 'hello = Bonjour\nerror-unknown = Un problème est survenu.\n',
    'app/ui/src/lib/errors.ts': errorsTs([]),
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, true)
  assert.equal(report.errors.length, 0)
})

test('fails when t() names a key missing from English', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
    'app/ui/src/components/greeting.tsx':
      'export function Greeting() {\n  return <p>{t("not-there")}</p>\n}\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('not-there') && m.includes('not defined in English')))
})

test('user-visible string outside locales fails the check: literal JSX text', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
    'app/ui/src/components/banner.tsx': 'export function Banner() {\n  return <span>Hello world</span>\n}\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('Hello world') && m.includes('literal JSX text')))
})

test('user-visible string outside locales fails the check: label attribute', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
    'app/ui/src/components/search.tsx':
      'export function Search() {\n  return <input aria-label="Search" />\n}\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('aria-label') && m.includes('Search')))
})

test('fails on a message with no value', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\nempty =\n',
    'locales/fr/main.ftl': 'hello = Bonjour\nempty = Vide\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('empty') && m.includes('has no value')))
})

test('fails when a shipped locale is missing', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('fr') && m.includes('is missing')))
})

test('the CLI exits non-zero on a failing tree', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hi\nhello = Hello\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
  })
  withCleanup(t, root)

  const result = spawnSync(process.execPath, [CHECKER, root], { encoding: 'utf8' })
  assert.notEqual(result.status, 0)
})

test('the CLI exits zero on a clean tree', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
  })
  withCleanup(t, root)

  const result = spawnSync(process.execPath, [CHECKER, root], { encoding: 'utf8' })
  assert.equal(result.status, 0)
})

test('fails on an unclosed placeable preceded by a backslash', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'open = Open \\{ $name\nok = OK\n',
    'locales/fr/main.ftl': 'open = Ouvrir\nok = OK\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('unbalanced braces')))
})

test('accepts a literal backslash before a placeable', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'where = C:\\{ $path }\n',
    'locales/fr/main.ftl': 'where = C:\\{ $path }\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, true)
  assert.equal(report.errors.length, 0)
})

test('fails on literal JSX text containing parentheses or a semicolon', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'ok = OK\n',
    'locales/fr/main.ftl': 'ok = OK\n',
    'app/ui/src/components/pages.tsx':
      'export function Pages() {\n  return <p>Pages (all)</p>\n}\nexport function Save() {\n  return <p>Save; then close</p>\n}\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.ok(report.errors.some((m) => m.includes('Pages (all)')))
  assert.ok(report.errors.some((m) => m.includes('Save; then close')))
})

test('checks a literal t() key in the true branch of a ternary', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\nb = B\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
    'app/ui/src/components/choice.tsx':
      'export function Choice() {\n  return <span>{cond ? t("not-there") : t("b")}</span>\n}\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  assert.ok(report.errors.some((m) => m.includes('not-there') && m.includes('not defined in English')))
})

test('does not report comparison operators as JSX text', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
    'app/ui/src/components/choice.tsx':
      'export function Choice() {\n  const ok = a > 0 && b < 10\n  return <span>{t("hello")}</span>\n}\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, true)
  assert.ok(!report.errors.some((m) => m.includes('literal JSX text')))
})

test('key present in English and missing in French is printed by the CLI, which still passes', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'hello = Hello\nnav-home = Home\n',
    'locales/fr/main.ftl': 'hello = Bonjour\n',
  })
  withCleanup(t, root)

  const result = spawnSync(process.execPath, [CHECKER, root], { encoding: 'utf8' })
  assert.equal(result.status, 0)
  assert.match(result.stdout, /fr: key "nav-home" is missing \(falls back to English\)/)
})

test('JOB-05 criterion 4: fails on an error code sent by Rust that has no message', (t) => {
  const root = fixture({
    'locales/en/main.ftl': 'error-disk-full = The disk is full.\n',
    'locales/fr/main.ftl': 'error-disk-full = Le disque est plein.\n',
    'app/ui/src/lib/errors.ts': errorsTs(['disk-full']),
    'crates/engine/src/output.rs':
      'pub const DISK_FULL: &str = "disk-full";\nconst SOURCE_LANGUAGE: &str = "en";\n',
    'crates/engine/src/pdf.rs':
      'fn run() -> Result<(), OpError> {\n    Err(OpError::new("pdf-encrypted"))\n}\n',
    'crates/store/src/settings.rs': [
      'impl SettingsError {',
      '    pub fn code(&self) -> &str {',
      '        match self {',
      '            Self::NewerVersion(_) => "settings-newer-version",',
      '        }',
      '    }',
      '}',
      'impl Tool {',
      '    pub fn binary(self) -> &str {',
      '        match self {',
      '            Self::Qpdf => "qpdf",',
      '        }',
      '    }',
      '}',
      '',
    ].join('\n'),
    'crates/engine/tests/queue.rs': 'OpError::new("only-in-a-test")\n',
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  const unknown = report.errors.filter((m) => m.includes('is not in ERROR_CODES'))
  assert.equal(unknown.length, 2)
  assert.ok(unknown.some((m) => m.includes('"pdf-encrypted"')))
  assert.ok(unknown.some((m) => m.includes('"settings-newer-version"')))
})

test('JOB-05 criterion 4: fails when a message names an internal tool', (t) => {
  const root = fixture({
    'locales/en/main.ftl': '# FFmpeg is fine in a comment.\nerror-tool-missing = FFmpeg is missing.\n',
    'locales/fr/main.ftl': 'error-tool-missing = Une partie de l’app manque.\n',
    'app/ui/src/lib/errors.ts': errorsTs(['tool-missing']),
  })
  withCleanup(t, root)

  const report = check(root)
  assert.equal(report.ok, false)
  const named = report.errors.filter((m) => m.includes('names the internal tool'))
  assert.deepEqual(named, ['locales/en/main.ftl line 2: names the internal tool "FFmpeg"'])
})
