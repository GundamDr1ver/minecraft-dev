import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { scaffoldProject } from '../lib/scaffold.js'

async function makeTempDir() {
  return mkdtemp(path.join(tmpdir(), 'minecraft-dev-test-'))
}

/** Scaffold a Fabric mod and assert the properties shared by every supported line. */
async function scaffoldPlatform(minecraftVersion, options = {}) {
  const target = await makeTempDir()
  const result = await scaffoldProject({
    platform: 'fabric',
    targetDir: path.join(target, 'my-mod'),
    name: 'my-mod',
    packageName: 'com.example.mymod',
    minecraftVersion,
    ...options,
  })

  assert.equal(result.platform, 'fabric')
  assert.equal(result.minecraftVersion, minecraftVersion.endsWith('.x') ? minecraftVersion.slice(0, -2) : minecraftVersion)
  assert.equal(result.wrapperReady, true)
  assert.ok(result.filesCreated.length >= 7, `filesCreated=${result.filesCreated.length}`)
  assert.equal(result.buildCommand, process.platform === 'win32' ? 'gradlew.bat build' : './gradlew build')

  const mainPath = 'src/main/java/com/example/mymod/MyMod.java'
  assert.ok(result.filesCreated.includes(mainPath), `missing ${mainPath}`)
  const main = await readFile(path.join(result.projectDir, mainPath), 'utf8')
  assert.match(main, /package com\.example\.mymod;/)
  assert.match(main, /implements ModInitializer, ClientModInitializer/)

  for (const rel of ['gradlew', 'gradlew.bat']) {
    assert.ok((await stat(path.join(result.projectDir, rel))).isFile(), `missing ${rel}`)
  }
  const wrapperDir = path.join(result.projectDir, 'gradle', 'wrapper')
  const entries = await readdir(wrapperDir)
  assert.deepEqual(entries.sort(), ['gradle-wrapper.jar', 'gradle-wrapper.properties'])
  assert.ok((await stat(path.join(wrapperDir, 'gradle-wrapper.jar'))).size > 10000)

  const read = rel => readFile(path.join(result.projectDir, rel), 'utf8')
  return { result, target, read, main }
}

test('scaffold fabric 26.3 pins the verified coordinates and a provisioned toolchain', async () => {
  const { target, read } = await scaffoldPlatform('26.3')
  try {
    const build = await read('build.gradle')
    assert.match(build, /net\.fabricmc\.fabric-loom' version "1\.17\.21"/)
    assert.doesNotMatch(build, /fabric-loom-remap/)
    assert.doesNotMatch(build, /^\s*mappings\b/m)
    assert.match(build, /implementation "net\.fabricmc:fabric-loader:0\.19\.5"/)
    assert.match(build, /implementation "net\.fabricmc\.fabric-api:fabric-api:0\.161\.0\+26\.3"/)
    assert.match(build, /languageVersion = JavaLanguageVersion\.of\(25\)/)
    assert.match(await read('settings.gradle'), /foojay-resolver-convention/)

    const modJson = await read('src/main/resources/fabric.mod.json')
    assert.match(modJson, /"id": "my-mod"/)
    assert.match(modJson, /"main": \["com\.example\.mymod\.MyMod"\]/)
    assert.match(modJson, /"fabricloader": ">=0\.19\.5"/)
    assert.match(modJson, /"minecraft": "~26\.3"/)
    assert.match(modJson, /"java": ">=25"/)

    assert.match(await read('gradle/wrapper/gradle-wrapper.properties'), /gradle-9\.5\.1-bin\.zip/)
  } finally {
    await rm(target, { recursive: true, force: true })
  }
})

test('scaffold fabric 26.4 pins loom 1.19.7, Gradle 9.8.0 and the 26.4 coordinates', async () => {
  const { target, read } = await scaffoldPlatform('26.4')
  try {
    const build = await read('build.gradle')
    assert.match(build, /net\.fabricmc\.fabric-loom' version "1\.19\.7"/)
    assert.doesNotMatch(build, /fabric-loom-remap/)
    assert.match(build, /implementation "net\.fabricmc:fabric-loader:0\.20\.1"/)
    assert.match(build, /implementation "net\.fabricmc\.fabric-api:fabric-api:0\.169\.2\+26\.4"/)
    assert.match(build, /languageVersion = JavaLanguageVersion\.of\(25\)/)
    assert.match(await read('gradle/wrapper/gradle-wrapper.properties'), /gradle-9\.8\.0-bin\.zip/)

    const modJson = await read('src/main/resources/fabric.mod.json')
    assert.match(modJson, /"java": ">=25"/)
    assert.match(modJson, /"minecraft": "~26\.4"/)
  } finally {
    await rm(target, { recursive: true, force: true })
  }
})

test('a supported line wildcard resolves to its pinned line default', async () => {
  const { target, result } = await scaffoldPlatform('26.4.x')
  try {
    assert.equal(result.minecraftVersion, '26.4')
    assert.equal(result.resolution, 'pinned')
  } finally {
    await rm(target, { recursive: true, force: true })
  }
})

test('this fork refuses non-Fabric platforms and Minecraft below 26.3 before writing', async () => {
  for (const [platform, version] of [['paper', '26.4'], ['forge', '20.1'], ['fabric', '1.21.8'], ['fabric', '26.2'], ['fabric', '26.x']]) {
    const target = await makeTempDir()
    try {
      const projectDir = path.join(target, 'refused')
      await assert.rejects(
        scaffoldProject({
          platform, targetDir: projectDir, name: 'p', packageName: 'a.b', minecraftVersion: version,
        }),
        /only fabric and Minecraft 26\.3\+ are supported|unsupported platform|invalid Minecraft version/,
      )
      await assert.rejects(stat(projectDir), /ENOENT/)
    } finally {
      await rm(target, { recursive: true, force: true })
    }
  }
})

test('scaffoldProject rejects a non-empty target and leaves it untouched', async () => {
  const target = await makeTempDir()
  const projectDir = path.join(target, 'p')
  try {
    await mkdir(projectDir, { recursive: true })
    await writeFile(path.join(projectDir, 'existing.txt'), 'x')
    await assert.rejects(
      scaffoldProject({ platform: 'fabric', targetDir: projectDir, name: 'p', packageName: 'a.b', minecraftVersion: '26.3' }),
      /not empty/,
    )
    assert.equal(await readFile(path.join(projectDir, 'existing.txt'), 'utf8'), 'x')
  } finally {
    await rm(target, { recursive: true, force: true })
  }
})

test('scaffoldProject cleans up when the signal is already aborted', async () => {
  const target = await makeTempDir()
  const projectDir = path.join(target, 'cancelled')
  try {
    const controller = new AbortController()
    controller.abort()
    await assert.rejects(
      scaffoldProject({ platform: 'fabric', targetDir: projectDir, name: 'cancelled', packageName: 'a.b', minecraftVersion: '26.3', signal: controller.signal }),
      /cancelled/,
    )
    await assert.rejects(stat(projectDir), /ENOENT/)
  } finally {
    await rm(target, { recursive: true, force: true })
  }
})

test('scaffoldProject rejects any Java level other than 25 for Fabric 26.3+', async () => {
  const target = await makeTempDir()
  try {
    await assert.rejects(
      scaffoldProject({ platform: 'fabric', targetDir: path.join(target, 'p'), name: 'p', packageName: 'a.b', minecraftVersion: '26.3', javaVersion: 21 }),
      /Minecraft 26\.3\+ Fabric mods use Java 25/,
    )
  } finally {
    await rm(target, { recursive: true, force: true })
  }
})
