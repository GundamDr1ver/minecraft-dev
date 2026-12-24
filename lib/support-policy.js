// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 sikadi233 (https://github.com/sikadi233-hub/minecraft-dev)

/**
 * The deliberate product boundary of this fork: Fabric only, Minecraft 26.3+.
 *
 * Version policy lives in one place so `mc_scaffold`, the dynamic resolver and
 * the documentation cannot drift into supporting different ranges. Adding a
 * newer Minecraft line means adding pinned coordinates in `versions.js` (and
 * keeping this floor unchanged); versions newer than the pinned matrix may be
 * resolved from Fabric's metadata and are explicitly marked unverified.
 * @module minecraft-dev/lib/support-policy
 */

/** The only supported mod loader. */
export const SUPPORTED_PLATFORM = 'fabric'

/** All supported platforms (kept array-shaped for tool enums and docs). */
export const SUPPORTED_PLATFORMS = [SUPPORTED_PLATFORM]

/** Human-readable label for the supported platform. */
export const SUPPORTED_PLATFORM_LABEL = 'Fabric mod'

/** Oldest supported Minecraft line, inclusive. */
export const MINECRAFT_MIN_LINE = '26.3'

/** Human-readable one-line support statement used by errors and docs. */
export const SUPPORT_STATEMENT = `only ${SUPPORTED_PLATFORM} and Minecraft ${MINECRAFT_MIN_LINE}+ are supported`

/**
 * Parse a Minecraft version (full or line form) into comparable numbers.
 * A trailing `.x` is treated as a line wildcard; the wildcard contributes 0 to
 * comparison, so `26.x` compares as `26.0` and is below the 26.3 floor.
 * @param {string} version - e.g. "26.3", "26.4.1", "26.4.x".
 * @returns {{ parts: [number, number, number], wildcard: boolean }}
 */
export function parseMcVersion(version) {
  const text = String(version).trim()
  const wildcard = /\.x$/i.test(text)
  const clean = text.replace(/\.x$/i, '')
  const values = clean.split('.').map(Number)
  if (values.length < 2 || values.length > 3 || values.some(value => !Number.isInteger(value) || value < 0)) {
    throw new Error(`invalid Minecraft version ${JSON.stringify(version)}: use e.g. 26.3, 26.4, 26.4.1 or 26.4.x`)
  }
  return { parts: [values[0], values[1], values[2] ?? 0], wildcard }
}

/**
 * Compare two Minecraft versions numerically.
 * @param {string} left - version or line.
 * @param {string} right - version or line.
 * @returns {number} negative, zero or positive.
 */
export function compareMcVersions(left, right) {
  const a = parseMcVersion(left).parts
  const b = parseMcVersion(right).parts
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index]
  }
  return 0
}

/**
 * Whether a version is inside this fork's supported range.
 * `26.x` is intentionally false because the wildcard includes 26.1 and 26.2.
 * @param {string} version - full or line Minecraft version.
 * @returns {boolean}
 */
export function isSupportedMcVersion(version) {
  try {
    return compareMcVersions(version, MINECRAFT_MIN_LINE) >= 0
  } catch {
    return false
  }
}

/**
 * Whether the platform is the only supported one.
 * @param {string} platform - platform key.
 * @returns {boolean}
 */
export function isSupportedPlatform(platform) {
  return platform === SUPPORTED_PLATFORM
}

/**
 * Throw a stable, actionable error unless this is a Fabric 26.3+ request.
 * @param {string} platform - platform key.
 * @param {string} minecraftVersion - full or line Minecraft version.
 */
export function assertSupportedTarget(platform, minecraftVersion) {
  if (!isSupportedPlatform(platform)) {
    throw new Error(`unsupported platform ${JSON.stringify(platform)}: ${SUPPORT_STATEMENT}`)
  }
  if (!isSupportedMcVersion(minecraftVersion)) {
    throw new Error(`unsupported Minecraft version ${JSON.stringify(minecraftVersion)}: ${SUPPORT_STATEMENT}`)
  }
}

/**
 * Sort two Minecraft versions newest first (useful for docs and future-line
 * assertions without relying on locale collation).
 * @param {string} a - first version.
 * @param {string} b - second version.
 * @returns {number}
 */
export function compareMcVersionsDescending(a, b) {
  return compareMcVersions(b, a)
}
