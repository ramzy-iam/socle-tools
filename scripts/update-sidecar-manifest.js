'use strict'

// Run by deps.yml once it has published a deps-<date> release: points deps/sidecars.json at it.
// Each sidecar gets the version that was built (`<BINARY>_VERSION` in deps/sources.sh) and, per
// target, the address and SHA-256 of its binary (from the sums of the release's binaries, one
// `<sha256>  <binary>-<target>[.exe]` line each). A sidecar with its own `source` (yt-dlp) is pinned
// from its upstream release, not built by deps.yml, and is left as it is.
//
//   node scripts/update-sidecar-manifest.js <release page> <sums of the binaries>

const fs = require('node:fs')
const path = require('node:path')
const { ROOT } = require('./licenses.js')
const { DEPS_RELEASE } = require('./third-party-licenses.js')

const MANIFEST = path.join(ROOT, 'deps', 'sidecars.json')
const SOURCES = path.join(ROOT, 'deps', 'sources.sh')

function main([release, sumsFile]) {
  if (!release || !sumsFile) throw new Error('Usage: update-sidecar-manifest.js <release page> <sums file>')
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))
  const updated = updateManifest(manifest, {
    release,
    sums: parseSums(fs.readFileSync(sumsFile, 'utf8')),
    versions: parseSources(fs.readFileSync(SOURCES, 'utf8')),
  })
  fs.writeFileSync(MANIFEST, `${JSON.stringify(updated, null, 2)}\n`)
  console.log(`Updated ${path.relative(ROOT, MANIFEST)} for ${release}`)
}

function updateManifest(manifest, { release, sums, versions }) {
  if (!DEPS_RELEASE.test(release)) throw new Error(`${release} is not the address of a deps-<date> release`)
  const downloads = release.replace('/releases/tag/', '/releases/download/')
  const sidecars = manifest.sidecars.map((sidecar) => {
    if (sidecar.source) return sidecar
    const version = versions[`${sidecar.binary.toUpperCase()}_VERSION`]
    if (!version) throw new Error(`deps/sources.sh has no version for ${sidecar.binary}`)
    const targets = {}
    for (const [file, sha256] of sums) {
      if (!file.startsWith(`${sidecar.binary}-`)) continue
      const target = file.slice(sidecar.binary.length + 1).replace(/\.exe$/, '')
      targets[target] = { url: `${downloads}/${file}`, sha256 }
    }
    if (Object.keys(targets).length === 0) throw new Error(`The release has no build of ${sidecar.name}`)
    return { ...sidecar, version, targets }
  })
  return { ...manifest, sourceRelease: release, sidecars }
}

function parseSums(text) {
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const match = /^([0-9a-f]{64}) [ *]([^/\\]+)$/.exec(line.trim())
      if (!match) throw new Error(`Not a SHA-256 sum line: ${line}`)
      return [match[2], match[1]]
    })
}

// `NAME=value` lines; comments and blank lines are skipped.
function parseSources(text) {
  const values = {}
  for (const line of text.split('\n')) {
    const match = /^([A-Z0-9_]+)=(\S+)$/.exec(line.trim())
    if (match) values[match[1]] = match[2]
  }
  return values
}

module.exports = { updateManifest, parseSums, parseSources }

if (require.main === module) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
