import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PLATFORM_LABELS,
  PLATFORM_LINES,
  SUPPORTED_PLATFORMS,
  defaultJavaVersion,
  lineCoords,
  normalizeMcLine,
  resolveLine,
} from '../lib/versions.js'
import {
  MINECRAFT_MIN_LINE,
  SUPPORTED_PLATFORM,
  assertSupportedTarget,
  compareMcVersions,
  isSupportedMcVersion,
} from '../lib/support-policy.js'

test('this fork supports exactly one platform: Fabric', () => {
  assert.equal(SUPPORTED_PLATFORM, 'fabric')
  assert.deepEqual(SUPPORTED_PLATFORMS, ['fabric'])
  assert.deepEqual(Object.keys(PLATFORM_LINES), ['fabric'])
  assert.deepEqual(PLATFORM_LABELS, { fabric: 'Fabric mod' })
})

test('the Minecraft floor is 26.3 and comparison is numeric, not lexical', () => {
  assert.equal(MINECRAFT_MIN_LINE, '26.3')
  assert.equal(isSupportedMcVersion('26.3'), true)
  assert.equal(isSupportedMcVersion('26.4'), true)
  assert.equal(isSupportedMcVersion('26.4.1'), true)
  assert.equal(isSupportedMcVersion('26.10'), true)
  assert.equal(isSupportedMcVersion('26.2'), false)
  assert.equal(isSupportedMcVersion('26.x'), false, '26.x includes 26.1 and 26.2 and must not pass')
  assert.equal(isSupportedMcVersion('1.21.8'), false)
  assert.equal(isSupportedMcVersion('1.7.10'), false)
  assert.ok(compareMcVersions('26.10', '26.4') > 0)
  assert.ok(compareMcVersions('26.3', '26.2') > 0)
  assert.equal(compareMcVersions('26.4.x', '26.4'), 0)
})

test('only Fabric 26.3+ reaches the scaffold policy check', () => {
  assert.doesNotThrow(() => assertSupportedTarget('fabric', '26.3'))
  assert.doesNotThrow(() => assertSupportedTarget('fabric', '26.5'))
  assert.throws(() => assertSupportedTarget('fabric', '26.2'), /only fabric and Minecraft 26\.3\+ are supported/)
  assert.throws(() => assertSupportedTarget('fabric', '26.x'), /only fabric and Minecraft 26\.3\+ are supported/)
  for (const platform of ['paper', 'spigot', 'forge', 'neoforge']) {
    assert.throws(() => assertSupportedTarget(platform, '26.4'), /unsupported platform/)
  }
})

test('pinned 26.3 and 26.4 lines carry the verified coordinate sets', () => {
  const a = resolveLine('fabric', '26.3')
  assert.equal(a.line, '26.3')
  assert.equal(a.javaVersion, 25)
  assert.equal(a.defaultMcVersion, '26.3')
  assert.equal(a.templateDir, 'fabric-26')
  assert.deepEqual(a.coords, {
    gradleVersion: '9.5.1', loomVersion: '1.17.21', loaderVersion: '0.19.5', fabricApiVersion: '0.161.0+26.3',
  })

  const b = resolveLine('fabric', '26.4')
  assert.equal(b.line, '26.4')
  assert.equal(b.javaVersion, 25)
  assert.deepEqual(b.coords, {
    gradleVersion: '9.8.0', loomVersion: '1.19.7', loaderVersion: '0.20.1', fabricApiVersion: '0.169.2+26.4',
  })
  assert.equal(defaultJavaVersion('fabric', '26.3'), 25)
  assert.equal(defaultJavaVersion('fabric', '26.4'), 25)
  assert.deepEqual(lineCoords('fabric', '26.4'), b.coords)
})

test('a line wildcard resolves only to a pinned line; unpinned versions are left to the dynamic path', () => {
  assert.equal(normalizeMcLine('26.3.1'), '26.3')
  assert.equal(normalizeMcLine('26.4.x'), '26.4')
  assert.equal(resolveLine('fabric', '26.4.x').defaultMcVersion, '26.4')
  assert.throws(() => resolveLine('fabric', '26.5'), /no pinned fabric template.*26\.3, 26\.4/s)
  assert.throws(() => resolveLine('fabric', '26.3.1'), /no pinned fabric template/)
})

test('the support floor is enforced before legacy platform lookup', () => {
  assert.throws(() => resolveLine('fabric', '1.21.8'), /only fabric and Minecraft 26\.3\+ are supported/)
  assert.throws(() => resolveLine('paper', '26.4'), /unsupported platform.*only fabric/)
})
