'use strict'

// Fails when a Rust crate or an npm package has a licence outside the allow list of
// deny.toml, or when cargo-deny finds an advisory or a crate from an unknown source.

const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { ROOT, requireCargoTool, readDenyConfig, isAllowed, npmPackages } = require('./licenses.js')

function main() {
  requireCargoTool('cargo-deny')
  const crates = runCargoDeny(path.join(ROOT, 'Cargo.toml'), ['all'])
  process.stderr.write(crates.stderr)
  if (crates.status !== 0) throw new Error('cargo-deny refused the Rust dependencies (see above).')

  const packages = npmPackages({ productionOnly: false })
  const refused = refusedPackages(packages, readDenyConfig().allowedLicenses)
  if (refused.length > 0) {
    const lines = refused.map((item) => `  ${item.name} ${item.versions.join(', ')}: ${item.license}`)
    throw new Error(`npm packages with a licence outside the allow list of deny.toml:\n${lines.join('\n')}`)
  }
  console.log(`npm licences ok: ${packages.length} packages.`)
}

function runCargoDeny(manifestPath, checks) {
  const args = ['deny', '--locked', '--manifest-path', manifestPath, '--config', path.join(ROOT, 'deny.toml')]
  args.push('check', '--hide-inclusion-graph', ...checks)
  return spawnSync('cargo', args, { encoding: 'utf8' })
}

function refusedPackages(packages, allowedLicenses) {
  return packages.filter((item) => !isAllowed(item.license, allowedLicenses))
}

module.exports = { runCargoDeny, refusedPackages }

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
