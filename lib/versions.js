/**
 * Fabric-only, Minecraft 26.3+ pinned support matrix for mc_scaffold.
 *
 * This fork deliberately keeps one platform (`fabric`) and only versions at or
 * above the 26.3 floor. 26.3 and 26.4 carry coordinates that were verified by
 * a real build. Versions newer than the pinned matrix are resolved from
 * Fabric's metadata by `lib/dynamic-versions.js` and marked unverified; a new
 * release can be promoted to a pinned line by adding one entry here.
 * @module minecraft-dev/lib/versions
 */

import {
  MINECRAFT_MIN_LINE,
  SUPPORTED_PLATFORM,
  SUPPORTED_PLATFORM_LABEL,
  SUPPORTED_PLATFORMS,
  assertSupportedTarget,
} from './support-policy.js'

export { MINECRAFT_MIN_LINE, SUPPORTED_PLATFORM, SUPPORTED_PLATFORMS }

/** Human-readable platform labels for cards and messages. */
export const PLATFORM_LABELS = {
  fabric: SUPPORTED_PLATFORM_LABEL,
}

/**
 * Supported Fabric lines. Each entry is a complete pinned coordinate set; the
 * scaffold never silently borrows one line's coordinates for another version.
 */
export const PLATFORM_LINES = {
  fabric: [
    // 26.3: loader 0.19.5 / Fabric API 0.161.0+26.3, verified 2026-09.
    // Loom stays on the 1.17 line on purpose: 1.18.2 requires the Gradle JVM
    // itself to be Java 25, which would force every user to launch Gradle on 25.
    {
      line: '26.3',
      javaVersion: 25,
      defaultMcVersion: '26.3',
      templateDir: 'fabric-26',
      coords: {
        gradleVersion: '9.5.1',
        loomVersion: '1.17.21',
        loaderVersion: '0.19.5',
        fabricApiVersion: '0.161.0+26.3',
      },
    },
    // 26.4: loader 0.20.1 / Fabric API 0.169.2+26.4, verified 2026-12.
    // Loom 1.19.7 needs Gradle 9.8.0 and a Java 25 Gradle JVM.
    {
      line: '26.4',
      javaVersion: 25,
      defaultMcVersion: '26.4',
      templateDir: 'fabric-26',
      coords: {
        gradleVersion: '9.8.0',
        loomVersion: '1.19.7',
        loaderVersion: '0.20.1',
        fabricApiVersion: '0.169.2+26.4',
      },
    },
  ],
}

/** Java language level for every supported line (MC 26.x requires Java 25). */
export const SUPPORTED_JAVA_VERSION = 25

/**
 * Normalize a Minecraft version string to its major.minor line:
 * "26.3" / "26.3.1" / "26.3.x" → "26.3"; "26.4" → "26.4".
 * @param {string} version - user-supplied Minecraft version.
 * @returns {string} the normalized line, e.g. "26.3".
 */
export function normalizeMcLine(version) {
  const stripped = String(version).replace(/\.x$/i, '')
  const parts = stripped.split('.')
  if (parts.length < 2) return stripped
  return `${parts[0]}.${parts[1]}`
}

/**
 * Resolve the shipped pinned template entry for Fabric + Minecraft 26.3+.
 *
 * Unpinned versions newer than the matrix are handled by `resolveDynamic` in
 * `lib/scaffold.js`; this function only returns statically verified entries.
 * @param {string} platform - must be "fabric".
 * @param {string} minecraftVersion - user-supplied version (full or line).
 * @returns {{ line: string, javaVersion: number, defaultMcVersion: string, templateDir: string, coords: object }}
 */
export function resolveLine(platform, minecraftVersion) {
  assertSupportedTarget(platform, minecraftVersion)
  const entries = PLATFORM_LINES[platform]
  const requested = String(minecraftVersion).replace(/\.x$/i, '')
  // Exact pinned version first: lines can share a prefix and a prefix match
  // must never hand another version's coordinates to the caller.
  const exact = entries.find(entry => entry.defaultMcVersion === requested)
  if (exact) return exact
  const line = normalizeMcLine(requested)
  const entry = entries.find(candidate => candidate.line === line)
  if (!entry) {
    const pinned = entries.map(candidate => candidate.defaultMcVersion).join(', ')
    throw new Error(
      `no pinned ${platform} template for Minecraft ${minecraftVersion}; pinned versions: ${pinned}. `
      + 'Newer releases are resolved dynamically by mc_scaffold (unverified until built).',
    )
  }
  // A full patch version such as 26.3.1 is not the pinned 26.3 coordinate set:
  // let the dynamic path fetch exact metadata instead of silently downgrading.
  if (requested.split('.').length >= 3 && requested !== entry.defaultMcVersion) {
    throw new Error(
      `no pinned ${platform} template for Minecraft ${minecraftVersion}; pinned versions: `
      + `${entries.map(candidate => candidate.defaultMcVersion).join(', ')}`,
    )
  }
  return entry
}

/**
 * Derive the default Java language level for a supported Fabric line.
 * @param {string} platform - must be "fabric".
 * @param {string} minecraftVersion - supported Minecraft version.
 * @returns {number} 25 for the 26.3+ lines.
 */
export function defaultJavaVersion(platform, minecraftVersion) {
  return resolveLine(platform, minecraftVersion).javaVersion
}

/**
 * Derive the statically pinned coordinates for a Fabric version line.
 * @param {string} platform - must be "fabric".
 * @param {string} minecraftVersion - supported Minecraft version.
 * @returns {object} `{ gradleVersion, loomVersion, loaderVersion, fabricApiVersion }`.
 */
export function lineCoords(platform, minecraftVersion) {
  return resolveLine(platform, minecraftVersion).coords ?? {}
}
