'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { buildManifest } = require('./updater-manifest.js')

const PACKAGES = [
  'Socle-Tools_0.1.1_x64-setup.exe',
  'Socle-Tools_0.1.1_aarch64.app.tar.gz',
  'Socle-Tools_0.1.1_x86_64.app.tar.gz',
  'Socle-Tools_0.1.1_amd64.AppImage',
]

function releaseFolder(files) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'updater-manifest-'))
  for (const file of files)
    fs.writeFileSync(path.join(folder, file), file.endsWith('.sig') ? `sig of ${file}\n` : 'pkg')
  return folder
}

test('every target gets its package address, signature and size', () => {
  const folder = releaseFolder([
    ...PACKAGES,
    ...PACKAGES.map((file) => `${file}.sig`),
    'Socle-Tools_0.1.1_x64_en-US.msi',
  ])
  const manifest = buildManifest('0.1.1', folder, 'owner/repo', new Date('2026-12-18T00:00:00Z'))

  assert.equal(manifest.version, '0.1.1')
  assert.equal(manifest.pub_date, '2026-12-18T00:00:00.000Z')
  assert.deepEqual(Object.keys(manifest.platforms), [
    'windows-x86_64',
    'darwin-aarch64',
    'darwin-x86_64',
    'linux-x86_64',
  ])
  assert.deepEqual(manifest.platforms['darwin-aarch64'], {
    signature: 'sig of Socle-Tools_0.1.1_aarch64.app.tar.gz.sig',
    url: 'https://github.com/owner/repo/releases/download/v0.1.1/Socle-Tools_0.1.1_aarch64.app.tar.gz',
    size: 3,
  })
})

test('a package without its signature fails the release', () => {
  const folder = releaseFolder([...PACKAGES, ...PACKAGES.slice(1).map((file) => `${file}.sig`)])
  assert.throws(() => buildManifest('0.1.1', folder, 'owner/repo'), /has no signature/)
})
