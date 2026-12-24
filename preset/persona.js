// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 sikadi233 (https://github.com/sikadi233-hub/minecraft-dev)

/**
 * Small, pure helpers for composing Agent Preset definitions from the existing
 * preset rows. This fork keeps the old presets as hidden, resident presets and
 * adds exactly one visible commander; the persona row is the place where a
 * role boundary is injected.
 * @module minecraft-dev/preset/persona
 */

/** The persona plugin row used by the bundled presets. */
export const PERSONA_PLUGIN = '@deepseek-ai/dsh-persona'

/**
 * Replace the `{{model}}`-style persona prefix of a preset definition.
 * @param {object} definition - preset definition `{ id, name?, description?, order?, plugins }`.
 * @param {string} prefix - new persona text.
 * @returns {object} a new definition, never mutating the input.
 */
export function replacePersona(definition, prefix) {
  return {
    ...definition,
    plugins: definition.plugins.map((row) => {
      if (row.name !== PERSONA_PLUGIN) return row
      return { ...row, config: { ...(row.config ?? {}), prefix } }
    }),
  }
}

/**
 * Prepend a boundary to every persona row in a definition.
 * @param {object} definition - preset definition to wrap.
 * @param {string} boundary - boundary text that must lead the system prompt.
 * @returns {object} a new definition with the boundary injected.
 */
export function prependBoundary(definition, boundary) {
  return {
    ...definition,
    plugins: definition.plugins.map((row) => {
      if (row.name !== PERSONA_PLUGIN) return row
      const prefix = row.config?.prefix
      if (typeof prefix !== 'string') return row
      return { ...row, config: { ...row.config, prefix: `${boundary}\n\n${prefix}` } }
    }),
  }
}

/**
 * Whether a definition carries the given boundary in a persona row.
 * @param {object} definition - preset definition.
 * @param {string} boundary - boundary text to look for.
 * @returns {boolean}
 */
export function hasBoundary(definition, boundary) {
  return definition.plugins.some(row => row.name === PERSONA_PLUGIN
    && typeof row.config?.prefix === 'string'
    && row.config.prefix.startsWith(boundary))
}
