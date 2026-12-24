// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 sikadi233 (https://github.com/sikadi233-hub/minecraft-dev)

/**
 * Hide internal presets from the Agent Preset roster without unregistering
 * them. The registry's public roster (the Remote `agentPresets.list`) is the
 * only list the picker and settings section read; `readDocument`, `resolve`,
 * `select` and subagent bindings continue to see every hidden definition.
 *
 * DSH 0.3 exposes no first-class `hidden` flag on an Agent Preset, so this
 * module wraps the registry instance's `remoteExportList` method. The gateway
 * looks the implementation up on the receiver for every call, which makes the
 * wrapper a narrowly scoped and reversible adapter. If a future DSH adds a
 * roster filter or changes dispatch, the wrapper fails open (returns the
 * original roster) rather than hiding all presets.
 * @module minecraft-dev/lib/preset-visibility
 */

/**
 * Filter a roster payload by hidden preset ids, preserving every other field.
 * @param {{ presets?: Array<{ id: string }> }} roster - original roster payload.
 * @param {Iterable<string>} hiddenIds - preset ids to hide.
 * @returns {{ presets: Array<{ id: string }> }} filtered roster.
 */
export function filterPresetRoster(roster, hiddenIds) {
  const hidden = hiddenIds instanceof Set ? hiddenIds : new Set(hiddenIds)
  const presets = Array.isArray(roster?.presets) ? roster.presets : []
  return { ...roster, presets: presets.filter(preset => !hidden.has(preset.id)) }
}

/**
 * Wrap `registry.remoteExportList` so hidden presets stay registered for
 * subagents but never appear in the selectable roster.
 * @param {object} registry - the live `agentPresets` service.
 * @param {object} options
 * @param {Iterable<string>} options.hiddenIds - presets to keep out of the roster.
 * @param {{ warn: Function }} [options.logger] - optional warning sink.
 * @returns {() => void} disposer that restores the original method.
 */
export function installPresetVisibilityFilter(registry, { hiddenIds, logger } = {}) {
  if (!registry || typeof registry.remoteExportList !== 'function') {
    logger?.warn?.('minecraft-preset: this DSH agent preset registry has no remoteExportList; preset hiding is unavailable')
    return () => {}
  }
  const original = registry.remoteExportList
  const hidden = new Set(hiddenIds ?? [])
  if (hidden.size === 0) return () => {}

  const wrapped = async function remoteExportListWithHiddenPresets(...args) {
    const roster = await original.apply(this, args)
    return filterPresetRoster(roster, hidden)
  }
  try {
    registry.remoteExportList = wrapped
  } catch (error) {
    logger?.warn?.(`minecraft-preset: could not hide presets from the roster: ${error.message}`)
    return () => {}
  }
  return () => {
    if (registry.remoteExportList === wrapped) registry.remoteExportList = original
  }
}
