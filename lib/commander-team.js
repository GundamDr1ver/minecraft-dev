// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 sikadi233 (https://github.com/sikadi233-hub/minecraft-dev)

/**
 * Auto-enable Agent Team mode for Sessions using the visible commander preset.
 *
 * Team mode is a Session-log decision (`team/mode`) owned by the live Team
 * service. The fork wants commander Sessions to start with the shared task
 * board switched on, while respecting an explicit user choice to turn it off.
 * We therefore act only when no `team/mode` selection exists in the Session
 * log yet. Once the user toggles the switch, this automation leaves it alone.
 * @module minecraft-dev/lib/commander-team
 */

/** Preset id whose Sessions get team mode automatically. */
export const COMMANDER_PRESET_ID = 'mcdev-commander'

/**
 * Whether a Session's log already records an explicit Team mode choice.
 * @param {object} session - a live Session (or test double).
 * @returns {boolean}
 */
export function hasExplicitTeamMode(session) {
  try {
    const events = typeof session.snapshotEvents === 'function'
      ? session.snapshotEvents()
      : (typeof session.ownEvents === 'function' ? session.ownEvents() : [])
    return events.some(event => event?.type === 'team/mode')
  } catch {
    return false
  }
}

/**
 * Resolve the preset a live Agent is composed under. `composedPreset` is the
 * authoritative live binding; `presetForSession` covers creation before the
 * first recorded selection.
 * @param {object} agentPresets - registry service.
 * @param {object} agent - live Agent.
 * @returns {string | undefined}
 */
export function agentPresetId(agentPresets, agent) {
  try {
    const composed = agentPresets.composedPreset?.(agent.ctx)
    if (composed !== undefined) return composed
  } catch {
    // Fall through to the session-level binding below.
  }
  try {
    return agentPresets.presetForSession?.(agent.session) ?? undefined
  } catch {
    return undefined
  }
}

/**
 * Enable Team mode for one commander Agent when it has no explicit selection.
 * @param {object} ctx - context carrying `agentPresets`, `agentTeams`, `agents`.
 * @param {object} agent - candidate live Agent.
 * @param {object} [options]
 * @param {Set<string>} [options.inFlight] - session ids already being enabled.
 * @param {{ info?: Function, warn?: Function }} [options.logger] - log sink.
 * @returns {Promise<boolean>} true when this call enabled Team mode.
 */
export async function maybeEnableCommanderTeam(ctx, agent, { inFlight = new Set(), logger } = {}) {
  if (!agent || agentPresetId(ctx.agentPresets, agent) !== COMMANDER_PRESET_ID) return false
  if (agent.session?.header?.origin === 'subagent') return false
  if (inFlight.has(agent.id)) return false
  if (ctx.agentTeams.isEnabled(agent)) return false
  // A user who explicitly turned Team off keeps that decision. The check also
  // makes re-running after startup idempotent (the auto-enable log already has
  // a team/mode event).
  if (hasExplicitTeamMode(agent.session)) return false
  inFlight.add(agent.id)
  try {
    await ctx.agentTeams.setEnabled(agent, true)
    logger?.info?.(`minecraft-preset: enabled Agent Team mode for commander session ${agent.id}`)
    return true
  } catch (error) {
    logger?.warn?.(`minecraft-preset: could not enable Agent Team mode for ${agent.id}: ${error.message}`)
    return false
  } finally {
    inFlight.delete(agent.id)
  }
}

/**
 * Subscribe the auto-enable hook to live lifecycle events. The returned
 * disposer removes every listener and the context owns its lifetime.
 * @param {object} ctx - context carrying agentPresets, agentTeams and agents.
 * @param {object} [options]
 * @param {{ info?: Function, warn?: Function }} [options.logger] - log sink.
 * @returns {() => void} disposer.
 */
export function installCommanderTeamAutomation(ctx, { logger } = {}) {
  if (!ctx.agentPresets || !ctx.agentTeams || !ctx.agents) return () => {}
  const inFlight = new Set()
  const maybe = (agent) => {
    void maybeEnableCommanderTeam(ctx, agent, { inFlight, logger })
  }
  const offCreated = ctx.on('agent/created', ({ agent }) => { maybe(agent) })
  const offSelected = ctx.on('agent-preset/selected', (sessionId, presetId) => {
    if (presetId !== COMMANDER_PRESET_ID) return
    maybe(ctx.agents.get(sessionId))
  })
  const offStatus = ctx.on('agent/status', ({ agent, status }) => {
    if (status === 'running') maybe(agent)
  })
  // Existing live sessions (plugin hot-reload or delayed service startup).
  for (const agent of ctx.agents.list?.() ?? []) maybe(agent)
  return () => {
    offCreated?.()
    offSelected?.()
    offStatus?.()
  }
}
