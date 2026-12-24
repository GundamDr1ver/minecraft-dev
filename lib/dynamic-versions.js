// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 sikadi233 (https://github.com/sikadi233-hub/minecraft-dev)

/**
 * Dynamic version resolution for Fabric releases newer than the pinned matrix.
 *
 * The pinned matrix in `lib/versions.js` stays the default because every line
 * there was verified with a real build. This module answers the other question,
 * "what coordinates does a just-released 26.x need?", by reading the same
 * metadata Fabric's own tooling reads:
 *
 * - `meta.fabricmc.net` for the Fabric Loader build for the requested Minecraft version.
 * - Modrinth for the Fabric API build that targets that version.
 *
 * Loom and Gradle are not resolved from the network: they are Gradle plugins,
 * and the 26.4 generation requires Gradle's JVM to be Java 25. Their defaults
 * come from the generation table below and can be overridden per call when a
 * new release needs a newer toolchain. A dynamic project is marked
 * `unverified`: it has not been through the pinned build verification.
 *
 * Parsers are pure functions over raw documents so tests never need the
 * network; `resolveDynamic` takes `fetchImpl`, `cacheDir` and `cacheTtlMs`.
 *
 * @module minecraft-dev/lib/dynamic-versions
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SUPPORTED_PLATFORM, assertSupportedTarget, compareMcVersions, parseMcVersion } from './support-policy.js'

const REPO = fileURLToPath(new URL('../', import.meta.url))

/** Platforms this module can resolve. Fabric is the only supported platform. */
export const DYNAMIC_PLATFORMS = [SUPPORTED_PLATFORM]

/** Where a dynamic result came from, for the card and the README. */
export const SOURCES = {
  fabricLoader: 'meta.fabricmc.net/v2/versions/loader',
  fabricApi: 'api.modrinth.com/v2/project/fabric-api/version',
}

/** Java language level for every supported Fabric 26.3+ project. */
export const JAVA_VERSION = 25

/**
 * Java language level for a supported Minecraft version.
 * @param {string} mc - Minecraft version.
 * @returns {number} 25 for 26.3+; throws for older versions.
 */
export function javaVersionFor(mc) {
  assertSupportedTarget(SUPPORTED_PLATFORM, mc)
  return JAVA_VERSION
}

/** Template directory for a supported Fabric version. */
export function fabricTemplate(mc) {
  assertSupportedTarget(SUPPORTED_PLATFORM, mc)
  return 'fabric-26'
}

/**
 * Loom version per Fabric generation.
 *
 * 26.3 stays on Loom 1.17.21 so Gradle can run on an older JVM. 26.4+ needs
 * Loom 1.19.x with Gradle 9.8.0 (a Java 25 Gradle JVM). A future generation can
 * override this through `resolveDynamic({ overrides: { loomVersion } })`.
 * @param {string} mc - supported Minecraft version.
 * @returns {string} Loom plugin version.
 */
export function loomVersionFor(mc) {
  assertSupportedTarget(SUPPORTED_PLATFORM, mc)
  return compareMcVersions(mc, '26.4') >= 0 ? '1.19.7' : '1.17.21'
}

/**
 * Gradle wrapper version per Fabric generation.
 * @param {string} mc - supported Minecraft version.
 * @returns {string} Gradle wrapper version.
 */
export function gradleVersionFor(mc) {
  assertSupportedTarget(SUPPORTED_PLATFORM, mc)
  return compareMcVersions(mc, '26.4') >= 0 ? '9.8.0' : '9.5.1'
}

/** Fabric loader versions from `meta.fabricmc.net/v2/versions/loader/<mc>`. */
export function parseFabricLoader(json) {
  const entries = Array.isArray(json) ? json : []
  return entries
    .filter(entry => entry && entry.loader && typeof entry.loader.version === 'string')
    .map(entry => entry.loader.version)
}

/** Yarn versions from `meta.fabricmc.net/v2/versions/yarn/<mc>`. */
export function parseFabricYarn(json) {
  const entries = Array.isArray(json) ? json : []
  return entries.map(entry => entry && entry.version).filter(version => typeof version === 'string')
}

/** Newest Fabric API build from a Modrinth version list for one game version. */
export function parseModrinthFabricApi(json) {
  const entries = Array.isArray(json) ? json : []
  const candidates = entries
    .filter(entry => entry && Array.isArray(entry.game_versions))
    .map(entry => entry.version_number)
    .filter(version => typeof version === 'string')
  return candidates[0] ?? undefined
}

/** Cached document fetcher: network first, disk second, with a short TTL. */
function createFetcher(options) {
  const cacheDir = options.cacheDir ?? join(REPO, '.cache', 'dynamic')
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? 20_000
  return async (url, cacheKey) => {
    const cacheFile = join(cacheDir, `${cacheKey}.json`)
    const fresh = options.cacheTtlMs === 0
    if (!fresh && existsSync(cacheFile) && Date.now() - Number(JSON.parse(readFileSync(cacheFile, 'utf8')).at) < (options.cacheTtlMs ?? 6 * 3_600_000)) {
      return JSON.parse(readFileSync(cacheFile, 'utf8')).body
    }
    let lastError
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) })
        if (!response.ok) throw new Error(`${url} → HTTP ${response.status}`)
        const text = await response.text()
        mkdirSync(cacheDir, { recursive: true })
        writeFileSync(cacheFile, JSON.stringify({ at: Date.now(), url, body: text }), 'utf8')
        return text
      } catch (error) {
        lastError = error
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)))
      }
    }
    if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8')).body
    throw new Error(`could not fetch ${url}: ${lastError?.message ?? 'unknown error'}`)
  }
}

/**
 * Choose the coordinate set for a dynamic Fabric version. Values supplied in
 * `overrides` win, which is the escape hatch for a release that needs a newer
 * Loom/Gradle before this package ships a new pinned line.
 * @param {object} options - mc, loader, fabricApiVersion and optional overrides.
 * @returns {{ gradleVersion: string, loomVersion: string, loaderVersion: string, fabricApiVersion: string }}
 */
export function buildDynamicCoords({ mc, loader, fabricApiVersion, overrides = {} }) {
  return {
    gradleVersion: overrides.gradleVersion ?? gradleVersionFor(mc),
    loomVersion: overrides.loomVersion ?? loomVersionFor(mc),
    loaderVersion: overrides.loaderVersion ?? loader,
    fabricApiVersion: overrides.fabricApiVersion ?? fabricApiVersion,
  }
}

/**
 * Validate that a version names a real supported Fabric release: a full
 * numeric version, not a wildcard, at or above the 26.3 floor.
 * @param {string} minecraftVersion - version from the caller.
 * @returns {string} the version with any trailing `.x` removed for lookup.
 */
export function dynamicLookupVersion(minecraftVersion) {
  const { wildcard } = parseMcVersion(minecraftVersion)
  if (wildcard) {
    throw new Error(`dynamic resolution needs a concrete Minecraft version, not ${JSON.stringify(minecraftVersion)}`)
  }
  assertSupportedTarget(SUPPORTED_PLATFORM, minecraftVersion)
  return String(minecraftVersion).trim()
}

/**
 * Resolve Fabric Loader and Fabric API coordinates for a version that is not
 * in the pinned matrix.
 * @param {object} options - minecraftVersion, optional fetchImpl/cache/overrides.
 * @returns {Promise<object>} `{ templateDir, javaVersion, coords, resolution, unverified, sources }`.
 */
export async function resolveDynamic(options) {
  const { platform } = options
  if (!DYNAMIC_PLATFORMS.includes(platform)) {
    throw new Error(`dynamic resolution covers ${DYNAMIC_PLATFORMS.join('/')}; ${platform} versions are not supported`)
  }
  const mc = dynamicLookupVersion(options.minecraftVersion)
  const javaVersion = javaVersionFor(mc)
  const fetchText = createFetcher(options)
  const sources = []

  const loaderJson = await fetchText(`https://meta.fabricmc.net/v2/versions/loader/${mc}`, `fabric-loader-${mc}`)
  const apiJson = await fetchText(`https://api.modrinth.com/v2/project/fabric-api/version?game_versions=${encodeURIComponent(JSON.stringify([mc]))}`, `fabric-api-${mc}`)
  sources.push(SOURCES.fabricLoader, SOURCES.fabricApi)
  const loader = parseFabricLoader(JSON.parse(loaderJson))[0]
  const fabricApiVersion = parseModrinthFabricApi(JSON.parse(apiJson))
  if (!loader) throw new Error(`Fabric publishes no loader for Minecraft ${mc} (${SOURCES.fabricLoader})`)
  if (!fabricApiVersion) throw new Error(`Fabric API has no release for Minecraft ${mc} (${SOURCES.fabricApi})`)

  return {
    templateDir: fabricTemplate(mc),
    javaVersion,
    coords: buildDynamicCoords({ mc, loader, fabricApiVersion, overrides: options.overrides }),
    resolution: 'dynamic',
    unverified: true,
    sources,
  }
}
