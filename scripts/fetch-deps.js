'use strict'

// Downloads the sidecars that deps/sidecars.json pins for one target into app/src-tauri/binaries/,
// named as Tauri's externalBin expects (`ffmpeg-x86_64-pc-windows-msvc.exe`). A file is placed only
// once its SHA-256 matches its pin; otherwise nothing is left behind and the script fails.
//
//   pnpm fetch-deps                       this computer's target
//   pnpm fetch-deps --target <triple>     another target, for release builds

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { Readable } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const { ROOT } = require('./licenses.js')

const MANIFEST = path.join(ROOT, 'deps', 'sidecars.json')
const BINARIES = path.join(ROOT, 'app', 'src-tauri', 'binaries')
const SHA256 = /^[0-9a-f]{64}$/

async function main(args) {
  const target = targetArgument(args) ?? hostTarget()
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

module.exports = { pinnedSidecars, binaryName, fetchSidecar }

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
