'use strict'

// Run by yt-dlp-watch.yml once a yt-dlp release is verified and tested: prints the component
// manifest the app fetches (ARCHITECTURE §10.3), with that release for every target the app ships.
// The file of each target is the one deps/sidecars.json pins for it (`yt-dlp.exe`, `yt-dlp_macos`,
// `yt-dlp_linux`); its SHA-256 comes from the release's verified SHA2-256SUMS and its size from
// the downloaded file. Other components of the current manifest are kept as they are.
//
//   node scripts/component-manifest.js <version> <folder with the files and SHA2-256SUMS> [current manifest]

const fs = require('node:fs')
const path = require('node:path')
const { ROOT } = require('./licenses.js')
const { parseSums } = require('./update-sidecar-manifest.js')

const SIDECARS = path.join(ROOT, 'deps', 'sidecars.json')
const SCHEMA_VERSION = 1
const COMPONENT = 'yt-dlp'
// The app reads one to four numbers of at most nine digits (socle-net `Version`); the version is
// also a folder name on the user's computer.
const VERSION = /^\d{1,9}(\.\d{1,9}){0,3}$/

function main([version, folder, currentFile]) {
  if (!version || !folder) {
    throw new Error('Usage: component-manifest.js <version> <folder> [current manifest]')
  }
  const sidecars = JSON.parse(fs.readFileSync(SIDECARS, 'utf8'))
  const files = ytDlpFiles(sidecars)
  const sizes = {}
  for (const file of new Set(Object.values(files))) sizes[file] = fs.statSync(path.join(folder, file)).size
  const entry = ytDlpEntry({
    version,
    files,
    sums: parseSums(fs.readFileSync(path.join(folder, 'SHA2-256SUMS'), 'utf8')),
    sizes,
  })
  const current = currentFile ? JSON.parse(fs.readFileSync(currentFile, 'utf8')) : null
  process.stdout.write(`${JSON.stringify(buildManifest(current, entry), null, 2)}\n`)
}

// The upstream file name of each target, from the address deps/sidecars.json pins.
function ytDlpFiles(sidecars) {
  const ytDlp = sidecars.sidecars.find((sidecar) => sidecar.binary === COMPONENT)
  if (!ytDlp) throw new Error('deps/sidecars.json has no yt-dlp')
  const files = {}
  for (const [target, { url }] of Object.entries(ytDlp.targets)) files[target] = url.split('/').pop()
  return files
}

function ytDlpEntry({ version, files, sums, sizes }) {
  if (!VERSION.test(version)) throw new Error(`${version} is not a version the app can read`)
  const hashes = new Map(sums)
  const targets = {}
  for (const [target, file] of Object.entries(files)) {
    const sha256 = hashes.get(file)
    if (!sha256) throw new Error(`SHA2-256SUMS has no ${file}`)
    if (!(sizes[file] > 0)) throw new Error(`${file} is empty or missing`)
    const url = `https://github.com/yt-dlp/yt-dlp/releases/download/${version}/${file}`
    targets[target] = { size: sizes[file], sha256, urls: [url] }
  }
  return { version, targets }
}

// A current manifest of another schema is not reused: the new one starts empty.
function buildManifest(current, entry) {
  const base =
    current?.schema_version === SCHEMA_VERSION ? current : { schema_version: SCHEMA_VERSION, components: {} }
  return { ...base, components: { ...base.components, [COMPONENT]: entry } }
}

module.exports = { ytDlpFiles, ytDlpEntry, buildManifest }

if (require.main === module) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
