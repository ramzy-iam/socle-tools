'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const { pinnedSidecars, binaryName, fetchSidecar } = require('./fetch-deps.js')

const TARGET = 'x86_64-pc-windows-msvc'
const BINARY = Buffer.from('a stand-in for ffmpeg.exe')
const BINARY_SHA256 = crypto.createHash('sha256').update(BINARY).digest('hex')

function folder(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fetch-deps-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return root
}

// Serves BINARY on 127.0.0.1 and counts the downloads.
async function server(t) {
  const served = { count: 0 }
  const listener = http.createServer((request, response) => {
    served.count += 1
    response.end(BINARY)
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
