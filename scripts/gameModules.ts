// Writes the generated part of docs/GAME-MODULES.md: the totals, every module's row (the Swift it
// ports, its exports, the `notPorted` bodies left, its imports from other packages), the import
// cycles and the reads that happen while modules load. `bun scripts/gameModules.ts` rewrites the
// doc; tests/game/modules.test.ts fails when the doc is stale. The text outside the generated
// markers (the decisions, the rules) is kept as written.

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { UNPORTED_SWIFT } from './gameConventions'
import { code, cycles, gameModules, loadTimeUses, readModule, ROOT, valueGraph, type Module } from './gameSource'

export const DOC = join(ROOT, 'docs/GAME-MODULES.md')
/** The two generated blocks: the totals and the unported files near the top, the modules below. */
const BLOCKS = ['summary', 'modules'] as const
type Block = (typeof BLOCKS)[number]
const start = (b: Block): string => `<!-- generated:${b} (bun scripts/gameModules.ts) -->`
const end = (b: Block): string => `<!-- /generated:${b} -->`

/** The packages, in the order the doc lists them: a folder, or a set of files at the top of src/game. */
export const PACKAGES: { name: string; title: string; holds: (path: string) => boolean }[] = [
  { name: 'core', title: 'core: the game, its assets and audio', holds: (p) => /^src\/game\/[^/]+\.ts$/.test(p) },
  { name: 'world', title: 'world: levels, the course, the exit', holds: (p) => p.startsWith('src/game/world/') },
  { name: 'actors', title: 'actors: Crystal, the elf, Twinkle', holds: (p) => p.startsWith('src/game/actors/') },
  { name: 'prizes', title: 'prizes: wings and charms', holds: (p) => p.startsWith('src/game/prizes/') },
  { name: 'config', title: 'config: controls, the mix, phonics settings', holds: (p) => p.startsWith('src/game/config/') },
  { name: 'adapters', title: 'adapters: the protocol glue', holds: (p) => p.startsWith('src/game/adapters/') },
  { name: 'quest', title: 'quest: the Story record and the meadow, climb and finale stories', holds: (p) => p.startsWith('src/game/quest/') },
  { name: 'reading', title: 'reading: the sentence, the letters, the turn', holds: (p) => p.startsWith('src/game/reading/') },
  { name: 'pool', title: 'pool: the phrases and their pictures', holds: (p) => p.startsWith('src/game/pool/') },
  { name: 'fx', title: 'fx: effects, the ceremony, the party, the door', holds: (p) => p.startsWith('src/game/fx/') },
  { name: 'climb', title: 'climb: Level 2', holds: (p) => p.startsWith('src/game/climb/') },
  { name: 'climbReading', title: "climbReading: Level 2's reading", holds: (p) => p.startsWith('src/game/climbReading/') },
  { name: 'clouds', title: 'clouds: Level 3 and the castle', holds: (p) => p.startsWith('src/game/clouds/') },
  { name: 'battle', title: 'battle: Level 4', holds: (p) => p.startsWith('src/game/battle/') },
  { name: 'garden', title: 'garden: Level 5 (The Castle Gardens)', holds: (p) => p.startsWith('src/game/garden/') },
  { name: 'hud', title: 'hud: the DOM overlay', holds: (p) => p.startsWith('src/hud/') },
  { name: 'app', title: 'app: the boot, the play scene, the autopilots', holds: (p) => p.startsWith('src/app/') },
]

export function packageOf(path: string): string {
  return PACKAGES.find((p) => p.holds(path))?.name ?? 'engine'
}

/** `notPorted(…)` calls left in a module. */
export function notPortedCount(mod: Module): number {
  const t = code(mod.tokens)
  let n = 0
  for (let k = 0; k < t.length; k++) if (t[k]!.text === 'notPorted' && t[k + 1]?.text === '(' && t[k - 1]?.text !== 'function') n++
  return n
}

function ports(mod: Module): string {
  const first = mod.src.split('\n')[0]!
  const m = first.match(/^\/\/ Port of FairyWings\/(\S+\.swift)(?: \((\w+)\))?$/)
  if (m === null) return '— (not a port)'
  return m[2] === undefined ? m[1]! : `${m[1]} (${m[2]})`
}

function short(path: string): string {
  return path.replace(/^src\/game\//, '').replace(/^src\//, '').replace(/\.ts$/, '')
}

function crossImports(mod: Module, all: string[]): string {
  const own = packageOf(mod.path)
  const seen = new Map<string, boolean>()
  for (const imp of mod.imports) {
    if (!all.includes(imp.module) || packageOf(imp.module) === own || imp.module === 'src/game/notPorted.ts') continue
    const value = !imp.typeOnly && (imp.namespace !== null || imp.named.some((n) => !n.typeOnly))
    seen.set(imp.module, (seen.get(imp.module) ?? false) || value)
  }
  return [...seen.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([m, value]) => (value ? `**${short(m)}**` : short(m))).join(', ')
}

/** A generated block of the doc, its markers included. */
export function generate(block: Block): string {
  return [start(block), '', ...(block === 'summary' ? summary() : modules()), end(block)].join('\n')
}

function summary(): string[] {
  const all = gameModules()
  const mods = all.map(readModule)
  const lines: string[] = []
  const totalExports = mods.reduce((n, m) => n + m.exports.length, 0)
  const totalStubs = mods.reduce((n, m) => n + notPortedCount(m), 0)
  const skeletons = mods.filter((m) => /^\/\/ SKELETON/.test(m.src.split('\n')[1] ?? '')).length
  lines.push(`**${mods.length} modules, ${totalExports} exported members, ${totalStubs} \`notPorted\` bodies left** `
    + `(${skeletons} modules still marked \`// SKELETON\`).`, '')
  lines.push('| Package | Modules | Exported members | `notPorted` bodies |', '|---|---:|---:|---:|')
  for (const pkg of PACKAGES) {
    const mine = mods.filter((m) => pkg.holds(m.path))
    lines.push(`| ${pkg.name} | ${mine.length} | ${mine.reduce((n, m) => n + m.exports.length, 0)} | `
      + `${mine.reduce((n, m) => n + notPortedCount(m), 0)} |`)
  }
  lines.push('')
  lines.push('### Swift files with no module', '')
  lines.push('Deliberately not ported:', '')
  for (const [file, u] of Object.entries(UNPORTED_SWIFT).filter(([, u]) => u.kind === 'notPorted')) {
    lines.push(`- \`${file}\`: ${u.why}.`)
  }
  lines.push('', 'Not in this skeleton yet:', '')
  for (const [file, u] of Object.entries(UNPORTED_SWIFT).filter(([, u]) => u.kind === 'later')) {
    lines.push(`- \`${file}\`: ${u.why}.`)
  }
  lines.push('')
  return lines
}

function modules(): string[] {
  const all = gameModules()
  const mods = all.map(readModule)
  const lines: string[] = []
  lines.push('### Import cycles and reads at load', '')
  const sccs = cycles(valueGraph(all))
  if (sccs.length === 0) lines.push('No value-import cycles.')
  for (const scc of sccs) lines.push(`- Cycle: ${scc.map((p) => `\`${short(p)}\``).join(' ↔ ')}.`)
  lines.push('')
  lines.push('What modules read from other game modules while they load (top-level code; everything else '
    + 'runs inside functions). None of these is a read inside an import cycle, and every module loads first '
    + 'in a fresh process (tests/game/imports.test.ts):', '')
  for (const mod of mods) {
    const uses = loadTimeUses(mod).filter((u) => all.includes(u.module))
    if (uses.length === 0) continue
    const targets = [...new Set(uses.map((u) => `\`${short(u.module)}.${u.member}${u.call ? '()' : ''}\``))]
    lines.push(`- \`${short(mod.path)}\`: ${targets.join(', ')}`)
  }
  lines.push('')
  for (const pkg of PACKAGES) {
    const mine = mods.filter((m) => pkg.holds(m.path))
    lines.push(`### ${pkg.title}`, '')
    lines.push('| Module | Ports | Exports | `notPorted` | Imports from other packages (**value**, plain: type only) |')
    lines.push('|---|---|---:|---:|---|')
    for (const m of mine) {
      lines.push(`| \`${short(m.path)}\` | ${ports(m)} | ${m.exports.length} | ${notPortedCount(m)} | ${crossImports(m, all)} |`)
    }
    lines.push('')
  }
  return lines
}

/** The doc with its generated blocks replaced. */
export function render(current: string): string {
  let out = current
  for (const block of BLOCKS) {
    const a = out.indexOf(start(block))
    const b = out.indexOf(end(block))
    if (a < 0 || b < 0) throw new Error(`docs/GAME-MODULES.md has no ${start(block)} … ${end(block)} markers`)
    out = out.slice(0, a) + generate(block) + out.slice(b + end(block).length)
  }
  return out
}

if (import.meta.main) {
  const current = readFileSync(DOC, 'utf8')
  const next = render(current)
  writeFileSync(DOC, next)
  console.log(next === current ? 'docs/GAME-MODULES.md is up to date' : 'docs/GAME-MODULES.md rewritten')
}
