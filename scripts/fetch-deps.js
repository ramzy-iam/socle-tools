'use strict'

// Downloads what one target needs into app/src-tauri/:
// - the libraries that deps/libraries.json pins as prebuilt archives (PDFium) into libraries/,
//   under their own file name (`pdfium.dll`), extracted from the archive;
// - the sidecars that deps/sidecars.json pins into binaries/, named as Tauri's externalBin expects
//   (`ffmpeg-x86_64-pc-windows-msvc.exe`).
// A file is placed only once its SHA-256 matches its pin; otherwise nothing is left behind and the
// script fails. The libraries come first: they are pinned while the sidecars may not be yet.
//
//   pnpm fetch-deps                       this computer's target
//   pnpm fetch-deps --target <triple>     another target, for release builds

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const { spawnSync } = require('node:child_process')
const { Readable } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const { ROOT } = require('./licenses.js')

const MANIFEST = path.join(ROOT, 'deps', 'sidecars.json')
const LIBRARY_MANIFEST = path.join(ROOT, 'deps', 'libraries.json')
const BINARIES = path.join(ROOT, 'app', 'src-tauri', 'binaries')
const LIBRARIES = path.join(ROOT, 'app', 'src-tauri', 'libraries')
const SHA256 = /^[0-9a-f]{64}$/
// A file inside an archive: relative, forward slashes, no `..`.
const MEMBER = /^(?!.*(^|\/)\.\.(\/|$))[\w.-]+(\/[\w.-]+)*$/
const TAR_BLOCK = 512

async function main(args) {
  const target = targetArgument(args) ?? hostTarget()
  const libraries = pinnedLibraries(readJson(LIBRARY_MANIFEST), target)
  fs.mkdirSync(LIBRARIES, { recursive: true })
  for (const library of libraries) {
    const destination = path.join(LIBRARIES, path.posix.basename(library.member))
    const fetched = await fetchLibrary(library, destination)
    const state = fetched ? 'downloaded and verified' : 'already there and verified'
    console.log(`${library.name} ${library.version}: ${state} (${path.relative(ROOT, destination)})`)
  }

  const sidecars = pinnedSidecars(readJson(MANIFEST), target)
  fs.mkdirSync(BINARIES, { recursive: true })
  for (const sidecar of sidecars) {
    const destination = path.join(BINARIES, binaryName(sidecar.binary, target))
    const fetched = await fetchSidecar(sidecar, destination)
    const state = fetched ? 'downloaded and verified' : 'already there and verified'
    console.log(`${sidecar.name} ${sidecar.version}: ${state} (${path.relative(ROOT, destination)})`)
  }
}

function targetArgument(args) {
  const index = args.indexOf('--target')
  if (index === -1) return null
  const target = args[index + 1]
  if (!target || target.startsWith('-')) throw new Error('--target needs a Rust target triple')
  return target
}

function hostTarget() {
  const result = spawnSync('rustc', ['-vV'], { encoding: 'utf8' })
  const host = result.status === 0 ? /^host: (\S+)$/m.exec(result.stdout) : null
  if (!host)
    throw new Error(`Could not read this computer's target from rustc -vV: ${result.stderr || result.error}`)
  return host[1]
}

// Every sidecar of the manifest must be pinned for the target: a release never ships without one.
function pinnedSidecars(manifest, target) {
  if (!Array.isArray(manifest.sidecars)) throw new Error(`${MANIFEST}: sidecars must be a list`)
  const unpinned = manifest.sidecars.filter((sidecar) => !sidecar.targets?.[target])
  if (unpinned.length > 0) {
    const names = unpinned.map((sidecar) => sidecar.name).join(', ')
    throw new Error(
      `deps/sidecars.json pins no build of ${names} for ${target} yet. The deps.yml workflow builds them, ` +
        'publishes them in a deps-<date> release and opens a pull request that fills in their addresses ' +
        'and SHA-256 (docs/dev/ARCHITECTURE.md §8).',
    )
  }
  return manifest.sidecars.map((sidecar) => {
    const { url, sha256 } = sidecar.targets[target]
    if (!/^https:\/\//.test(url ?? ''))
      throw new Error(`${sidecar.name} for ${target}: the address must use HTTPS`)
    if (!SHA256.test(sha256 ?? ''))
      throw new Error(`${sidecar.name} for ${target}: sha256 must be 64 hex digits`)
    return { name: sidecar.name, version: sidecar.version, binary: sidecar.binary, url, sha256 }
  })
}

// The libraries that ship as a prebuilt archive have `targets`; the others (libheif) are built by
// cargo. Every prebuilt one must be pinned for the target.
function pinnedLibraries(manifest, target) {
  if (!Array.isArray(manifest.libraries)) throw new Error(`${LIBRARY_MANIFEST}: libraries must be a list`)
  return manifest.libraries
    .filter((library) => library.targets)
    .map((library) => {
      const pin = library.targets[target]
      if (!pin) throw new Error(`deps/libraries.json pins no build of ${library.name} for ${target}.`)
      const { url, sha256, member, librarySha256 } = pin
      if (!/^https:\/\//.test(url ?? ''))
        throw new Error(`${library.name} for ${target}: the address must use HTTPS`)
      if (!SHA256.test(sha256 ?? '') || !SHA256.test(librarySha256 ?? ''))
        throw new Error(`${library.name} for ${target}: sha256 and librarySha256 must be 64 hex digits`)
      if (!MEMBER.test(member ?? ''))
        throw new Error(`${library.name} for ${target}: member must be a relative path inside the archive`)
      return { name: library.name, version: library.version, url, sha256, member, librarySha256 }
    })
}

function binaryName(binary, target) {
  return `${binary}-${target}${target.includes('-windows-') ? '.exe' : ''}`
}

// Returns false when the destination already holds the pinned file. The download goes to a
// temporary name in the same folder and is renamed only once verified.
async function fetchSidecar({ url, sha256 }, destination) {
  if (fs.existsSync(destination) && (await fileSha256(destination)) === sha256) return false

  const partial = `${destination}.${crypto.randomBytes(6).toString('hex')}.download`
  try {
    const actual = await download(url, partial)
    if (actual !== sha256)
      throw new Error(`${url}: the SHA-256 is ${actual}, but ${sha256} is pinned. Nothing was kept.`)
    fs.chmodSync(partial, 0o755)
    fs.renameSync(partial, destination)
    return true
  } finally {
    fs.rmSync(partial, { force: true })
  }
}

// Returns false when the destination already holds the pinned library. The archive is checked
// before it is opened, the library after it is extracted; both go to temporary names in the same
// folder and the library is renamed only once verified.
async function fetchLibrary({ url, sha256, member, librarySha256 }, destination) {
  if (fs.existsSync(destination) && (await fileSha256(destination)) === librarySha256) return false

  const suffix = crypto.randomBytes(6).toString('hex')
  const archive = `${destination}.${suffix}.download`
  const partial = `${destination}.${suffix}.part`
  try {
    const actual = await download(url, archive)
    if (actual !== sha256)
      throw new Error(`${url}: the SHA-256 is ${actual}, but ${sha256} is pinned. Nothing was kept.`)
    const library = tarMember(zlib.gunzipSync(fs.readFileSync(archive)), member)
    const libraryActual = crypto.createHash('sha256').update(library).digest('hex')
    if (libraryActual !== librarySha256)
      throw new Error(`${url}: ${member} has the SHA-256 ${libraryActual}, but ${librarySha256} is pinned.`)
    fs.writeFileSync(partial, library, { mode: 0o755 })
    fs.renameSync(partial, destination)
    return true
  } finally {
    fs.rmSync(archive, { force: true })
    fs.rmSync(partial, { force: true })
  }
}

// The bytes of one regular file of a tar archive (ustar, as GitHub release archives are).
function tarMember(tar, name) {
  let offset = 0
  while (offset + TAR_BLOCK <= tar.length) {
    const header = tar.subarray(offset, offset + TAR_BLOCK)
    if (header.every((byte) => byte === 0)) break
    const size = Number.parseInt(tarField(header, 124, 12) || '0', 8)
    if (!Number.isSafeInteger(size)) throw new Error('the archive has an entry of unreadable size')
    const start = offset + TAR_BLOCK
    const isFile = header[156] === 0 || header[156] === 0x30
    if (isFile && tarName(header) === name) {
      if (start + size > tar.length) throw new Error(`the archive is cut short in ${name}`)
      return tar.subarray(start, start + size)
    }
    offset = start + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK
  }
  throw new Error(`the archive holds no ${name}`)
}

function tarName(header) {
  const name = tarField(header, 0, 100)
  // Only POSIX ustar has a name prefix there; the older GNU format keeps other fields in it.
  const isPosix = header.subarray(257, 263).toString('latin1') === 'ustar\0'
  const prefix = isPosix ? tarField(header, 345, 155) : ''
  return (prefix ? `${prefix}/${name}` : name).replace(/^\.\//, '')
}

function tarField(header, start, length) {
  const bytes = header.subarray(start, start + length)
  const end = bytes.indexOf(0)
  return bytes
    .subarray(0, end === -1 ? length : end)
    .toString('utf8')
    .trim()
}

async function download(url, file) {
  const response = await fetch(url)
  if (!response.ok || !response.body) throw new Error(`${url}: download failed (HTTP ${response.status})`)
  const hash = crypto.createHash('sha256')
  await pipeline(
    Readable.fromWeb(response.body),
    async function* (chunks) {
      for await (const chunk of chunks) {
        hash.update(chunk)
        yield chunk
      }
    },
    fs.createWriteStream(file),
  )
  return hash.digest('hex')
}

async function fileSha256(file) {
  const hash = crypto.createHash('sha256')
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

module.exports = { pinnedSidecars, pinnedLibraries, binaryName, fetchSidecar, fetchLibrary, tarMember }

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
