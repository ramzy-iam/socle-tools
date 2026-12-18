'use strict'

const path = require('node:path')
const { spawn, spawnSync } = require('node:child_process')

const ROOT = path.resolve(__dirname, '..')

// pnpm and prettier are .cmd shims on Windows, which CreateProcess cannot run
// without a shell. Both are run through node instead, with an argument array and
// no shell, so the same code works on every platform.
const prettierManifest = require('prettier/package.json')
const PRETTIER_BIN = path.join(path.dirname(require.resolve('prettier/package.json')), prettierManifest.bin)

const SCRIPT_TEST_FILES = [
  'scripts/check-locales.test.js',
  'scripts/check-licenses.test.js',
  'scripts/check.test.js',
  'scripts/third-party-licenses.test.js',
  'scripts/fetch-deps.test.js',
  'scripts/update-sidecar-manifest.test.js',
  'scripts/component-manifest.test.js',
  'scripts/updater-manifest.test.js',
]

const GROUPS = [
  {
    name: 'rust',
    paths: ['crates/', 'app/src-tauri/', 'Cargo.toml', 'Cargo.lock', 'deny.toml'],
    steps: [
      { command: 'cargo', args: ['fmt', '--all', '--check'] },
      { command: 'cargo', args: ['clippy', '--workspace', '--all-targets', '--', '-D', 'warnings'] },
      { command: 'cargo', args: ['test', '--workspace'] },
    ],
  },
  {
    name: 'ui',
    paths: ['app/ui/', 'locales/'],
    steps: [
      { command: 'prettier', args: ['--check', '.'] },
      { command: 'pnpm', args: ['--filter', 'socle-tools-ui', 'typecheck'] },
      { command: 'pnpm', args: ['--filter', 'socle-tools-ui', 'lint'] },
      { command: 'pnpm', args: ['--filter', 'socle-tools-ui', 'test'] },
    ],
  },
  {
    name: 'scripts',
    paths: ['scripts/', 'locales/', 'deps/', 'Cargo.lock', 'package.json', 'pnpm-lock.yaml'],
    steps: [
      { command: 'node', args: ['--test', ...SCRIPT_TEST_FILES] },
      { command: 'node', args: ['scripts/check-locales.js'] },
      { command: 'node', args: ['scripts/check-licenses.js'] },
    ],
  },
]

// Keep colours when the output goes to a terminal, even though the children
// write into a pipe.
const COLOR_ENV = process.stdout.isTTY ? { FORCE_COLOR: '1', CARGO_TERM_COLOR: 'always' } : {}

// By default only the start and end of each step are printed, and the full
// output of a step is shown only if it fails. --verbose streams every line.
const VERBOSE = process.argv.includes('--verbose')

// The ref --changed compares against: --base <ref> or --base=<ref> on the
// command line, otherwise the CHECK_BASE environment variable, otherwise
// origin/dev. Passing --base on its own also turns on --changed.
function baseRef(argv = process.argv.slice(2)) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--base=')) return argv[i].slice('--base='.length)
    if (argv[i] === '--base') {
      if (!argv[i + 1] || argv[i + 1].startsWith('--'))
        throw new Error('--base needs a ref, e.g. --base origin/main')
      return argv[i + 1]
    }
  }
  return process.env.CHECK_BASE || 'origin/dev'
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv.includes('--changed') || argv.some((arg) => arg === '--base' || arg.startsWith('--base='))) {
    const base = baseRef(argv)
    const paths = changedPaths(base)
    const names = reportSelection(paths, base)
    if (names.length === 0) return
    await runAndReport(GROUPS.filter((group) => names.includes(group.name)))
  } else {
    await runAndReport(GROUPS)
  }
}

// Runs the groups, printing each step's start and result as it happens (and
// every output line too with --verbose), prefixed with its group name. scripts runs alongside rust;
// ui starts as soon as rust is done
// (not before, because running its Vitest suite at the same time as cargo made
// a worker time out on this machine). At the end, a summary per group, and the
// full output of any step that failed, so it is not lost in the scrollback.
async function runAndReport(groups) {
  const started = Date.now()
  const rust = groups.find((group) => group.name === 'rust')
  const ui = groups.find((group) => group.name === 'ui')
  const others = groups.filter((group) => group !== rust && group !== ui)

  const results = []
  const record = async (group) => results.push(await runGroup(group))
  await Promise.all([
    ...others.map(record),
    (async () => {
      if (rust) await record(rust)
      if (ui) await record(ui)
    })(),
  ])

  const failed = results.filter((result) => !result.passed)
  for (const result of failed) {
    console.log(`\n── ${result.name}: output of failed step ──`)
    console.log(`$ ${result.failedStep}`)
    if (result.output.trim() !== '') console.log(result.output.replace(/\s+$/, ''))
  }

  console.log('\n── summary ──')
  for (const group of GROUPS) {
    const result = results.find((candidate) => candidate.name === group.name)
    if (!result) continue
    const status = result.passed ? 'passed' : `FAILED at ${result.failedStep}`
    console.log(`  ${result.name}: ${status} in ${result.seconds.toFixed(1)}s`)
  }

  const total = ((Date.now() - started) / 1000).toFixed(1)
  if (failed.length === 0) {
    console.log(`\nAll checks passed in ${total}s.`)
  } else {
    console.log(`\n${failed.length} group(s) failed in ${total}s.`)
    process.exitCode = 1
  }
}

// Runs one group's steps in order, stopping at the first failure. Each step
// prints when it starts and how long it took.
async function runGroup(group) {
  const started = Date.now()
  const tag = `[${group.name}]`
  for (const step of group.steps) {
    const label = `${step.command} ${step.args.join(' ')}`
    const { command, args } = resolveStep(step)
    console.log(`${tag} ▶ ${label}`)
    const stepStarted = Date.now()
    const { code, output } = await runStep(command, args, tag)
    const seconds = elapsed(stepStarted).toFixed(1)
    if (code !== 0) {
      console.log(`${tag} ✗ ${label} failed (exit ${code}) after ${seconds}s`)
      return { name: group.name, passed: false, seconds: elapsed(started), failedStep: label, output }
    }
    console.log(`${tag} ✓ ${label} (${seconds}s)`)
  }
  return { name: group.name, passed: true, seconds: elapsed(started), output: '' }
}

// Turns a shim command into the node invocation that runs it, so every step is a
// real executable spawned with an argument array and no shell.
function resolveStep(step) {
  if (step.command === 'prettier') {
    return { command: process.execPath, args: [PRETTIER_BIN, ...step.args] }
  }
  if (step.command === 'pnpm') {
    const pnpm = process.env.npm_execpath
    if (!pnpm) throw new Error('run this script through pnpm (pnpm check)')
    if (/\.[cm]?js$/.test(pnpm)) return { command: process.execPath, args: [pnpm, ...step.args] }
    return { command: pnpm, args: step.args }
  }
  return step
}

// Spawns one step and keeps its output so a failure can be shown at the end.
// With --verbose, also writes its lines live with the group's prefix.
function runStep(command, args, tag) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...COLOR_ENV } })
    let output = ''
    const silent = { push() {}, flush() {} }
    const out = VERBOSE ? lineWriter(tag, process.stdout) : silent
    const err = VERBOSE ? lineWriter(tag, process.stderr) : silent
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      output += chunk
      out.push(chunk)
    })
    child.stderr.on('data', (chunk) => {
      output += chunk
      err.push(chunk)
    })
    child.on('error', (error) => {
      const message = `${command}: ${error.message}`
      console.error(`${tag} ${message}`)
      resolve({ code: 1, output: message })
    })
    child.on('close', (code) => {
      out.flush()
      err.flush()
      resolve({ code, output })
    })
  })
}

// Writes whole lines only, each with the prefix, so lines from groups running
// at the same time never get mixed together mid-line.
function lineWriter(tag, stream) {
  let pending = ''
  return {
    push(chunk) {
      pending += chunk
      const lines = pending.split('\n')
      pending = lines.pop()
      for (const line of lines) stream.write(`${tag} ${line.replace(/\r$/, '')}\n`)
    },
    flush() {
      if (pending !== '') stream.write(`${tag} ${pending.replace(/\r$/, '')}\n`)
      pending = ''
    },
  }
}

// --- --changed ------------------------------------------------------------

// The files changed since the base ref: committed differences plus the working
// tree, and the untracked files `git diff` does not report.
function changedPaths(base) {
  const diff = git(['diff', base, '--name-only', '--'])
  const untracked = git(['ls-files', '--others', '--exclude-standard'])
  return [...new Set([...diff.split('\n'), ...untracked.split('\n')].filter((line) => line !== ''))]
}

function git(args) {
  const result = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' })
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr || result.error}`)
  }
  return result.stdout
}

// Markdown and docs never trigger a group, wherever they sit (a README inside
// crates/ is documentation, not a Rust change).
function isIgnored(path) {
  return path.endsWith('.md') || path.startsWith('docs/')
}

function matchesPath(path, patterns) {
  return patterns.some((pattern) => (pattern.endsWith('/') ? path.startsWith(pattern) : path === pattern))
}

// The group names a set of changed paths touches, in the canonical order.
function selectedGroupNames(paths) {
  const checked = paths.filter((path) => !isIgnored(path))
  return GROUPS.filter((group) => checked.some((path) => matchesPath(path, group.paths))).map(
    (group) => group.name,
  )
}

function reportSelection(paths, base) {
  if (paths.length === 0) {
    console.log(`No changes since ${base}.`)
    return []
  }
  console.log(`Changed against ${base}:`)
  for (const group of GROUPS) {
    const matching = paths.filter((path) => !isIgnored(path) && matchesPath(path, group.paths))
    if (matching.length > 0) console.log(`  ${group.name}: ${matching.join(', ')}`)
  }
  const names = selectedGroupNames(paths)
  if (names.length === 0) {
    if (paths.every(isIgnored)) {
      console.log('Nothing to check: only Markdown and documentation changed.')
    } else {
      console.log('Nothing to check: no changed file belongs to a checked group.')
    }
  }
  return names
}

function elapsed(started) {
  return (Date.now() - started) / 1000
}

module.exports = { selectedGroupNames, matchesPath, isIgnored, baseRef, GROUPS }

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
