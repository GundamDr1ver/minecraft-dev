import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { hasPresetRegistry, registerPresetDefinitions } from '../lib/preset-register.js'
import { filterPresetRoster, installPresetVisibilityFilter } from '../lib/preset-visibility.js'
import { buildCommanderPreset, COMMANDER_PRESET_NAME, HIDDEN_BOUNDARY } from '../preset/mcdev-commander.js'
import { buildModelerPreset } from '../preset/mc-modeler.js'
import { replacePersona, prependBoundary, hasBoundary } from '../preset/persona.js'
import { minecraftPreset } from '../preset/minecraft/rows.js'
import { minecraftArchitectPreset } from '../preset/minecraft-architect/rows.js'
import { rolePresets } from '../preset/roles.js'

/**
 * The fork's roster: one visible commander and seven hidden resident presets
 * (legacy minecraft + architect, four team roles, the Blockbench modeler).
 * DSH 0.3 has no `hidden` flag, so visibility is a reversible roster filter.
 */

const LEGACY_BOUNDARY = `${HIDDEN_BOUNDARY}\n\nlegacy hidden boundary`
const DEFINITIONS = [
  buildCommanderPreset(),
  replacePersona(minecraftPreset, LEGACY_BOUNDARY),
  replacePersona(minecraftArchitectPreset, LEGACY_BOUNDARY),
  ...rolePresets.map(preset => prependBoundary(preset, HIDDEN_BOUNDARY)),
  buildModelerPreset(),
]
const HIDDEN_IDS = DEFINITIONS.slice(1).map(definition => definition.id)

function logger() {
  const lines = []
  return { lines, info: (m) => lines.push(`info: ${m}`), warn: (m) => lines.push(`warn: ${m}`) }
}

test('only a registry exposing register() counts as the 0.3 host', () => {
  assert.equal(hasPresetRegistry(undefined), false)
  assert.equal(hasPresetRegistry(null), false)
  assert.equal(hasPresetRegistry({}), false)
  assert.equal(hasPresetRegistry({ list: () => [], mount: () => {}, readDocument: () => {} }), false)
  assert.equal(hasPresetRegistry({ register: () => {} }), true)
})

test('registerPresetDefinitions declares every preset in order and owns each one', () => {
  const registered = []
  const effects = []
  const log = logger()
  const taken = registerPresetDefinitions({
    registry: { register: (definition) => { registered.push(definition); return Promise.resolve(() => {}) } },
    definitions: DEFINITIONS,
    effect: (body) => { effects.push(body()); return () => {} },
    logger: log,
  })
  assert.equal(taken, true)
  assert.deepEqual(registered.map(d => d.id), DEFINITIONS.map(d => d.id))
  assert.equal(registered.length, 8)
  assert.equal(effects.length, 8, 'each declaration must be handed to ctx.effect so unload withdraws it')
  assert.equal(log.lines.length, 8)
  for (const definition of DEFINITIONS) {
    assert.match(log.lines.find(line => line.includes(`'${definition.id}'`)), new RegExp(`registered agent preset '${definition.id}' \\(\\d+ rows\\)`))
  }
})

test('a register() that throws is reported, and the other presets still load', () => {
  const log = logger()
  const registered = []
  const taken = registerPresetDefinitions({
    registry: {
      register: (definition) => {
        if (definition.id === 'mcdev-commander') throw new Error('duplicate preset id')
        registered.push(definition.id)
        return Promise.resolve(() => {})
      },
    },
    definitions: DEFINITIONS,
    effect: (body) => { body(); return () => {} },
    logger: log,
  })
  assert.equal(taken, true)
  assert.equal(registered.length, 7)
  assert.equal(registered.includes('mcdev-commander'), false)
  assert.equal(log.lines.filter(l => l.startsWith('warn:')).length, 1)
  assert.match(log.lines[0], /duplicate preset id/)
})

test('without a registry the caller is told to fall back, and nothing is declared', () => {
  const log = logger()
  let effects = 0
  for (const registry of [undefined, null, {}, { list: () => [] }]) {
    const taken = registerPresetDefinitions({
      registry,
      definitions: DEFINITIONS,
      effect: () => { effects += 1 },
      logger: log,
    })
    assert.equal(taken, false)
  }
  assert.equal(effects, 0)
  assert.equal(log.lines.length, 0)
})

test('the fork has exactly one visible preset and seven hidden resident presets', () => {
  assert.equal(DEFINITIONS.length, 8)
  const commander = DEFINITIONS[0]
  assert.equal(commander.id, 'mcdev-commander')
  assert.equal(commander.name, COMMANDER_PRESET_NAME)
  assert.equal(COMMANDER_PRESET_NAME, 'mcdev-指挥官')
  const ids = new Set(DEFINITIONS.map(d => d.id))
  assert.equal(ids.size, 8, 'preset ids must stay unique')
  assert.deepEqual([...ids].sort(), ['mc-content', 'mc-modeler', 'mc-plan', 'mc-skeleton', 'mc-verify', 'mcdev-commander', 'minecraft', 'minecraft-architect'])
  for (const definition of DEFINITIONS.slice(1)) {
    assert.ok(hasBoundary(definition, definition.id === 'mc-modeler' ? HIDDEN_BOUNDARY : definition.id.startsWith('mc-') && !['mc-modeler'].includes(definition.id) ? HIDDEN_BOUNDARY : LEGACY_BOUNDARY))
  }
  assert.equal(hasBoundary(commander, HIDDEN_BOUNDARY), false, 'the commander is not a hidden helper')
})

test('the visibility filter strips only hidden ids and is reversible', async () => {
  const roster = { revision: 7, presets: [{ id: 'mcdev-commander', name: 'mcdev-指挥官' }, { id: 'minecraft' }, { id: 'mc-plan' }, { id: 'some-other-plugin-preset' }] }
  assert.deepEqual(filterPresetRoster(roster, HIDDEN_IDS), {
    revision: 7, presets: [{ id: 'mcdev-commander', name: 'mcdev-指挥官' }, { id: 'some-other-plugin-preset' }],
  })
  assert.deepEqual(filterPresetRoster({ presets: roster.presets }, HIDDEN_IDS).presets.map(p => p.id), ['mcdev-commander', 'some-other-plugin-preset'])

  let calls = 0
  const registry = { async remoteExportList(...args) { calls += 1; assert.deepEqual(args, ['x']); return roster } }
  const original = registry.remoteExportList
  const dispose = installPresetVisibilityFilter(registry, { hiddenIds: HIDDEN_IDS })
  assert.equal(registry.remoteExportList === original, false)
  const filtered = await registry.remoteExportList('x')
  assert.deepEqual(filtered.presets.map(p => p.id), ['mcdev-commander', 'some-other-plugin-preset'])
  assert.equal(calls, 1)
  dispose()
  assert.equal(registry.remoteExportList, original, 'dispose restores the original method')
  assert.equal((await registry.remoteExportList('x')).presets.length, 4)
})

test('preset.js wires registration, visibility and commander team automation without a directory fallback', async () => {
  const source = await readFile(fileURLToPath(new URL('../preset.js', import.meta.url)), 'utf8')
  assert.match(source, /import \{ registerPresetDefinitions \} from '\.\/lib\/preset-register\.js'/)
  assert.match(source, /registerPresetDefinitions\(\{/)
  assert.match(source, /installPresetVisibilityFilter\(ctx\.agentPresets, \{ hiddenIds: HIDDEN_PRESET_IDS/)
  assert.match(source, /installCommanderTeamAutomation\(teamCtx/)
  assert.match(source, /ctx\.inject\(\['agentTeams', 'agents'\]/)
  assert.match(source, /if \(!declared\) \{/)
  assert.equal(/ensurePresetInstalled\(/.test(source), false, 'the pre-0.3 directory fallback must stay gone')
})
