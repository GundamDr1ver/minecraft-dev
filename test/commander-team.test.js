import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  COMMANDER_PRESET_ID,
  agentPresetId,
  hasExplicitTeamMode,
  installCommanderTeamAutomation,
  maybeEnableCommanderTeam,
} from '../lib/commander-team.js'

function commander(overrides = {}) {
  return {
    id: 'session-1',
    ctx: { id: 'session-1' },
    session: { header: { origin: 'user' }, snapshotEvents: () => [] },
    ...overrides,
  }
}

function harness({ preset = COMMANDER_PRESET_ID, enabled = false, explicit = false, fail = false } = {}) {
  const state = { enabled, calls: 0, fail, events: [] }
  const agent = commander({ session: { header: { origin: 'user' }, snapshotEvents: () => explicit ? [{ type: 'team/mode' }] : [] } })
  const ctx = {
    agentPresets: { composedPreset: () => preset },
    agentTeams: {
      isEnabled: () => state.enabled,
      setEnabled: async (_agent, value) => { state.calls += 1; if (state.fail) throw new Error('team unavailable'); state.enabled = value },
    },
    agents: { list: () => [agent] },
  }
  return { ctx, agent, state }
}

test('hasExplicitTeamMode detects a logged choice through either event source', () => {
  assert.equal(hasExplicitTeamMode({ snapshotEvents: () => [{ type: 'team/mode' }] }), true)
  assert.equal(hasExplicitTeamMode({ snapshotEvents: () => [{ type: 'message' }], ownEvents: () => [{ type: 'team/mode' }] }), false)
  assert.equal(hasExplicitTeamMode({ ownEvents: () => [{ type: 'team/mode' }] }), true)
  assert.equal(hasExplicitTeamMode({ snapshotEvents: () => { throw new Error('gone') } }), false)
})

test('agentPresetId prefers the live composition and falls back to the session preset', () => {
  const agent = { ctx: {}, session: {} }
  assert.equal(agentPresetId({ composedPreset: () => COMMANDER_PRESET_ID }, agent), COMMANDER_PRESET_ID)
  assert.equal(agentPresetId({ composedPreset: () => undefined, presetForSession: () => 'mc-plan' }, agent), 'mc-plan')
  assert.equal(agentPresetId({ composedPreset: () => { throw new Error('no ctx') }, presetForSession: () => 'mc-verify' }, agent), 'mc-verify')
})

test('maybeEnableCommanderTeam only toggles a fresh commander session', async () => {
  const plain = harness({ preset: 'mc-plan' })
  assert.equal(await maybeEnableCommanderTeam(plain.ctx, plain.agent), false)
  assert.equal(plain.state.calls, 0)

  const alreadyOn = harness({ enabled: true })
  assert.equal(await maybeEnableCommanderTeam(alreadyOn.ctx, alreadyOn.agent), false)
  assert.equal(alreadyOn.state.calls, 0)

  const explicitOff = harness({ explicit: true })
  assert.equal(await maybeEnableCommanderTeam(explicitOff.ctx, explicitOff.agent), false)
  assert.equal(explicitOff.state.calls, 0, 'an explicit user team/mode choice is never overridden')

  const subagent = harness()
  subagent.agent.session.header.origin = 'subagent'
  assert.equal(await maybeEnableCommanderTeam(subagent.ctx, subagent.agent), false)
  assert.equal(subagent.state.calls, 0)

  const fresh = harness()
  const log = { lines: [], info(message) { this.lines.push(message) }, warn(message) { this.lines.push(message) } }
  assert.equal(await maybeEnableCommanderTeam(fresh.ctx, fresh.agent, { logger: log }), true)
  assert.equal(fresh.state.calls, 1)
  assert.equal(fresh.state.enabled, true)
  assert.match(log.lines[0], /enabled Agent Team mode/)
})

test('a Team service failure is reported, never thrown into the session lifecycle', async () => {
  const failed = harness({ fail: true })
  const warnings = []
  assert.equal(await maybeEnableCommanderTeam(failed.ctx, failed.agent, { logger: { warn: message => warnings.push(message) } }), false)
  assert.equal(failed.state.calls, 1)
  assert.match(warnings[0], /could not enable Agent Team mode.*team unavailable/)
})

test('installCommanderTeamAutomation listens to created, selected and running events and cleans up', async () => {
  const listeners = new Map()
  const offs = []
  const { ctx, agent, state } = harness()
  ctx.on = (event, handler) => {
    listeners.set(event, handler)
    const off = () => { offs.push(event); listeners.delete(event) }
    return off
  }
  const dispose = installCommanderTeamAutomation(ctx)
  assert.deepEqual([...listeners.keys()].sort(), ['agent-preset/selected', 'agent/created', 'agent/status'])
  assert.equal(state.calls, 1, 'existing live commander sessions are caught on install')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.enabled, true)

  // Once enabled, later lifecycle events are idempotent no-ops.
  state.enabled = false
  listeners.get('agent/created')({ agent })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.calls, 2)

  state.enabled = false
  ctx.agents.get = id => (id === agent.id ? agent : undefined)
  listeners.get('agent-preset/selected')(agent.id, COMMANDER_PRESET_ID)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.calls, 3)

  state.enabled = false
  listeners.get('agent/status')({ agent, status: 'running' })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.calls, 4)

  listeners.get('agent/status')({ agent, status: 'idle' })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state.calls, 4)

  dispose()
  assert.deepEqual(offs.sort(), ['agent-preset/selected', 'agent/created', 'agent/status'])
  assert.equal(listeners.size, 0)
})

test('without the Team services the automation installs nothing', () => {
  assert.equal(typeof installCommanderTeamAutomation({}), 'function')
  assert.equal(installCommanderTeamAutomation({ agentTeams: {}, agents: {} })(), undefined)
})
