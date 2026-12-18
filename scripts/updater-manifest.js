'use strict'

// Run by release.yml once the installers of a version are built: prints the update file the app
// checks (`latest.json`, ARCHITECTURE §10.3). For each target, the update package built with
// `createUpdaterArtifacts`, its signature (the `.sig` next to it, made with the updater key) and
// its size, which the app shows before downloading. The packages are the release's own files.
//
//   node scripts/updater-manifest.js <version> <folder with the release files> <owner/repo>

const fs = require('node:fs')
const path = require('node:path')

// The update package of each target the app ships, by the name the release workflow gives it.
const PACKAGES = {
  'windows-x86_64': /-setup\.exe$/,
  'darwin-aarch64': /_aarch64\.app\.tar\.gz$/,
  'darwin-x86_64': /_x86_64\.app\.tar\.gz$/,
  'linux-x86_64': /\.AppImage$/,
}

function platformEntry(target, files, folder, baseUrl) {
  const matches = files.filter((file) => PACKAGES[target].test(file))
  if (matches.length !== 1) {
    throw new Error(`Expected one update package for ${target}, found ${matches.length}`)
  }
  const [file] = matches
  if (!files.includes(`${file}.sig`)) {
    throw new Error(`${file} has no signature`)
  }
  return {
    signature: fs.readFileSync(path.join(folder, `${file}.sig`), 'utf8').trim(),
    url: `${baseUrl}/${encodeURIComponent(file)}`,
    size: fs.statSync(path.join(folder, file)).size,
  }
}

function buildManifest(version, folder, repo, now = new Date()) {
  const tag = `v${version}`
  const files = fs.readdirSync(folder)
  const baseUrl = `https://github.com/${repo}/releases/download/${tag}`
  const platforms = {}
  for (const target of Object.keys(PACKAGES)) {
    platforms[target] = platformEntry(target, files, folder, baseUrl)
  }
  return {
    version,
    notes: `https://github.com/${repo}/releases/tag/${tag}`,
    pub_date: now.toISOString(),
    platforms,
  }
}

function main([version, folder, repo]) {
  if (!version || !folder || !repo) {
    throw new Error('Usage: updater-manifest.js <version> <folder> <owner/repo>')
  }
  process.stdout.write(`${JSON.stringify(buildManifest(version, folder, repo), null, 2)}\n`)
}

module.exports = { buildManifest }

if (require.main === module) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
