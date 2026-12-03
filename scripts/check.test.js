'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { selectedGroupNames, matchesPath } = require('./check.js')

test('a Rust change selects only rust', () => {
  assert.deepEqual(selectedGroupNames(['crates/engine/src/lib.rs']), ['rust'])
  assert.deepEqual(selectedGroupNames(['app/src-tauri/src/main.rs']), ['rust'])
  assert.deepEqual(selectedGroupNames(['Cargo.toml']), ['rust'])
  assert.deepEqual(selectedGroupNames(['Cargo.lock']), ['rust', 'scripts'])
  assert.deepEqual(selectedGroupNames(['deny.toml']), ['rust'])
})

test('a UI change selects only ui', () => {
  assert.deepEqual(selectedGroupNames(['app/ui/src/App.tsx']), ['ui'])
  assert.deepEqual(selectedGroupNames(['app/ui/src/lib/bindings.ts']), ['ui'])
})

test('a scripts change selects only scripts', () => {
  assert.deepEqual(selectedGroupNames(['scripts/check.js']), ['scripts'])
  assert.deepEqual(selectedGroupNames(['deps/sidecars.json']), ['scripts'])
  assert.deepEqual(selectedGroupNames(['package.json']), ['scripts'])
  assert.deepEqual(selectedGroupNames(['pnpm-lock.yaml']), ['scripts'])
})

test('locales select ui and scripts, Cargo.lock selects rust and scripts', () => {
  assert.deepEqual(selectedGroupNames(['locales/en/main.ftl']), ['ui', 'scripts'])
  assert.deepEqual(selectedGroupNames(['Cargo.lock']), ['rust', 'scripts'])
})

test('selected groups keep the canonical order rust, ui, scripts', () => {
  assert.deepEqual(
    selectedGroupNames(['scripts/check.js', 'crates/engine/src/lib.rs', 'app/ui/src/App.tsx']),
    ['rust', 'ui', 'scripts'],
  )
})

test('only Markdown and docs changes select no group', () => {
  assert.deepEqual(selectedGroupNames(['docs/dev/DEVELOPMENT.md']), [])
  assert.deepEqual(selectedGroupNames(['README.md']), [])
  assert.deepEqual(selectedGroupNames(['crates/engine/README.md']), [])
})

test('a file no group covers selects no group', () => {
  assert.deepEqual(selectedGroupNames(['.gitignore']), [])
})

test('a directory prefix matches files below it, a file matches only itself', () => {
  assert.equal(matchesPath('crates/engine/src/lib.rs', ['crates/']), true)
  assert.equal(matchesPath('crates/engine/src/lib.rs', ['app/src-tauri/']), false)
  assert.equal(matchesPath('Cargo.toml', ['Cargo.toml']), true)
  assert.equal(matchesPath('Cargo.lock', ['Cargo.toml']), false)
})
