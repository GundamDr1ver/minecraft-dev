/**
 * Bundled Minecraft development skills for DeepSeek Harness. One provider
 * registers every skill shipped under assets/skills; the model loads a skill
 * body on demand through the `skill` tool (or the /<name> gesture).
 * Mirrors the dsh-skill-badge provider pattern (rank: bundled 600).
 * @module minecraft-dev/skills
 */

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import Schema from '@deepseek-ai/schemastery'
import { BUNDLED_SKILL_RANK } from '@deepseek-ai/dsh-skill'
import { shouldExposeSkills } from './lib/skill-scope.js'

const PROVIDER_NAME = 'minecraft-dev'

/**
 * One skill per entry. `description` is the model-routing signal (when to load
 * this skill); keep it under ~500 chars and English. v0.3 ships the shared
 * build skill, the Paper / Fabric / Forge / NeoForge skills, the Spigot
 * legacy-line skill and the major-mods addon-reference skill.
 */
const SKILLS = [
  {
    name: 'minecraft-fabric-mod',
    description: 'Develop Fabric mods for Minecraft 26.3 and newer. Covers Fabric Loom, Loader and Fabric API versions for 26.3/26.4 and dynamically resolved newer lines, the official (non-obfuscated) 26.x names, fabric.mod.json metadata, entrypoints, events, commands, registries, Mixin and the build/runClient/runServer loop. Use when creating, extending or debugging a Fabric 26.3+ mod.',
  },
  {
    name: 'minecraft-java-build',
    description: 'Java 25, Gradle and Fabric Loom build knowledge for Minecraft 26.3+ Fabric mods: pinned 26.3/26.4 coordinates, Loom 1.17 vs 1.19 generations, Gradle wrappers, foojay toolchain provisioning, dependency repositories and common build failures. Use when a 26.3+ Fabric project has build, Gradle, Java or dependency-resolution problems.',
  },
  {
    name: 'minecraft-intake',
    description: 'Task intake for this Fabric-only fork. Clarifies Minecraft version (26.3 floor), client/server/both environment, required Fabric API modules, Java 25 toolchain and delivery scope in one batch. Use when a Fabric mod request is missing critical details; never ask for platform again because only Fabric is supported.',
  },
  {
    name: 'minecraft-swarm',
    description: 'Sharded Fabric development with mc_arbitrate: freeze a contract (interfaces, DTOs, thread model, Fabric API allowlist), write per-shard briefs, implement shards in parallel, run static audits, merge fabric.mod.json declarations and Gradle dependencies, then route compiler errors back to the owning shard. Use when a Fabric task spans three or more modules.',
  },
  {
    name: 'minecraft-blockbench-lowpoly',
    description: 'Make low-poly Minecraft models with a local Blockbench MCP server: discover capabilities and project UUIDs, plan component/face budgets, build with rotating cuboids and continuous surfaces, paint 16-64 px textures and UVs, use shared transforms for animation, audit geometry and export/validate for a Fabric mod. Use when a task needs a Blockbench low-poly item, block, entity or props.',
  },
]

const candidates = SKILLS.map(skill => {
  // skills.js sits at the package root, so assets are a sibling directory
  // (unlike dsh-skill-badge, whose ../ escapes its src/ subdirectory).
  const dir = fileURLToPath(new URL(`./assets/skills/${skill.name}/`, import.meta.url))
  return {
    name: skill.name,
    description: skill.description,
    invocation: { modelInvocable: true, userInvocable: true },
    provider: PROVIDER_NAME,
    source: 'bundled',
    resourceBase: { kind: 'directory', path: dir },
    rank: BUNDLED_SKILL_RANK,
    locator: new URL(`./assets/skills/${skill.name}/SKILL.md`, import.meta.url),
  }
})

const provider = {
  name: PROVIDER_NAME,
  // `dsh-skill` passes the viewing workspace as `options.cwd`, which is what
  // lets the catalog stay out of non-Minecraft projects.
  list: (options = {}) => Promise.resolve(
    shouldExposeSkills({ cwd: options.cwd, scope: configRef.scope, workspaces: configRef.workspaces })
      ? [...candidates]
      : [],
  ),
  async get(candidate) {
    return {
      name: candidate.name,
      description: candidate.description,
      invocation: candidate.invocation,
      provider: candidate.provider,
      source: candidate.source,
      resourceBase: candidate.resourceBase,
      content: await readFile(candidate.locator, 'utf8'),
    }
  },
}

/**
 * Where the skill catalog is visible.
 *
 * - `auto` (default): list in Minecraft workspaces and in workspaces that carry no
 *   stack markers at all (so a fresh directory can still discover the skills); stay
 *   out of projects that clearly belong to another stack.
 * - `always`: list everywhere (the pre-0.12.14 behaviour).
 * - `listed`: list only under the roots in `skillWorkspaces`.
 */
export const Config = Schema.object({
  skillScope: Schema.union([Schema.const('auto'), Schema.const('always'), Schema.const('listed')]).default('auto'),
  skillWorkspaces: Schema.string().default(''),
})

/** Cordis plugin name. */
export const name = 'minecraft-skills'
/** Service required by the bundled provider. */
export const inject = ['skills']

/** Parsed scope shared with the provider (set in `apply`). */
const configRef = { scope: 'auto', workspaces: [] }

/** Split the configured workspace roots (newlines, commas or semicolons). */
export function parseWorkspaces(value) {
  return String(value ?? '')
    .split(/[\r\n,;]+/)
    .map(entry => entry.trim())
    .filter(entry => entry.length > 0)
}

/** Register the bundled Minecraft skills provider on `ctx.skills`. */
export function apply(ctx, config = {}) {
  configRef.scope = String(config.skillScope ?? 'auto')
  configRef.workspaces = parseWorkspaces(config.skillWorkspaces)
  ctx.skills.registerProvider(() => provider)
}
