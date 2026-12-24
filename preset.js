// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 sikadi233 (https://github.com/sikadi233-hub/minecraft-dev)

/**
 * Agent-preset plugin for the mcdev fork.
 *
 * One visible preset, `mcdev-指挥官`, is registered alongside the hidden,
 * resident presets it can delegate to: the four A–D subagent roles, the
 * Blockbench modeler subagent and the original expert/architect presets kept
 * behind the scenes for compatibility. Every hidden definition has the shared
 * boundary injected into its persona.
 *
 * The registry has no `hidden` flag (DSH 0.3), so the roster returned to the
 * UI is filtered at the registry's Remote export while every definition stays
 * registered for subagent binding and explicit selection. Commander Sessions
 * get Agent Team mode enabled on creation unless the user explicitly chose
 * otherwise.
 * @module minecraft-dev/preset
 */

import Schema from '@deepseek-ai/schemastery'
import { registerPresetDefinitions } from './lib/preset-register.js'
import { installPresetVisibilityFilter } from './lib/preset-visibility.js'
import { COMMANDER_PRESET_ID as TEAM_COMMANDER_ID, installCommanderTeamAutomation } from './lib/commander-team.js'
import { HIDDEN_BOUNDARY, buildCommanderPreset } from './preset/mcdev-commander.js'
import { replacePersona, prependBoundary } from './preset/persona.js'
import { buildModelerPreset, MODELER_PRESET_ID } from './preset/mc-modeler.js'
import { minecraftPreset } from './preset/minecraft/rows.js'
import { minecraftArchitectPreset } from './preset/minecraft-architect/rows.js'
import { rolePresets } from './preset/roles.js'

/** Cordis plugin name. */
export const name = 'minecraft-preset'

/** The preset registry is a hard dependency. */
export const inject = ['agentPresets']

/** Deployment switches (kept minimal; the fork's support boundary is not configurable). */
export const Config = Schema.object({
  /** Whether the preset roster filter should keep hidden presets out of the UI. */
  hideInternalPresets: Schema.boolean().default(true),
  /** Whether commander Sessions should auto-enable Agent Team mode. */
  autoEnableCommanderTeam: Schema.boolean().default(true),
})

/** Boundary persona used by the hidden legacy expert presets. */
export const LEGACY_HIDDEN_PERSONA = `${HIDDEN_BOUNDARY}

这是本 fork 的常驻备用专家预设，与 mcdev-指挥官 使用同一套工具集；它不会出现在预设选择器中。你的唯一职责是按指挥官或显式调用者的委派执行 Fabric 26.3+ 工作。不要自行扩大范围，也不要重新解释平台或版本边界。`

/**
 * Every preset definition this package registers, in display order. Exactly
 * one (`mcdev-commander`) is visible; the rest stay resident and hidden.
 */
export const PRESET_DEFINITIONS = [
  buildCommanderPreset(),
  replacePersona(minecraftPreset, LEGACY_HIDDEN_PERSONA),
  replacePersona(minecraftArchitectPreset, `${LEGACY_HIDDEN_PERSONA}\n\n你额外保留 mc_codex 架构工具；只在被明确委派架构任务时使用。`),
  ...rolePresets.map(preset => prependBoundary(preset, HIDDEN_BOUNDARY)),
  buildModelerPreset(),
]

/** The single visible preset id. */
export const VISIBLE_PRESET_ID = 'mcdev-commander'
/** Preset ids that stay registered but are filtered out of the visible roster. */
export const HIDDEN_PRESET_IDS = PRESET_DEFINITIONS.map(definition => definition.id).filter(id => id !== VISIBLE_PRESET_ID)
/** Backwards-compatible alias for tooling that expects the modeler id. */
export const MODELER_ID = MODELER_PRESET_ID

/**
 * Register presets, hide the internal ones from the roster, and enable Team
 * mode for commander Sessions. Never throws into the boot path.
 */
export function apply(ctx, config = {}) {
  const logger = ctx.logger ?? console
  const declared = registerPresetDefinitions({
    registry: ctx.agentPresets,
    definitions: PRESET_DEFINITIONS,
    effect: (body) => ctx.effect(body),
    logger,
  })
  if (!declared) {
    logger.warn('minecraft-preset: the running DSH has no agent preset registry; mcdev presets were not registered')
    return
  }

  if (config.hideInternalPresets !== false) {
    ctx.effect(() => installPresetVisibilityFilter(ctx.agentPresets, { hiddenIds: HIDDEN_PRESET_IDS, logger }))
  }

  if (config.autoEnableCommanderTeam !== false) {
    // Optional on purpose: the preset registry works even when a minimal
    // deployment does not mount Agent Teams. If Teams is available, wait for
    // it through Cordis dependency injection instead of racing startup order.
    ctx.inject(['agentTeams', 'agents'], (teamCtx) => {
      const dispose = installCommanderTeamAutomation(teamCtx, { logger })
      teamCtx.effect(() => dispose)
    })
  }
}

export { TEAM_COMMANDER_ID }
