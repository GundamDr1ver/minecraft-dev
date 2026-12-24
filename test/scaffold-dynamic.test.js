import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { scaffoldProject } from '../lib/scaffold.js'

/**
 * Integration of the dynamic path with the real template files: the resolved
 * coordinates must land in the project, and a failure must never silently fall
 * back to a project for a different Minecraft version.
 */

const FABRIC_LOADER = JSON.stringify([{ loader: { version: '0.20.2' } }])
const MODRINTH_API = JSON.stringify([{ version_number: '0.170.0+26.5', game_versions: ['26.5'] }])

function fakeFetch(routes) {
  return async (url) => {
    for (const [needle, body] of Object.entries(routes)) {
      if (String(url).includes(needle)) return { ok: true, status: 200, text: async () => body }
    }
    return { ok: false, status: 404, text: async () => 'not found' }
  }
}

function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'mcdev-scaffold-dyn-'))
  return { root, target: join(root, 'Demo'), cacheDir: join(root, 'cache') }
}

test('an unpinned Fabric 26.5 resolves its coordinates into the project', async () => {
  const { root, target, cacheDir } = workspace()
  try {
    const result = await scaffoldProject({
      platform: 'fabric',
      minecraftVersion: '26.5',
      targetDir: target,
      name: 'demo-mod',
      packageName: 'com.example.demo',
      fetchImpl: fakeFetch({ '/versions/loader/': FABRIC_LOADER, 'api.modrinth.com': MODRINTH_API }),
      cacheDir,
      cacheTtlMs: 0,
    })
    assert.equal(result.resolution, 'dynamic')
    assert.equal(result.unverified, true)
    assert.ok(result.sources.length >= 2)
    const properties = readFileSync(join(target, 'gradle.properties'), 'utf8')
    assert.match(properties, /minecraft_version=26\.5/)
    assert.match(properties, /loader_version=0\.20\.2/)
    assert.match(properties, /fabric_api_version=0\.170\.0\+26\.5/)
    assert.match(properties, /loom_version=1\.19\.7/)
    assert.match(readFileSync(join(target, 'gradle/wrapper/gradle-wrapper.properties'), 'utf8'), /gradle-9\.8\.0-bin\.zip/)
    assert.match(readFileSync(join(target, 'build.gradle'), 'utf8'), /JavaLanguageVersion\.of\(25\)/)
    assert.match(readFileSync(join(target, 'src/main/resources/fabric.mod.json'), 'utf8'), /"minecraft": "~26\.5"/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a Fabric version the metadata cannot confirm fails instead of borrowing a line', async () => {
  const { root, target, cacheDir } = workspace()
  try {
    await assert.rejects(
      () => scaffoldProject({
        platform: 'fabric',
        minecraftVersion: '26.5',
        targetDir: target,
        name: 'demo-mod',
        packageName: 'com.example.demo',
        fetchImpl: fakeFetch({}),
        cacheDir,
        cacheTtlMs: 0,
      }),
      /could not fetch/,
    )
    assert.equal(existsSync(target), false, 'a failed resolution must not leave a project behind')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('old non-Fabric platforms never use the dynamic path', async () => {
  const { root, target, cacheDir } = workspace()
  try {
    await assert.rejects(
      () => scaffoldProject({
        platform: 'paper', minecraftVersion: '26.4', targetDir: target,
        name: 'demo-plugin', packageName: 'com.example.demo', fetchImpl: fakeFetch({}), cacheDir, cacheTtlMs: 0,
      }),
      /unsupported platform/,
    )
  } finally { rmSync(root, { recursive: true, force: true }) }
})
