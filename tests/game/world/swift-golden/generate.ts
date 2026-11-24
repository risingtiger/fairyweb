// Regenerates golden.json, the values world.stubbed.ts compares the TypeScript world against, by
// compiling the real Swift world files (read from the iOS checkout, never modified) — ObstacleCourse,
// LevelExit (with SkyIsland), LeftWall, SideWalls, the course and exit definitions from Level.swift —
// with the engine's Math, GameLoop and Terrain, `Stubs.swift` (recording stand-ins for the renderer,
// the player, the effects, the door, the space between worlds and the sound) and `main.swift`
// (the scenarios).
//
//   bun tests/game/world/swift-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode). Numbers that came from Swift `Float`s are written with 9 significant digits.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const here = import.meta.dir
const work = mkdtempSync(join(tmpdir(), 'fairy-world-golden-'))

const copies: [string, string][] = [
  ['FairyWings/Engine/Core/Math.swift', 'Math.swift'], ['FairyWings/Engine/Core/GameLoop.swift', 'GameLoop.swift'],
  ['FairyWings/Engine/Physics/Terrain.swift', 'Terrain.swift'],
  ['FairyWings/Game/World/ObstacleCourse.swift', 'ObstacleCourse.swift'],
  ['FairyWings/Game/World/LevelExit.swift', 'LevelExit.swift'], ['FairyWings/Game/World/LeftWall.swift', 'LeftWall.swift'],
  ['FairyWings/Game/World/SideWalls.swift', 'SideWalls.swift'],
]
for (const [from, to] of copies) writeFileSync(join(work, to), await Bun.file(join(ios, from)).text())
// Level.swift's course and exit definitions only (the level itself needs the whole game).
const level = await Bun.file(join(ios, 'FairyWings/Game/World/Level.swift')).text()
const start = level.indexOf('/// One gap of an obstacle course')
const end = level.indexOf('/// A file a level loads')
if (start < 0 || end < start) throw new Error('Level.swift changed shape: update generate.ts')
writeFileSync(join(work, 'Level.swift'), `import Foundation\n\n${level.slice(start, end)}`)
for (const f of ['main.swift', 'Stubs.swift']) writeFileSync(join(work, f), await Bun.file(join(here, f)).text())

const binary = join(work, 'golden')
const files = ['Math', 'GameLoop', 'Terrain', 'Level', 'ObstacleCourse', 'LevelExit', 'LeftWall', 'SideWalls', 'Stubs', 'main']
await run(['swiftc', '-swift-version', '5', '-O', '-o', binary, ...files.map((f) => join(work, `${f}.swift`))])
const raw = join(work, 'golden.json')
await run([binary, raw])

function compact(v: unknown): unknown {
  if (typeof v === 'number') return Number.isInteger(v) ? v : Number(v.toPrecision(9))
  if (Array.isArray(v)) return v.map(compact)
  if (v !== null && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, compact(x)]))
  return v
}
await Bun.write(join(here, '../golden.json'), `${JSON.stringify(compact(await Bun.file(raw).json()))}\n`)
console.log('wrote tests/game/world/golden.json')

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(' ')}`)
}
