'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { ytDlpFiles, ytDlpEntry, buildManifest } = require('./component-manifest.js')
const { parseSums } = require('./update-sidecar-manifest.js')
const { ROOT } = require('./licenses.js')

const VERSION = '2026.12.01'
const SUMS = parseSums(
  [
    `${'a'.repeat(64)}  yt-dlp.exe`,
    `${'b'.repeat(64)}  yt-dlp_macos`,
    `${'c'.repeat(64)}  yt-dlp_linux`,
    `${'d'.repeat(64)}  yt-dlp_arm64.exe`,
  ].join('\n'),
)
const SIZES = { 'yt-dlp.exe': 18_000_000, 'yt-dlp_macos': 35_000_000, 'yt-dlp_linux': 34_000_000 }

function committedFiles() {
  return ytDlpFiles(JSON.parse(fs.readFileSync(path.join(ROOT, 'deps', 'sidecars.json'), 'utf8')))
}

test('DL-02 criterion 3: the manifest gives every target its file, size, SHA-256 and address', () => {
  const entry = ytDlpEntry({ version: VERSION, files: committedFiles(), sums: SUMS, sizes: SIZES })

  const manifest = buildManifest(null, entry)

  assert.equal(manifest.schema_version, 1)
  assert.deepEqual(Object.keys(manifest.components), ['yt-dlp'])
  assert.equal(manifest.components['yt-dlp'].version, VERSION)
  assert.deepEqual(manifest.components['yt-dlp'].targets['x86_64-pc-windows-msvc'], {
    size: 18_000_000,
    sha256: 'a'.repeat(64),
    urls: [`https://github.com/yt-dlp/yt-dlp/releases/download/${VERSION}/yt-dlp.exe`],
  })
  assert.equal(manifest.components['yt-dlp'].targets['aarch64-apple-darwin'].sha256, 'b'.repeat(64))
  assert.equal(manifest.components['yt-dlp'].targets['x86_64-apple-darwin'].size, 35_000_000)
  assert.equal(manifest.components['yt-dlp'].targets['x86_64-unknown-linux-gnu'].sha256, 'c'.repeat(64))
})

test('other components of the current manifest are kept', () => {
  const current = {
    schema_version: 1,
    components: { deno: { version: '2.5.0', targets: {} }, 'yt-dlp': { version: '2026.11.23', targets: {} } },
  }
  const entry = ytDlpEntry({ version: VERSION, files: committedFiles(), sums: SUMS, sizes: SIZES })

  const manifest = buildManifest(current, entry)

  assert.deepEqual(manifest.components.deno, current.components.deno)
  assert.equal(manifest.components['yt-dlp'].version, VERSION)
})

test('a release missing a file, or a version the app cannot read, is refused', () => {
  const files = committedFiles()
  const withoutLinux = SUMS.filter(([file]) => file !== 'yt-dlp_linux')

  assert.throws(
    () => ytDlpEntry({ version: VERSION, files, sums: withoutLinux, sizes: SIZES }),
    /no yt-dlp_linux/,
  )
  assert.throws(
    () => ytDlpEntry({ version: VERSION, files, sums: SUMS, sizes: { ...SIZES, 'yt-dlp_macos': 0 } }),
    /yt-dlp_macos is empty/,
  )
  for (const version of ['2026.12.01-1', '../2026', '2026.12.01.1.2', 'nightly']) {
    assert.throws(() => ytDlpEntry({ version, files, sums: SUMS, sizes: SIZES }), /not a version/, version)
  }
})
