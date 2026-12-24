import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  DYNAMIC_PLATFORMS,
  buildDynamicCoords,
  dynamicLookupVersion,
  fabricTemplate,
  gradleVersionFor,
  javaVersionFor,
  loomVersionFor,
  parseFabricLoader,
  parseFabricYarn,
  parseModrinthFabricApi,
  resolveDynamic,
} from '../lib/dynamic-versions.js'

const FABRIC_LOADER = JSON.stringify([{ loader: { version: '0.20.2' } }])
const FABRIC_YARN = JSON.stringify([{ version: '26.5.1+build.3' }])
const MODRINTH_API = JSON.stringify([{ version_number: '0.170.0+26.5', game_versions: ['26.5'] }])

/** Fake fetch that answers by URL substring. */
function fakeFetch(routes) {
  return async (url) => {
    for (const [needle, body] of Object.entries(routes)) {
      if (String(url).includes(needle)) {
        return { ok: true, status: 200, text: async () => body }
      }
    }
    return { ok: false, status: 404, text: async () => 'not found' }
  }
}

test('only Minecraft 26.3+ Fabric uses the dynamic path (Java 25)', () => {
  assert.equal(javaVersionFor('26.3'), 25)
  assert.equal(javaVersionFor('26.4'), 25)
  assert.equal(javaVersionFor('26.5'), 25)
  assert.throws(() => javaVersionFor('26.2'), /only fabric and Minecraft 26\.3\+ are supported/)
  assert.throws(() => javaVersionFor('26.x'), /only fabric and Minecraft 26\.3\+ are supported/)
  assert.throws(() => javaVersionFor('1.21.4'), /only fabric and Minecraft 26\.3\+ are supported/)
})

test('the template and builder versions follow the Fabric 26.3/26.4 generations', () => {
  assert.equal(fabricTemplate('26.3'), 'fabric-26')
  assert.equal(fabricTemplate('26.4'), 'fabric-26')
  assert.equal(fabricTemplate('26.5'), 'fabric-26')
  assert.equal(loomVersionFor('26.3'), '1.17.21')
  assert.equal(loomVersionFor('26.4'), '1.19.7')
  assert.equal(loomVersionFor('26.5'), '1.19.7')
  assert.equal(gradleVersionFor('26.3'), '9.5.1')
  assert.equal(gradleVersionFor('26.4'), '9.8.0')
  assert.equal(gradleVersionFor('26.5'), '9.8.0')
})

test('the metadata parsers read the documents the Fabric services publish', () => {
  assert.deepEqual(parseFabricLoader(JSON.parse(FABRIC_LOADER)), ['0.20.2'])
  assert.deepEqual(parseFabricLoader([{ loader: { version: 42 } }, null]), [])
  assert.deepEqual(parseFabricYarn(JSON.parse(FABRIC_YARN)), ['26.5.1+build.3'])
  assert.equal(parseModrinthFabricApi(JSON.parse(MODRINTH_API)), '0.170.0+26.5')
  assert.equal(parseModrinthFabricApi([]), undefined)
})

test('dynamic lookup only accepts a concrete supported version', () => {
  assert.equal(dynamicLookupVersion('26.5'), '26.5')
  assert.throws(() => dynamicLookupVersion('26.5.x'), /concrete Minecraft version/)
  assert.throws(() => dynamicLookupVersion('26.2'), /only fabric and Minecraft 26\.3\+ are supported/)
})

test('Fabric 26.5 resolves loader and API metadata and stays unverified', async () => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'mcdev-dyn-'))
  try {
    const fetchImpl = fakeFetch({
      '/versions/loader/': FABRIC_LOADER,
      'api.modrinth.com': MODRINTH_API,
    })
    const fabric = await resolveDynamic({ platform: 'fabric', minecraftVersion: '26.5', fetchImpl, cacheDir, cacheTtlMs: 0 })
    assert.equal(fabric.templateDir, 'fabric-26')
    assert.equal(fabric.javaVersion, 25)
    assert.equal(fabric.resolution, 'dynamic')
    assert.equal(fabric.unverified, true)
    assert.equal(fabric.coords.loaderVersion, '0.20.2')
    assert.equal(fabric.coords.fabricApiVersion, '0.170.0+26.5')
    assert.equal(fabric.coords.loomVersion, '1.19.7')
    assert.equal(fabric.coords.gradleVersion, '9.8.0')
    assert.deepEqual(fabric.sources, ['meta.fabricmc.net/v2/versions/loader', 'api.modrinth.com/v2/project/fabric-api/version'])
  } finally {
    rmSync(cacheDir, { recursive: true, force: true })
  }
})

test('explicit coordinate overrides are the escape hatch for a new generation', () => {
  assert.deepEqual(buildDynamicCoords({
    mc: '26.6', loader: '0.21.0', fabricApiVersion: '0.180.0+26.6',
    overrides: { loomVersion: '1.20.0', gradleVersion: '9.9.0' },
  }), {
    gradleVersion: '9.9.0', loomVersion: '1.20.0', loaderVersion: '0.21.0', fabricApiVersion: '0.180.0+26.6',
  })
})

test('dynamic resolution refuses a version the metadata cannot confirm', async () => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'mcdev-dyn-'))
  try {
    await assert.rejects(
      () => resolveDynamic({ platform: 'fabric', minecraftVersion: '26.5', fetchImpl: fakeFetch({}), cacheDir, cacheTtlMs: 0 }),
      /could not fetch.*loader/,
    )
    const noApi = fakeFetch({ '/versions/loader/': FABRIC_LOADER, 'api.modrinth.com': '[]' })
    await assert.rejects(
      () => resolveDynamic({ platform: 'fabric', minecraftVersion: '26.5', fetchImpl: noApi, cacheDir, cacheTtlMs: 0 }),
      /Fabric API has no release for Minecraft 26\.5/,
    )
  } finally {
    rmSync(cacheDir, { recursive: true, force: true })
  }
})

test('dynamic resolution covers exactly Fabric', async () => {
  assert.deepEqual(DYNAMIC_PLATFORMS, ['fabric'])
  await assert.rejects(
    () => resolveDynamic({ platform: 'paper', minecraftVersion: '26.5', fetchImpl: fakeFetch({}) }),
    /dynamic resolution covers fabric/,
  )
})
