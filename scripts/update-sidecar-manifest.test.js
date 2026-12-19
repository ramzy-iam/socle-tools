'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { updateManifest, parseSums, parseSources } = require('./update-sidecar-manifest.js')
const { ROOT } = require('./licenses.js')

const RELEASE = 'https://github.com/socle/socle-tools/releases/tag/deps-2026-12-05'
const FFMPEG_SHA256 = 'a'.repeat(64)
const QPDF_SHA256 = 'b'.repeat(64)

function committedManifest() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'deps', 'sidecars.json'), 'utf8'))
}

function committedVersions() {
  return parseSources(fs.readFileSync(path.join(ROOT, 'deps', 'sources.sh'), 'utf8'))
}

test('criterion 2: the published builds and their SHA-256 are pinned in deps/sidecars.json', () => {
  const sums = parseSums(
    [
      `${FFMPEG_SHA256}  ffmpeg-x86_64-pc-windows-msvc.exe`,
      `${FFMPEG_SHA256}  ffmpeg-aarch64-apple-darwin`,
      `${QPDF_SHA256}  qpdf-x86_64-pc-windows-msvc.exe`,
      '',
    ].join('\n'),
  )

  const manifest = updateManifest(committedManifest(), {
    release: RELEASE,
    sums,
    versions: committedVersions(),
  })

  const [ffmpeg, qpdf] = manifest.sidecars
  assert.equal(manifest.sourceRelease, RELEASE)
  assert.equal(ffmpeg.version, committedVersions().FFMPEG_VERSION)
  assert.deepEqual(ffmpeg.targets['x86_64-pc-windows-msvc'], {
    url: 'https://github.com/socle/socle-tools/releases/download/deps-2026-12-05/ffmpeg-x86_64-pc-windows-msvc.exe',
    sha256: FFMPEG_SHA256,
  })
  assert.deepEqual(Object.keys(ffmpeg.targets).sort(), ['aarch64-apple-darwin', 'x86_64-pc-windows-msvc'])
  assert.deepEqual(Object.keys(qpdf.targets), ['x86_64-pc-windows-msvc'])
  assert.equal(qpdf.licenseFile, 'licenses/qpdf.txt')
})

test('a release without a build of every sidecar is refused', () => {
  const sums = parseSums(`${FFMPEG_SHA256}  ffmpeg-x86_64-pc-windows-msvc.exe\n`)

  assert.throws(
    () => updateManifest(committedManifest(), { release: RELEASE, sums, versions: committedVersions() }),
    /no build of qpdf/,
  )
})

test('a release that is not a deps-<date> release, or a malformed sum, is refused', () => {
  assert.throws(
    () =>
      updateManifest(committedManifest(), {
        release: 'https://example.org/ffmpeg',
        sums: [],
        versions: committedVersions(),
      }),
    /deps-<date> release/,
  )
  assert.throws(() => parseSums('abc  ffmpeg-x86_64-pc-windows-msvc.exe'), /SHA-256 sum/)
})

test('DL-01: a sidecar pinned from its upstream release is left as it is', () => {
  const sums = parseSums(
    [
      `${FFMPEG_SHA256}  ffmpeg-x86_64-pc-windows-msvc.exe`,
      `${QPDF_SHA256}  qpdf-x86_64-pc-windows-msvc.exe`,
    ].join('\n'),
  )
  const committed = committedManifest()

  const manifest = updateManifest(committed, { release: RELEASE, sums, versions: committedVersions() })

  const upstream = committed.sidecars.find((sidecar) => sidecar.binary === 'yt-dlp')
  assert.deepEqual(
    manifest.sidecars.find((sidecar) => sidecar.binary === 'yt-dlp'),
    upstream,
  )
})

test('every sidecar of the manifest has a pinned source version', () => {
  const versions = committedVersions()
  for (const sidecar of committedManifest().sidecars.filter((sidecar) => !sidecar.source)) {
    assert.equal(sidecar.version, versions[`${sidecar.binary.toUpperCase()}_VERSION`])
    assert.ok(fs.existsSync(path.join(ROOT, 'deps', sidecar.licenseFile)), sidecar.licenseFile)
  }
})
