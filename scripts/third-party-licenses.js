'use strict'

// Writes THIRD_PARTY_LICENSES.txt: every component an installer ships, with its licence text.
// app/src-tauri/tauri.build.conf.json runs it before each installer build and bundles the file.

const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { ROOT, requireCargoTool, readDenyConfig, npmPackages } = require('./licenses.js')

const OUTPUT = path.join(ROOT, 'target', 'notices', 'THIRD_PARTY_LICENSES.txt')
const RUST_TEMPLATE = path.join(__dirname, 'third-party-licenses.hbs')
const FONTS = path.join('app', 'ui', 'src', 'assets', 'fonts')
// The sidecars, their licences and, per target, the build a release ships (FND-05).
const SIDECARS = path.join('deps', 'sidecars.json')
// C libraries linked into the app itself; cargo-about only sees Rust crates.
const LIBRARIES = path.join('deps', 'libraries.json')
// The JavaScript runtime the app downloads the first time a site needs it (DL-03).
const JS_RUNTIME = path.join('deps', 'deno.json')
// The source of the sidecars is published with their binaries (ARCHITECTURE §8).
const DEPS_RELEASE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/tag\/deps-\d{4}-\d{2}-\d{2}$/
const LICENSE_FILE = /^(licen[cs]e|copying|notice)([.-]|$)/i
const RULE = '='.repeat(80)

function main() {
  requireCargoTool('cargo-about')
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true })
  const notices = render({
    version: readJson(path.join(ROOT, 'package.json')).version,
    sidecars: sidecarNotices(ROOT),
    libraries: libraryNotices(ROOT),
    downloaded: downloadedNotices(ROOT),
    fonts: fontNotices(ROOT),
    npm: npmNotices(npmPackages({ productionOnly: true })),
    rust: rustNotices(),
  })
  fs.writeFileSync(OUTPUT, notices)
  console.log(`Wrote ${path.relative(ROOT, OUTPUT)}`)
}

function render({ version, sidecars, libraries, downloaded, fonts, npm, rust }) {
  return [
    `Socle Tools ${version}: third-party licences`,
    '',
    'Socle Tools is free software under the GNU General Public License, version 3 (GPL-3.0).',
    'It includes the components below, each under its own licence, reproduced here.',
    section('Programs bundled with the app', sidecars),
    section('Libraries built into the app', libraries),
    section('Programs downloaded when a site needs them', downloaded),
    section('Fonts', fonts),
    section('Interface libraries (npm)', npm),
    section('Rust crates', rust),
  ].join('\n')
}

function section(title, body) {
  return `\n${RULE}\n${title}\n${RULE}\n\n${body.trim()}\n`
}

function component(title, license, texts) {
  return [`--- ${title}`, `Licence: ${license}`, '', ...texts.map((text) => text.trim())].join('\n')
}

// A sidecar is bundled once deps.yml has published a build of it for at least one target.
function sidecarNotices(root) {
  const file = path.join(root, SIDECARS)
  const none = 'No external program is bundled with this version.'
  if (!fs.existsSync(file)) return none

  const manifest = readJson(file)
  if (!Array.isArray(manifest.sidecars)) throw new Error(`${file}: sidecars must be a list`)
  const bundled = manifest.sidecars.filter((sidecar) => Object.keys(sidecar.targets ?? {}).length > 0)
  if (bundled.length === 0) return none
  if (!DEPS_RELEASE.test(manifest.sourceRelease ?? '')) {
    throw new Error(`${file}: sourceRelease must be the address of a deps-<date> release on GitHub`)
  }
  const entries = bundled.map((sidecar) => listedComponent(root, file, sidecar))
  const source = `The exact source code of these programs and the scripts they were built with:\n${manifest.sourceRelease}`
  return [source, ...entries].join('\n\n')
}

// One entry of a deps/ manifest with its licence text from deps/licenses/. A library downloaded
// prebuilt (PDFium) names its source, since no deps-<date> release holds it.
function listedComponent(root, file, entry) {
  const [name, version, license, licenseFile] = ['name', 'version', 'license', 'licenseFile'].map((field) =>
    requiredField(file, entry, field),
  )
  const texts = [readText(path.join(root, 'deps', licenseFile))]
  if (entry.source) texts.unshift(`Source code: ${entry.source}`)
  return component(`${name} ${version}`, license, texts)
}

function requiredField(file, entry, field) {
  const value = entry[field]
  if (typeof value !== 'string' || value === '') throw new Error(`${file}: an entry has no ${field}`)
  return value
}

// Not in the installer, but the app fetches it from its publisher and runs it.
function downloadedNotices(root) {
  const file = path.join(root, JS_RUNTIME)
  return listedComponent(root, file, readJson(file))
}

function libraryNotices(root) {
  const file = path.join(root, LIBRARIES)
  const manifest = readJson(file)
  if (!Array.isArray(manifest.libraries)) throw new Error(`${file}: libraries must be a list`)
  return manifest.libraries.map((library) => listedComponent(root, file, library)).join('\n\n')
}

function fontNotices(root) {
  const folder = path.join(root, FONTS)
  const files = fs.readdirSync(folder).filter((name) => /^OFL-.+\.txt$/.test(name))
  if (files.length === 0) throw new Error(`${folder}: no OFL-*.txt licence for the fonts`)
  return files
    .sort()
    .map((name) =>
      component(name.slice('OFL-'.length, -'.txt'.length), 'OFL-1.1', [readText(path.join(folder, name))]),
    )
    .join('\n\n')
}

// One entry per installed version of each production package, with the licence files it ships.
function npmNotices(packages) {
  const entries = packages.flatMap((item) =>
    item.versions.map((version, index) => {
      const folder = item.paths[index]
      const files = fs.readdirSync(folder).filter((name) => LICENSE_FILE.test(name))
      const texts = files.sort().map((name) => readText(path.join(folder, name)))
      if (texts.length === 0) texts.push('The package ships no licence text.')
      return { name: item.name, text: component(`${item.name} ${version}`, item.license, texts) }
    }),
  )
  return entries
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => entry.text)
    .join('\n\n')
}

// cargo-about takes the same accepted licences and targets as cargo-deny, from deny.toml.
function rustNotices() {
  const { allowedLicenses, targets } = readDenyConfig()
  const config = path.join(path.dirname(OUTPUT), 'about.toml')
  fs.writeFileSync(config, aboutConfig(allowedLicenses, targets))
  // cargo-about refuses to print to a redirected output when it runs under PowerShell (the
  // Windows CI shell), so it writes to a file instead.
  const notices = path.join(path.dirname(OUTPUT), 'rust-notices.txt')
  const args = [
    'about',
    'generate',
    '--locked',
    '--fail',
    '--config',
    config,
    '--output-file',
    notices,
    RUST_TEMPLATE,
  ]
  const result = spawnSync('cargo', args, { cwd: ROOT, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`cargo-about failed:\n${result.stderr || result.error}`)
  return fs.readFileSync(notices, 'utf8')
}

function aboutConfig(allowedLicenses, targets) {
  const list = (values) => `[${values.map((value) => JSON.stringify(value)).join(', ')}]`
  return [
    `accepted = ${list(allowedLicenses)}`,
    `targets = ${list(targets)}`,
    'ignore-dev-dependencies = true',
    // The app's own crates are GPL-3.0-only: the app's licence, not a third party's.
    'private = { ignore = true }',
    '',
  ].join('\n')
}

function readJson(file) {
  return JSON.parse(readText(file))
}

function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
}

module.exports = {
  OUTPUT,
  DEPS_RELEASE,
  render,
  sidecarNotices,
  libraryNotices,
  downloadedNotices,
  fontNotices,
  npmNotices,
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
