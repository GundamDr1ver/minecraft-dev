import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/**
 * This fork targets exactly one DSH line: 0.3. If DSH ships 0.4, add its caret
 * range in package.json and here, then boot a scratch profile to verify the gate.
 */
const REPO = fileURLToPath(new URL('../', import.meta.url))

const RUNTIME_LINES = [
  { line: '0.3.0', declared: '^0.3.0-rc.1', verified: '0.3.0-rc.5' },
]

const pkg = JSON.parse(await readFile(`${REPO}package.json`, 'utf8'))
const readme = await readFile(`${REPO}README.md`, 'utf8')

test('the dsh peers enumerate exactly the supported lines', () => {
  const expected = RUNTIME_LINES.map(entry => entry.declared).join(' || ')
  for (const dependency of ['@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-skill']) {
    assert.equal(pkg.peerDependencies[dependency], expected, `${dependency} must enumerate every supported line, in order`)
  }
})

test('the dsh peers cover the runtime version each line was verified on', () => {
  for (const { declared, verified } of RUNTIME_LINES) {
    const minor = value => value.replace(/^\^/, '').split('-')[0].split('.').slice(0, 2).join('.')
    assert.equal(minor(declared), minor(verified), `${declared} must cover ${verified}`)
  }
})

test('cordis and schemastery are not line-gated by the runtime check', () => {
  assert.equal(pkg.peerDependencies['@deepseek-ai/cordis'], '^4.0.1')
  assert.equal(pkg.peerDependencies['@deepseek-ai/schemastery'], '^3.18.1')
})

test('the README states the verified DSH line and warns about the compatibility gate', () => {
  for (const { verified } of RUNTIME_LINES) {
    assert.ok(readme.includes(verified), `README must name the supported dsh version ${verified}`)
  }
  assert.ok(
    readme.includes('evaluatePluginCompatibility') || readme.includes('兼容性门禁'),
    'README must warn that DSH refuses plugins whose peers miss its line',
  )
  assert.ok(readme.includes('engines.dsh'), 'README must mention engines.dsh')
})
