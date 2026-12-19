'use strict'

const fs = require('node:fs')
const path = require('node:path')

// The repository root is one level above this script; the checker is always
// run as `node scripts/check-locales` from the root, but resolving from the
// script's own location keeps it correct no matter the current directory.
const ROOT = path.resolve(__dirname, '..')

// Brand names appear identical in every language, so a literal in the
// interface is not a translation gap. Keep this list short and explained.
const JSX_TEXT_ALLOWLIST = new Set(['Socle Tools', 'Socle'])

const ATTRIBUTE_NAMES = ['aria-label', 'placeholder', 'title', 'alt']

// The locales shipped in the app. A missing folder or main.ftl for any of
// these is an error, so a tree without French no longer passes silently.
const REQUIRED_LOCALES = ['en', 'fr']

// Internal tools are named in licences and logs only, never in a message the
// user reads (AGENTS.md, plain words).
const INTERNAL_TOOL_NAMES = /\b(ffmpeg|ffprobe|yt-dlp|qpdf|deno|pdfium)\b/i

// Where the Rust code that sends error codes to the interface lives.
const RUST_SOURCE_DIRS = ['crates', path.join('app', 'src-tauri', 'src')]

// String constants in Rust that look like a code but are not an error code.
const RUST_CONSTANTS_NOT_CODES = new Set([
  'SOURCE_LANGUAGE',
  'LIBRARIES',
  'BINARIES',
  'THUMBNAIL_NAME',
  'UNTITLED',
  'DENO',
])

function main() {
  const root = process.argv[2] ? path.resolve(process.argv[2]) : ROOT
  const report = check(root)
  printReport(report)
  process.exitCode = report.ok ? 0 : 1
}

function check(root) {
  const report = {
    errors: [],
    warnings: [],
    dynamicKeys: [],
    ok: true,
  }

  const { files: localeFiles, missing } = listLocaleFiles(root)
  for (const locale of missing) {
    report.errors.push(`shipped locale "locales/${locale}/main.ftl" is missing`)
  }

  const parsed = new Map()
  for (const file of localeFiles) {
    parsed.set(file.locale, parseFtl(fs.readFileSync(file.path, 'utf8'), file.locale))
  }

  checkFtl(parsed, report)

  const codes = readErrorCodes(root)
  checkErrorCodes(parsed, codes, report)
  checkRustErrorCodes(root, codes, report)
  checkInternalToolNames(localeFiles, report)

  const keys = scanTranslationKeys(root)
  checkLiteralKeys(keys.literal, parsed.get('en'), report)
  report.dynamicKeys = keys.dynamic

  checkJsxLiterals(root, report)

  report.ok = report.errors.length === 0
  return report
}

// --- Locales -------------------------------------------------------------

function listLocaleFiles(root) {
  const base = path.join(root, 'locales')
  let entries
  try {
    entries = fs.readdirSync(base, { withFileTypes: true })
  } catch {
    return { files: [], missing: [...REQUIRED_LOCALES] }
  }
  const dirs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)

  const files = []
  const missing = []
  for (const locale of REQUIRED_LOCALES) {
    const main = path.join(base, locale, 'main.ftl')
    if (!dirs.includes(locale) || !fs.existsSync(main)) {
      missing.push(locale)
    } else {
      files.push({ locale, path: main })
    }
  }
  for (const locale of dirs) {
    if (REQUIRED_LOCALES.includes(locale)) continue
    const main = path.join(base, locale, 'main.ftl')
    if (fs.existsSync(main)) files.push({ locale, path: main })
  }
  return { files, missing }
}

// Parses one .ftl file into a set of message keys with their line numbers.
// A message is `id = value`; the value may continue on indented lines and
// across blank lines, and ends at the next non-indented, non-blank line.
function parseFtl(source, label) {
  const lines = source.split(/\r?\n/)
  const keys = new Map()
  const duplicates = []
  const malformed = []

  let i = 0
  while (i < lines.length) {
    const line = lines[i]

    if (line.trim() === '' || /^\s*#/.test(line)) {
      i += 1
      continue
    }

    if (/^\s/.test(line)) {
      malformed.push(`${label} line ${i + 1}: text is indented without a message above it`)
      i += 1
      continue
    }

    const match = /^([a-zA-Z][\w-]*)\s*=\s*(.*)$/.exec(line)
    if (!match) {
      malformed.push(`${label} line ${i + 1}: expected "key = value", got "${line.trim()}"`)
      i += 1
      continue
    }

    const id = match[1]
    let body = match[2]

    let j = i + 1
    while (j < lines.length) {
      const next = lines[j]
      if (next.trim() === '' || /^\s/.test(next)) {
        body += `\n${next}`
        j += 1
      } else {
        break
      }
    }

    if (keys.has(id)) {
      duplicates.push(`${label} line ${i + 1}: duplicate key "${id}" (first seen on line ${keys.get(id)})`)
    } else {
      keys.set(id, i + 1)
    }

    if (body.trim() === '') {
      malformed.push(`${label} line ${i + 1}: key "${id}" has no value`)
    } else if (!bracesBalanced(body)) {
      malformed.push(`${label} line ${i + 1}: key "${id}" has unbalanced braces`)
    }

    i = j
  }

  return { keys, duplicates, malformed, label }
}

function bracesBalanced(text) {
  let depth = 0
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1
    if (text[i] === '}') depth -= 1
    if (depth < 0) return false
  }
  return depth === 0
}

// --- Cross-locale and structural checks ----------------------------------

function checkFtl(parsed, report) {
  for (const { duplicates, malformed, label } of parsed.values()) {
    for (const message of malformed) report.errors.push(message)
    for (const message of duplicates) report.errors.push(message)
  }

  const english = parsed.get('en')
  if (!english) {
    return
  }

  for (const [locale, { keys, label }] of parsed) {
    if (locale === 'en') continue
    for (const key of keys.keys()) {
      if (!english.keys.has(key)) {
        report.errors.push(`${label}: key "${key}" is missing from English`)
      }
    }
    for (const key of english.keys.keys()) {
      if (!keys.has(key)) {
        report.warnings.push(`${label}: key "${key}" is missing (falls back to English)`)
      }
    }
  }
}

// --- Error codes ---------------------------------------------------------

function readErrorCodes(root) {
  const file = path.join(root, 'app', 'ui', 'src', 'lib', 'errors.ts')
  let source
  try {
    source = fs.readFileSync(file, 'utf8')
  } catch {
    return []
  }
  const block = /ERROR_CODES\s*=\s*\[([\s\S]*?)\]/.exec(source)
  if (!block) return []
  return [...block[1].matchAll(/['"]([^'"]+)['"]/g)].map((match) => match[1])
}

function checkErrorCodes(parsed, codes, report) {
  const english = parsed.get('en')
  if (!english) return

  for (const code of codes) {
    const key = `error-${code}`
    for (const [locale, { keys, label }] of parsed) {
      if (!keys.has(key)) {
        report.errors.push(`${label}: code "${code}" has no "${key}" message`)
      }
    }
  }

  for (const [locale, { keys, label }] of parsed) {
    for (const key of keys.keys()) {
      if (key.startsWith('error-') && key !== 'error-unknown') {
        const code = key.slice('error-'.length)
        if (!codes.includes(code)) {
          report.errors.push(`${label}: key "${key}" has no code in ERROR_CODES`)
        }
      }
    }
  }
}

// Every code the Rust code can send must be in ERROR_CODES, so that it has a
// message in every locale. Codes are written three ways: a string constant, an
// OpError built from a literal, and an arm of a `code()` method.
function readRustErrorCodes(root) {
  const found = []
  for (const dir of RUST_SOURCE_DIRS) {
    for (const file of listRustFiles(path.join(root, dir))) {
      const source = fs.readFileSync(file, 'utf8')
      for (const match of source.matchAll(/const ([A-Z_]+): &str = "([a-z]+(?:-[a-z]+)*)";/g)) {
        if (!RUST_CONSTANTS_NOT_CODES.has(match[1])) found.push({ code: match[2], file })
      }
      for (const match of source.matchAll(/OpError::new\("([a-z]+(?:-[a-z]+)*)"\)/g)) {
        found.push({ code: match[1], file })
      }
      for (const block of codeBlocks(source)) {
        for (const match of block.matchAll(/=> "([a-z]+(?:-[a-z]+)*)"/g)) {
          found.push({ code: match[1], file })
        }
      }
    }
  }
  return found
}

// The bodies of `fn code(...)` methods and of `let code = match ...` blocks,
// where error codes are chosen by a match.
function codeBlocks(source) {
  const blocks = []
  for (const start of source.matchAll(/fn code\(|let code = match /g)) {
    const open = source.indexOf('{', start.index)
    if (open === -1) continue
    let depth = 0
    for (let i = open; i < source.length; i += 1) {
      if (source[i] === '{') depth += 1
      if (source[i] === '}') depth -= 1
      if (depth === 0) {
        blocks.push(source.slice(open, i + 1))
        break
      }
    }
  }
  return blocks
}

// Integration tests under `tests/` and build output are not app code.
function listRustFiles(dir) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
  const files = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name !== 'target' && entry.name !== 'tests') files.push(...listRustFiles(full))
    } else if (entry.name.endsWith('.rs')) {
      files.push(full)
    }
  }
  return files
}

function checkRustErrorCodes(root, codes, report) {
  for (const { code, file } of readRustErrorCodes(root)) {
    if (!codes.includes(code)) {
      report.errors.push(`${relative(root, file)}: error code "${code}" is not in ERROR_CODES`)
    }
  }
}

function checkInternalToolNames(localeFiles, report) {
  for (const file of localeFiles) {
    const lines = fs.readFileSync(file.path, 'utf8').split(/\r?\n/)
    lines.forEach((line, index) => {
      if (/^\s*#/.test(line)) return
      const match = INTERNAL_TOOL_NAMES.exec(line)
      if (match) {
        report.errors.push(
          `locales/${file.locale}/main.ftl line ${index + 1}: names the internal tool "${match[1]}"`,
        )
      }
    })
  }
}

// --- t('key') usage ------------------------------------------------------

function scanTranslationKeys(root) {
  const literal = []
  const dynamic = []
  for (const file of listSourceFiles(root, ['.ts', '.tsx'])) {
    const source = fs.readFileSync(file, 'utf8')
    for (const call of findTCalls(source)) {
      const entry = { file: relative(root, file), line: lineAt(source, call.open) }
      if (call.literal) {
        literal.push({ ...entry, key: call.literal })
      } else {
        dynamic.push({ ...entry, arg: call.arg })
      }
    }
  }
  return { literal, dynamic }
}

function checkLiteralKeys(literal, english, report) {
  if (!english) return
  for (const { key, file, line } of literal) {
    if (!english.keys.has(key)) {
      report.errors.push(`${file}:${line}: t("${key}") is not defined in English`)
    }
  }
}

// Finds every `t(` call and classifies its first argument as a literal
// string key or a dynamic expression. A call whose first argument is a
// quoted string is a lookup and is always checked, even when it sits in the
// true branch of a ternary. Method and type declarations such as
// `t(id, args) {` have an identifier first argument and are skipped by the
// declaration check below.
function findTCalls(source) {
  const calls = []
  let index = 0
  while (index < source.length) {
    const open = source.indexOf('t(', index)
    if (open === -1) break

    if (open > 0 && /[A-Za-z0-9_$]/.test(source[open - 1])) {
      index = open + 1
      continue
    }

    let arg = open + 2
    while (arg < source.length && /\s/.test(source[arg])) arg += 1
    const quote = source[arg]
    if (quote === "'" || quote === '"') {
      const end = skipString(source, arg)
      calls.push({ open, literal: source.slice(arg + 1, end - 1) })
      index = end
      continue
    }

    const close = findCloseParen(source, open + 1)
    if (close === -1) {
      index = open + 1
      continue
    }

    let after = close + 1
    while (after < source.length && /\s/.test(source[after])) after += 1
    if (source[after] === '{' || source[after] === ':') {
      index = close + 1
      continue
    }

    calls.push({ open, literal: null, arg: collapse(source.slice(arg, close)) })
    index = close + 1
  }
  return calls
}

function findCloseParen(source, openIndex) {
  let depth = 0
  let i = openIndex
  while (i < source.length) {
    const char = source[i]
    if (char === "'" || char === '"' || char === '`') {
      i = skipString(source, i)
      continue
    }
    if (char === '(') depth += 1
    if (char === ')') {
      depth -= 1
      if (depth === 0) return i
    }
    i += 1
  }
  return -1
}

function skipString(source, start) {
  const quote = source[start]
  let i = start + 1
  while (i < source.length) {
    if (source[i] === '\\') {
      i += 2
      continue
    }
    if (source[i] === quote) return i + 1
    i += 1
  }
  return source.length
}

// --- User-visible literals in the interface ------------------------------

function checkJsxLiterals(root, report) {
  for (const file of listSourceFiles(root, ['.tsx'])) {
    const source = fs.readFileSync(file, 'utf8')
    const label = relative(root, file)

    for (const { name, value, line } of literalAttributes(source)) {
      if (looksUserVisible(value) && !JSX_TEXT_ALLOWLIST.has(value.trim())) {
        report.errors.push(`${label}:${line}: literal ${name}="${value}" should be a translated message`)
      }
    }

    for (const { text, line } of jsxTextNodes(source)) {
      const trimmed = text.trim()
      if (looksUserVisible(trimmed) && !JSX_TEXT_ALLOWLIST.has(trimmed)) {
        report.errors.push(`${label}:${line}: literal JSX text "${trimmed}" should be a translated message`)
      }
    }
  }
}

function literalAttributes(source) {
  const findings = []
  const pattern = new RegExp(`\\b(${ATTRIBUTE_NAMES.join('|')})=["']([^"']*)["']`, 'g')
  const lines = source.split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    for (const match of lines[i].matchAll(pattern)) {
      findings.push({ name: match[1], value: match[2], line: i + 1 })
    }
  }
  return findings
}

// Matches literal text sitting directly between two tags, such as
// `<span>Hello</span>`. This is a guard, not a proof: text split across lines
// or mixed with an expression (like `{count} files`) is not caught, and runs
// that read like code (comparisons, arrows, calls) are skipped.
function jsxTextNodes(source) {
  const findings = []
  const pattern = /(^|[^=<>])>([^<>\n]+)</g
  const lines = source.split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    for (const match of lines[i].matchAll(pattern)) {
      if (looksLikeText(match[2])) {
        findings.push({ text: match[2], line: i + 1 })
      }
    }
  }
  return findings
}

function looksLikeText(text) {
  return !/[{}]/.test(text) && !text.includes('&&') && !text.includes('||')
}

function looksUserVisible(value) {
  return /[A-Za-z]/.test(value)
}

// --- Helpers -------------------------------------------------------------

function listSourceFiles(root, extensions) {
  const base = path.join(root, 'app', 'ui', 'src')
  const files = []
  walk(base, files, extensions)
  return files
}

function walk(dir, out, extensions) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'test') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(full, out, extensions)
    } else if (extensions.includes(path.extname(entry.name)) && !isTestFile(entry.name)) {
      out.push(full)
    }
  }
}

// The checker guards the shipped interface; test files assert on it rather
// than render it, and their type generics and string literals would trip the
// narrow JSX heuristic.
function isTestFile(name) {
  return /\.(test|spec)\.[jt]sx?$/.test(name)
}

function relative(root, file) {
  return path.relative(root, file).split(path.sep).join('/')
}

function lineAt(source, position) {
  return source.slice(0, position).split('\n').length
}

function collapse(text) {
  return text.replace(/\s+/g, ' ').trim().slice(0, 60)
}

function printReport(report) {
  const { errors, warnings, dynamicKeys } = report

  if (dynamicKeys.length > 0) {
    console.log('Dynamic keys (skipped, please review):')
    for (const { file, line, arg } of dynamicKeys) {
      console.log(`  ${file}:${line}: t(${arg})`)
    }
    console.log('')
  }

  if (warnings.length > 0) {
    console.log('Warnings:')
    for (const message of warnings) console.log(`  - ${message}`)
    console.log('')
  }

  if (errors.length > 0) {
    console.log('Errors:')
    for (const message of errors) console.log(`  - ${message}`)
    console.log('')
  }

  const total = errors.length + warnings.length
  if (total === 0) {
    console.log('Translations are clean.')
  } else {
    console.log(
      `${errors.length} error${errors.length === 1 ? '' : 's'}, ` +
        `${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`,
    )
  }
}

module.exports = { check, parseFtl, readErrorCodes, findTCalls, jsxTextNodes, literalAttributes }

if (require.main === module) {
  main()
}
