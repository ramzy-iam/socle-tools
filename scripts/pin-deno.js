'use strict'

// Pins a Deno release in deps/deno.json, the JavaScript runtime yt-dlp needs for some sites
// (DL-03). The app downloads it the first time it is needed; it is never in the installer. For
// each target, the release's zip is downloaded, its SHA-256 checked against the `.sha256sum` the
// release publishes next to it, and the program inside it read, so that the app can check both
// the zip and the program it extracts. Nothing is typed by hand.
//
//   node scripts/pin-deno.js <version>        for example 2.9.8

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const { ROOT } = require('./licenses.js')

const PIN = path.join(ROOT, 'deps', 'deno.json')
const TARGETS = [
  'x86_64-pc-windows-msvc',
  'aarch64-apple-darwin',
  'x86_64-apple-darwin',
  'x86_64-unknown-linux-gnu',
]
const VERSION = /^\d+\.\d+\.\d+$/
const SHA256 = /\b[0-9a-f]{64}\b/gi

const END_OF_DIRECTORY = 0x06054b50
const DIRECTORY_ENTRY = 0x02014b50
const LOCAL_HEADER = 0x04034b50
const STORED = 0
const DEFLATED = 8

async function main([version]) {
  if (!VERSION.test(version ?? '')) throw new Error('Usage: pin-deno.js <version>, for example 2.9.8')
  const release = `https://github.com/denoland/deno/releases/download/v${version}`
  const targets = {}
  for (const target of TARGETS) {
    const url = `${release}/deno-${target}.zip`
    const zip = await download(url)
    const published = parseSha256Sum(Buffer.from(await download(`${url}.sha256sum`)).toString('utf8'))
    targets[target] = pinTarget(url, zip, published, memberName(target))
    console.log(`${target}: ${targets[target].size} bytes, checked against its .sha256sum`)
  }
  const pin = {
    name: 'Deno',
    version,
    license: 'MIT',
    licenseFile: 'licenses/deno.txt',
    source: `https://github.com/denoland/deno/releases/tag/v${version}`,
    targets,
  }
  fs.writeFileSync(PIN, `${JSON.stringify(pin, null, 2)}\n`)
  console.log(`Wrote ${path.relative(ROOT, PIN)}`)
}

function memberName(target) {
  return target.includes('-windows-') ? 'deno.exe' : 'deno'
}

// The pin of one target: the zip's address, size and SHA-256, and the size and SHA-256 of the
// program inside it. The zip must match the SHA-256 its release publishes.
function pinTarget(url, zip, publishedSha256, member) {
  const sha256 = hash(zip)
  if (sha256 !== publishedSha256)
    throw new Error(`${url}: the SHA-256 is ${sha256}, but the release publishes ${publishedSha256}`)
  const binary = zipMember(zip, member)
  return {
    url,
    size: zip.length,
    sha256,
    member,
    binarySize: binary.length,
    binarySha256: hash(binary),
  }
}

// The one SHA-256 of a `.sha256sum` file, whatever its layout: `<sum>  <file>` on macOS and
// Linux, PowerShell's `Get-FileHash` listing in upper case on Windows.
function parseSha256Sum(text) {
  const sums = text.match(SHA256) ?? []
  if (sums.length !== 1) throw new Error(`Expected one SHA-256 in the .sha256sum file, found ${sums.length}`)
  return sums[0].toLowerCase()
}

// The bytes of the entry named `name` in a zip archive. Only stored and deflated entries, and
// no zip64: the Deno archives hold one program of about 100 MB.
function zipMember(zip, name) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (end === -1 || zip.readUInt32LE(end) !== END_OF_DIRECTORY) throw new Error('Not a zip archive')
  const count = zip.readUInt16LE(end + 10)
  let offset = zip.readUInt32LE(end + 16)
  for (let index = 0; index < count; index += 1) {
    if (zip.readUInt32LE(offset) !== DIRECTORY_ENTRY) throw new Error('The zip directory is damaged')
    const method = zip.readUInt16LE(offset + 10)
    const compressedSize = zip.readUInt32LE(offset + 20)
    const size = zip.readUInt32LE(offset + 24)
    const nameLength = zip.readUInt16LE(offset + 28)
    const extraLength = zip.readUInt16LE(offset + 30)
    const commentLength = zip.readUInt16LE(offset + 32)
    const local = zip.readUInt32LE(offset + 42)
    const entryName = zip.subarray(offset + 46, offset + 46 + nameLength).toString('utf8')
    offset += 46 + nameLength + extraLength + commentLength
    if (entryName !== name) continue

    if (zip.readUInt32LE(local) !== LOCAL_HEADER) throw new Error(`The zip entry ${name} is damaged`)
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const data = zip.subarray(start, start + compressedSize)
    const bytes = inflate(method, data, name)
    if (bytes.length !== size) throw new Error(`The zip entry ${name} is not the size its directory gives`)
    return bytes
  }
  throw new Error(`The zip archive holds no ${name}`)
}

function inflate(method, data, name) {
  if (method === STORED) return data
  if (method === DEFLATED) return zlib.inflateRawSync(data)
  throw new Error(`The zip entry ${name} uses compression method ${method}`)
}

async function download(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: download failed (HTTP ${response.status})`)
  return Buffer.from(await response.arrayBuffer())
}

function hash(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex')
}

module.exports = { parseSha256Sum, pinTarget, zipMember }

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
