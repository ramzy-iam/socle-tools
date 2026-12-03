'use strict'

// Runs the same checks as the old `pnpm check` chain, grouped into rust, ui and
// scripts. rust and scripts run in parallel, then ui; the steps of a group run in
// order and stop at the first failure. With `--changed`, only the groups touched
// by the branch run.
//
//   pnpm check                 every group
//   pnpm check --changed       only the groups a changed file belongs to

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

async function main() {
  if (process.argv.includes('--changed')) {
    const paths = changedPaths()
    const names = reportSelection(paths)
    if (names.length === 0) return
    await runAndReport(GROUPS.filter((group) => names.includes(group.name)))
  } else {
    await runAndReport(GROUPS)
  }
}

// Runs the groups and prints each one's buffered output as a block, in the
// canonical order, with a summary line per group. rust and scripts run in
// parallel; ui runs after them, because running its Vitest suite at the same
// time as the two cargo groups made a worker time out on this machine.
async function runAndReport(groups) {
  const started = Date.now()
  const results = await Promise.all(groups.filter((group) => group.name !== 'ui').map(runGroup))
  const ui = groups.find((group) => group.name === 'ui')
  if (ui) results.push(await runGroup(ui))
  for (const group of GROUPS) {
    const result = results.find((candidate) => candidate.name === group.name)
    if (result) printGroup(result)
  }
  const failed = results.filter((result) => !result.passed)
  const total = ((Date.now() - started) / 1000).toFixed(1)
  if (failed.length === 0) {
    console.log(`\nAll checks passed in ${total}s.`)
  } else {
    console.log(`\n${failed.length} group(s) failed in ${total}s.`)
    process.exitCode = 1
  }
}

// Runs one group's steps in order, stopping at the first failure. The output of
// every step is kept in memory and returned as a single block.
async function runGroup(group) {
  const started = Date.now()
  const lines = []
  for (const step of group.steps) {
    const { command, args } = resolveStep(step)
    const { code, output } = await runStep(command, args)
    lines.push(`$ ${command} ${args.join(' ')}`)
    if (output.trim() !== '') lines.push(output.replace(/\s+$/, ''))
    if (code !== 0) {
      return { name: group.name, passed: false, seconds: elapsed(started), output: lines.join('\n') }
    }
  }
  return { name: group.name, passed: true, seconds: elapsed(started), output: lines.join('\n') }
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

function runStep(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: ROOT, env: process.env })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr += chunk))
    child.on('error', (error) => resolve({ code: 1, output: `${command}: ${error.message}` }))
    child.on('close', (code) => resolve({ code, output: stdout + stderr }))
  })
}

function printGroup(result) {
  console.log(`\n── ${result.name} ──`)
  if (result.output.trim() !== '') console.log(result.output)
  console.log(`${result.name}: ${result.passed ? 'passed' : 'failed'} in ${result.seconds.toFixed(1)}s`)
}

// --- --changed ------------------------------------------------------------

// The files changed since origin/dev: committed differences plus the working
// tree, and the untracked files `git diff` does not report.
function changedPaths() {
  const diff = git(['diff', 'origin/dev', '--name-only'])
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

function reportSelection(paths) {
  if (paths.length === 0) {
    console.log('No changes since origin/dev.')
    return []
  }
  console.log('Changed against origin/dev:')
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

module.exports = { selectedGroupNames, matchesPath, isIgnored, GROUPS }

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
