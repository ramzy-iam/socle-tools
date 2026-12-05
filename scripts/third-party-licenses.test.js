'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {
  OUTPUT,
  render,
  sidecarNotices,
  libraryNotices,
  downloadedNotices,
  fontNotices,
  npmNotices,
} = require('./third-party-licenses.js')
const { ROOT } = require('./licenses.js')

const DEPS_RELEASE = 'https://github.com/socle/socle-tools/releases/tag/deps-2026-11-30'

function fixture(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'third-party-licenses-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  for (const [relative, content] of Object.entries(files)) {
    const full = path.join(root, relative)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content)
  }
  return root
}

function sidecarManifest(sourceRelease) {
  return JSON.stringify({
    sourceRelease,
    sidecars: [
      {
        name: 'FFmpeg',
        binary: 'ffmpeg',
        version: '8.0',
        license: 'GPL-3.0-or-later',
        licenseFile: 'licenses/ffmpeg.txt',
        targets: { 'x86_64-pc-windows-msvc': { url: `${sourceRelease}/ffmpeg.exe`, sha256: '0'.repeat(64) } },
      },
      {
        name: 'qpdf',
        binary: 'qpdf',
        version: '12.0',
        license: 'Apache-2.0',
        licenseFile: 'licenses/qpdf.txt',
        targets: {},
      },
    ],
  })
}

test('criterion 2: the notices list the sidecars, the fonts, the npm packages and the crates with their licence texts', (t) => {
  const root = fixture(t, {
    'deps/sidecars.json': sidecarManifest(DEPS_RELEASE),
    'deps/licenses/ffmpeg.txt': 'GNU GENERAL PUBLIC LICENSE text',
    'node_modules/left-pad/LICENSE': 'MIT licence text of left-pad',
    'node_modules/left-pad/index.js': '',
  })
  const packages = [
    {
      name: 'left-pad',
      versions: ['1.3.0'],
      paths: [path.join(root, 'node_modules', 'left-pad')],
      license: 'MIT',
    },
  ]

  const notices = render({
    version: '0.1.0',
    sidecars: sidecarNotices(root),
    libraries: '--- libheif 1.0\nLicence: LGPL-3.0-or-later\n\nLGPL text',
    downloaded: '--- Deno 2.0\nLicence: MIT\n\nMIT text',
    fonts: fontNotices(ROOT),
    npm: npmNotices(packages),
    rust: '--- MIT License (MIT)\nUsed by:\n  serde 1.0.0\n\nMIT licence text',
  })

  assert.match(notices, /--- FFmpeg 8\.0\nLicence: GPL-3\.0-or-later\n\nGNU GENERAL PUBLIC LICENSE text/)
  assert.match(notices, /Libraries built into the app\n=+\n\n--- libheif 1\.0\nLicence: LGPL-3\.0-or-later/)
  assert.match(notices, /Programs downloaded when a site needs them\n=+\n\n--- Deno 2\.0\nLicence: MIT/)
  assert.match(notices, /--- HankenGrotesk\nLicence: OFL-1\.1\n\nCopyright 2021 The Hanken Grotesk/)
  assert.match(notices, /--- JetBrainsMono\nLicence: OFL-1\.1/)
  assert.match(notices, /SIL OPEN FONT LICENSE/)
  assert.match(notices, /--- left-pad 1\.3\.0\nLicence: MIT\n\nMIT licence text of left-pad/)
  assert.match(notices, /Rust crates[\s\S]*serde 1\.0\.0/)
})

test('criterion 2: the build config bundles the file the generator writes', () => {
  const configFolder = path.join(ROOT, 'app', 'src-tauri')
  const config = JSON.parse(fs.readFileSync(path.join(configFolder, 'tauri.build.conf.json'), 'utf8'))

  const sources = Object.keys(config.bundle.resources).map((source) => path.resolve(configFolder, source))

  assert.ok(sources.includes(OUTPUT))
  assert.match(config.build.beforeBuildCommand, /^pnpm third-party-licenses && /)
})

test('criterion 3: the sidecars section links to the deps-<date> release holding their source', (t) => {
  const root = fixture(t, {
    'deps/sidecars.json': sidecarManifest(DEPS_RELEASE),
    'deps/licenses/ffmpeg.txt': 'GPL text',
  })

  assert.match(sidecarNotices(root), new RegExp(`source code of these programs[^\n]*\n${DEPS_RELEASE}\n`))
})

test('criterion 3: a sidecar manifest whose source is not a deps-<date> release is refused', (t) => {
  const root = fixture(t, {
    'deps/sidecars.json': sidecarManifest('https://ffmpeg.org/download.html'),
    'deps/licenses/ffmpeg.txt': 'GPL text',
  })

  assert.throws(() => sidecarNotices(root), /deps-<date> release/)
})

test('without a sidecar manifest, the notices say no program is bundled', (t) => {
  const root = fixture(t, {})

  assert.equal(sidecarNotices(root), 'No external program is bundled with this version.')
})

test('a sidecar with no published build is not listed, and none at all means no program is bundled', (t) => {
  const published = fixture(t, {
    'deps/sidecars.json': sidecarManifest(DEPS_RELEASE),
    'deps/licenses/ffmpeg.txt': 'GPL text',
  })
  const unpublished = fixture(t, {
    'deps/sidecars.json': JSON.stringify({
      sourceRelease: null,
      sidecars: [
        { name: 'FFmpeg', binary: 'ffmpeg', version: '8.0', license: 'GPL-3.0-or-later', targets: {} },
      ],
    }),
  })

  assert.doesNotMatch(sidecarNotices(published), /qpdf/)
  assert.equal(sidecarNotices(unpublished), 'No external program is bundled with this version.')
})

test('the committed sidecar manifest is valid for the notices', () => {
  assert.doesNotThrow(() => sidecarNotices(ROOT))
})

test('IMG-01: the libraries linked into the app are listed with libde265 and dav1d and their licence texts', () => {
  const notices = libraryNotices(ROOT)

  assert.match(notices, /^--- libheif [\d.]+\nLicence: LGPL-3\.0-or-later\n/)
  assert.match(notices, /GNU LESSER GENERAL PUBLIC LICENSE/)
  assert.match(notices, /----- libde265 \(LGPL-3\.0-or-later\)/)
  assert.match(notices, /----- dav1d \(BSD-2-Clause\)\n+Copyright © 2018-2025, VideoLAN and dav1d authors/)
})

test('PDF-04: PDFium is listed with its source and the licences of what it is built with', () => {
  const notices = libraryNotices(ROOT)

  assert.match(
    notices,
    /--- PDFium [\d.]+\nLicence: BSD-3-Clause AND Apache-2\.0 AND MIT\n\nSource code: https:\/\/pdfium\.googlesource\.com\//,
  )
  assert.match(notices, /----- pdfium\n\nCopyright 2014 The PDFium Authors/)
  assert.match(notices, /----- freetype\n/)
})

test('DL-03: the JavaScript runtime downloaded when needed is listed with its source and licence', () => {
  const notices = downloadedNotices(ROOT)

  assert.match(
    notices,
    /^--- Deno [\d.]+\nLicence: MIT\n\nSource code: https:\/\/github\.com\/denoland\/deno\/releases\/tag\/v[\d.]+\n/,
  )
  assert.match(notices, /MIT License/)
})

test('an npm package without a licence file is listed with its licence and says so', (t) => {
  const root = fixture(t, { 'node_modules/bare/index.js': '' })
  const packages = [
    { name: 'bare', versions: ['1.0.0'], paths: [path.join(root, 'node_modules', 'bare')], license: 'ISC' },
  ]

  assert.equal(npmNotices(packages), '--- bare 1.0.0\nLicence: ISC\n\nThe package ships no licence text.')
})
