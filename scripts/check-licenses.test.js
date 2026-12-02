'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { runCargoDeny, refusedPackages } = require('./check-licenses.js')
const { readDenyConfig, isAllowed } = require('./licenses.js')

const { allowedLicenses } = readDenyConfig()

// A crate outside the repository, with no dependency, so cargo works on it offline.
function crateWithLicense(t, license) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'check-licenses-'))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  fs.mkdirSync(path.join(folder, 'src'))
  fs.writeFileSync(path.join(folder, 'src', 'lib.rs'), '')
  fs.writeFileSync(
    path.join(folder, 'Cargo.toml'),
    `[package]\nname = "sample"\nversion = "0.1.0"\nedition = "2024"\nlicense = "${license}"\n`,
  )
  const lockfile = spawnSync('cargo', ['generate-lockfile', '--offline'], { cwd: folder, encoding: 'utf8' })
  assert.equal(lockfile.status, 0, lockfile.stderr)
  return path.join(folder, 'Cargo.toml')
}

test('criterion 1: a crate with a non-free licence fails cargo-deny', (t) => {
  const result = runCargoDeny(crateWithLicense(t, 'BUSL-1.1'), ['licenses'])

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /error\[rejected\]/)
  assert.match(result.stderr, /BUSL-1\.1/)
})

test('criterion 1: a crate with an allowed licence passes cargo-deny', (t) => {
  const result = runCargoDeny(crateWithLicense(t, 'MIT OR Apache-2.0'), ['licenses'])

  assert.equal(result.status, 0, result.stderr)
})

test('criterion 1: an npm package with a non-free or unclear licence fails the npm check', () => {
  const packages = [
    { name: 'free', versions: ['1.0.0'], license: 'MIT' },
    { name: 'source-available', versions: ['2.0.0'], license: 'SSPL-1.0' },
    { name: 'copyleft-v2-only', versions: ['3.0.0'], license: 'GPL-2.0-only' },
    { name: 'unclear', versions: ['4.0.0'], license: 'SEE LICENSE IN LICENSE.md' },
  ]

  const refused = refusedPackages(packages, allowedLicenses).map((item) => item.name)

  assert.deepEqual(refused, ['source-available', 'copyleft-v2-only', 'unclear'])
})

test('one allowed side of an OR is enough, an AND needs both sides', () => {
  assert.equal(isAllowed('MIT OR GPL-2.0-only', allowedLicenses), true)
  assert.equal(isAllowed('(MIT OR Apache-2.0) AND Unicode-3.0', allowedLicenses), true)
  assert.equal(isAllowed('MIT AND SSPL-1.0', allowedLicenses), false)
  assert.equal(isAllowed('Apache-2.0 WITH LLVM-exception', allowedLicenses), true)
  assert.equal(isAllowed('GPL-2.0-only WITH Classpath-exception-2.0', allowedLicenses), false)
  assert.equal(isAllowed('(MIT', allowedLicenses), false)
})
