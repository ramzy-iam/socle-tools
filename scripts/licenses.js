'use strict'

// Shared by check-licenses.js and third-party-licenses.js.

const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = path.resolve(__dirname, '..')

// Pinned so that every computer and CI judge the tree the same way (DEVELOPMENT §2).
const CARGO_TOOLS = {
  'cargo-deny': { version: '0.22.2', features: [] },
  'cargo-about': { version: '0.9.3', features: ['cli'] },
}

function installCommand(tool) {
  const { version, features } = CARGO_TOOLS[tool]
  const featureFlag = features.length > 0 ? ` --features ${features.join(',')}` : ''
  return `cargo install --locked${featureFlag} ${tool}@${version}`
}

// Throws with the command to run when the tool is missing or at another version.
function requireCargoTool(tool) {
  const { version } = CARGO_TOOLS[tool]
  const subcommand = tool.replace(/^cargo-/, '')
  const result = spawnSync('cargo', [subcommand, '--version'], { encoding: 'utf8' })
  const installed = result.status === 0 ? result.stdout.trim().split(/\s+/)[1] : null
  if (installed === version) return

  const found = installed ? `${tool} ${installed} is installed` : `${tool} is not installed`
  throw new Error(
    `${found}, but Socle Tools needs ${tool} ${version}. Install it with:\n  ${installCommand(tool)}`,
  )
}

// Reads a list of strings (`key = ["a", "b"]`) from one section of a TOML file. The files
// read here are ours and simple, so a TOML parser would be a dependency for nothing.
function tomlStringList(text, section, key) {
  const header = `\n[${section}]\n`
  const padded = `\n${text}`
  const sectionStart = padded.indexOf(header)
  if (sectionStart === -1) throw new Error(`no [${section}] section`)
  const body = padded.slice(sectionStart + header.length).split(/\n\[/)[0]
  const list = new RegExp(`^${key} = \\[([^\\]]*)\\]`, 'm').exec(body)
  if (!list) throw new Error(`no ${key} list in [${section}]`)
  return [...list[1].matchAll(/"([^"]+)"/g)].map((match) => match[1])
}

function readDenyConfig() {
  const file = path.join(ROOT, 'deny.toml')
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  try {
    return {
      allowedLicenses: tomlStringList(text, 'licenses', 'allow'),
      targets: tomlStringList(text, 'graph', 'targets'),
    }
  } catch (error) {
    throw new Error(`${file}: ${error.message}`, { cause: error })
  }
}

// An SPDX expression is accepted when the licences it requires are all allowed: one side
// of an OR is enough, both sides of an AND are needed, and a WITH exception must be allowed
// as a whole. A malformed expression or a free-text licence is refused.
function isAllowed(expression, allowed) {
  const tokens = String(expression).replace(/[()]/g, ' $& ').trim().split(/\s+/)
  let position = 0

  function parseOr() {
    let accepted = parseAnd()
    while (tokens[position]?.toUpperCase() === 'OR') {
      position += 1
      const right = parseAnd()
      accepted = accepted || right
    }
    return accepted
  }

  function parseAnd() {
    let accepted = parseTerm()
    while (tokens[position]?.toUpperCase() === 'AND') {
      position += 1
      const right = parseTerm()
      accepted = accepted && right
    }
    return accepted
  }

  function parseTerm() {
    const token = tokens[position]
    position += 1
    if (token === '(') {
      const accepted = parseOr()
      if (tokens[position] !== ')') return false
      position += 1
      return accepted
    }
    if (tokens[position]?.toUpperCase() === 'WITH') {
      const exception = tokens[position + 1]
      position += 2
      return allowed.includes(`${token} WITH ${exception}`)
    }
    return allowed.includes(token)
  }

  const accepted = parseOr()
  return accepted && position === tokens.length
}

// `pnpm licenses` needs pnpm itself, which a pnpm script names in npm_execpath. Spawning
// it directly avoids a shell, which Node requires for `pnpm.cmd` on Windows.
function pnpmCommand() {
  const pnpm = process.env.npm_execpath
  if (!pnpm) throw new Error('run this script through pnpm (pnpm check-licenses, pnpm third-party-licenses)')
  if (/\.[cm]?js$/.test(pnpm)) return { command: process.execPath, prefix: [pnpm] }
  return { command: pnpm, prefix: [] }
}

// Every installed npm package of the workspace, with its licence and the folders it sits in.
function npmPackages({ productionOnly }) {
  const { command, prefix } = pnpmCommand()
  const args = [...prefix, 'licenses', 'list', '--json']
  if (productionOnly) args.push('--prod')
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (result.status !== 0) {
    throw new Error(`pnpm licenses list failed:\n${result.stderr || result.error}`)
  }
  return Object.values(JSON.parse(result.stdout)).flat()
}

module.exports = {
  ROOT,
  CARGO_TOOLS,
  requireCargoTool,
  readDenyConfig,
  isAllowed,
  npmPackages,
}
