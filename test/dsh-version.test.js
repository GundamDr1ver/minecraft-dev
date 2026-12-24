import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * DSH compatibility declaration. This fork targets only the 0.3 line.
 */
const REPO = fileURLToPath(new URL('../', import.meta.url))
const pkg = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8'))

const TESTED_LINE = '^0.3.0-rc.1'

test('engines.dsh declares the tested DSH 0.3 line', () => {
  assert.equal(pkg.engines?.dsh, TESTED_LINE)
  assert.doesNotMatch(pkg.engines.dsh, /workspace:/)
})

test('the peer ranges agree with engines.dsh', () => {
  for (const name of ['@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-skill']) {
    assert.equal(pkg.peerDependencies[name], TESTED_LINE, `peerDependencies.${name}`)
  }
})

test('the plugin still declares its host bundle and licence', () => {
  assert.equal(pkg.dsh?.plugin, true)
  assert.equal(pkg.dsh?.kind, 'server')
  assert.equal(pkg.license, 'Apache-2.0')
})

test('the fork keeps a semantic release version', () => {
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
})
