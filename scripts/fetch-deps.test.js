'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const zlib = require('node:zlib')
const {
  pinnedSidecars,
  pinnedLibraries,
  binaryName,
  fetchSidecar,
  fetchLibrary,
  tarMember,
} = require('./fetch-deps.js')

const TARGET = 'x86_64-pc-windows-msvc'
const BINARY = Buffer.from('a stand-in for ffmpeg.exe')
const BINARY_SHA256 = crypto.createHash('sha256').update(BINARY).digest('hex')

function folder(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fetch-deps-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return root
}

const LIBRARY = Buffer.from('a stand-in for pdfium.dll')
const LIBRARY_SHA256 = sha256(LIBRARY)

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex')
}

// A ustar archive of `files` (name to content), as GitHub release archives are.
function tar(files) {
  const blocks = []
  for (const [name, content] of Object.entries(files)) {
    const header = Buffer.alloc(512)
    header.write(name, 0, 100, 'utf8')
    header.write('0000644\0', 100)
    header.write(`${content.length.toString(8).padStart(11, '0')}\0`, 124)
    header.write('0', 156)
    header.write('ustar\0' + '00', 257, 'latin1')
    header.fill(' ', 148, 156)
    const checksum = header.reduce((sum, byte) => sum + byte, 0)
    header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148)
    const padding = Buffer.alloc((512 - (content.length % 512)) % 512)
    blocks.push(header, content, padding)
  }
  return Buffer.concat([...blocks, Buffer.alloc(1024)])
}

const ARCHIVE = zlib.gzipSync(tar({ LICENSE: Buffer.from('licence'), 'bin/pdfium.dll': LIBRARY }))

// Serves BINARY, or `body`, on 127.0.0.1 and counts the downloads.
async function server(t, body = BINARY) {
  const served = { count: 0 }
  const listener = http.createServer((request, response) => {
    served.count += 1
    response.end(body)
  })
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve))
  t.after(() => listener.close())
  served.url = `http://127.0.0.1:${listener.address().port}/ffmpeg.exe`
  return served
}

function manifest(targets) {
  return {
    sidecars: [{ name: 'FFmpeg', binary: 'ffmpeg', version: '8.1.4', targets }],
  }
}

test('criterion 1: a sidecar whose SHA-256 matches is placed under its Tauri name', async (t) => {
  const binaries = folder(t)
  const served = await server(t)
  const destination = path.join(binaries, binaryName('ffmpeg', TARGET))

  const fetched = await fetchSidecar({ url: served.url, sha256: BINARY_SHA256 }, destination)

  assert.equal(fetched, true)
  assert.deepEqual(fs.readdirSync(binaries), ['ffmpeg-x86_64-pc-windows-msvc.exe'])
  assert.deepEqual(fs.readFileSync(destination), BINARY)
})

test('criterion 1: a sidecar whose SHA-256 does not match fails and leaves nothing behind', async (t) => {
  const binaries = folder(t)
  const served = await server(t)
  const destination = path.join(binaries, binaryName('ffmpeg', TARGET))

  await assert.rejects(fetchSidecar({ url: served.url, sha256: '0'.repeat(64) }, destination), /SHA-256/)

  assert.deepEqual(fs.readdirSync(binaries), [])
})

test('criterion 1: a target with no pinned build fails with a clear message', () => {
  const pinned = manifest({
    'aarch64-apple-darwin': { url: 'https://example.org/ffmpeg', sha256: BINARY_SHA256 },
  })

  assert.throws(() => pinnedSidecars(pinned, TARGET), /pins no build of FFmpeg for x86_64-pc-windows-msvc/)
  assert.throws(() => pinnedSidecars(manifest({}), TARGET), /deps\.yml/)
})

test('criterion 1: a pinned address must use HTTPS and a full SHA-256', () => {
  const plain = manifest({ [TARGET]: { url: 'http://example.org/ffmpeg.exe', sha256: BINARY_SHA256 } })
  const short = manifest({ [TARGET]: { url: 'https://example.org/ffmpeg.exe', sha256: 'abc' } })

  assert.throws(() => pinnedSidecars(plain, TARGET), /HTTPS/)
  assert.throws(() => pinnedSidecars(short, TARGET), /64 hex digits/)
})

test('a sidecar already there and verified is not downloaded again', async (t) => {
  const binaries = folder(t)
  const served = await server(t)
  const destination = path.join(binaries, binaryName('ffmpeg', TARGET))
  const pin = { url: served.url, sha256: BINARY_SHA256 }

  await fetchSidecar(pin, destination)
  const fetchedAgain = await fetchSidecar(pin, destination)

  assert.equal(fetchedAgain, false)
  assert.equal(served.count, 1)
})

test('only Windows binaries get the .exe extension', () => {
  assert.equal(binaryName('qpdf', 'x86_64-pc-windows-msvc'), 'qpdf-x86_64-pc-windows-msvc.exe')
  assert.equal(binaryName('qpdf', 'aarch64-apple-darwin'), 'qpdf-aarch64-apple-darwin')
  assert.equal(binaryName('qpdf', 'x86_64-unknown-linux-gnu'), 'qpdf-x86_64-unknown-linux-gnu')
})

function libraryPin(url, overrides = {}) {
  return {
    url,
    sha256: sha256(ARCHIVE),
    member: 'bin/pdfium.dll',
    librarySha256: LIBRARY_SHA256,
    ...overrides,
  }
}

test('PDF-04: a library whose archive and file match their pins is extracted under its own name', async (t) => {
  const libraries = folder(t)
  const served = await server(t, ARCHIVE)
  const destination = path.join(libraries, 'pdfium.dll')

  const fetched = await fetchLibrary(libraryPin(served.url), destination)

  assert.equal(fetched, true)
  assert.deepEqual(fs.readdirSync(libraries), ['pdfium.dll'])
  assert.deepEqual(fs.readFileSync(destination), LIBRARY)
})

test('PDF-04: an archive or a library whose SHA-256 does not match fails and leaves nothing behind', async (t) => {
  const libraries = folder(t)
  const served = await server(t, ARCHIVE)
  const destination = path.join(libraries, 'pdfium.dll')

  await assert.rejects(
    fetchLibrary(libraryPin(served.url, { sha256: '0'.repeat(64) }), destination),
    /SHA-256/,
  )
  await assert.rejects(
    fetchLibrary(libraryPin(served.url, { librarySha256: '0'.repeat(64) }), destination),
    /bin\/pdfium\.dll has the SHA-256/,
  )
  await assert.rejects(
    fetchLibrary(libraryPin(served.url, { member: 'lib/libpdfium.so' }), destination),
    /holds no lib\/libpdfium\.so/,
  )

  assert.deepEqual(fs.readdirSync(libraries), [])
})

test('PDF-04: a library already there and verified is not downloaded again', async (t) => {
  const libraries = folder(t)
  const served = await server(t, ARCHIVE)
  const destination = path.join(libraries, 'pdfium.dll')

  await fetchLibrary(libraryPin(served.url), destination)
  const fetchedAgain = await fetchLibrary(libraryPin(served.url), destination)

  assert.equal(fetchedAgain, false)
  assert.equal(served.count, 1)
})

test('PDF-04: only prebuilt libraries are fetched, and each must be pinned for the target', () => {
  const pin = libraryPin('https://example.org/pdfium-win-x64.tgz')
  const manifest = {
    libraries: [
      { name: 'libheif', version: '1.0' },
      { name: 'PDFium', version: '1.0', targets: { [TARGET]: pin } },
    ],
  }

  assert.deepEqual(pinnedLibraries(manifest, TARGET), [{ name: 'PDFium', version: '1.0', ...pin }])
  assert.throws(() => pinnedLibraries(manifest, 'aarch64-apple-darwin'), /pins no build of PDFium/)
})

test('PDF-04: a library pin needs HTTPS, two full SHA-256 and a member inside the archive', () => {
  const pinned = (overrides) => ({
    libraries: [
      {
        name: 'PDFium',
        version: '1.0',
        targets: { [TARGET]: libraryPin('https://example.org/a.tgz', overrides) },
      },
    ],
  })

  assert.throws(() => pinnedLibraries(pinned({ url: 'http://example.org/a.tgz' }), TARGET), /HTTPS/)
  assert.throws(() => pinnedLibraries(pinned({ librarySha256: 'abc' }), TARGET), /64 hex digits/)
  assert.throws(() => pinnedLibraries(pinned({ member: '../pdfium.dll' }), TARGET), /relative path/)
  assert.throws(() => pinnedLibraries(pinned({ member: 'bin/..' }), TARGET), /relative path/)
})

test('a file is found in a tar archive by its path, with or without a leading ./', () => {
  const archive = tar({ './lib/libpdfium.so': LIBRARY })

  assert.deepEqual(tarMember(archive, 'lib/libpdfium.so'), LIBRARY)
  assert.throws(() => tarMember(archive, 'libpdfium.so'), /holds no libpdfium\.so/)
})
