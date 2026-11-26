// Regenerates tests/game/actors/golden.json, which golden.test.ts compares the TypeScript actors
// against, by compiling the real Swift actors and the engine files they stand on (read from the
// iOS checkout, never modified) with `main.swift` and `Stubs.swift` (a recording QuadRenderer,
// Color, Shape, Blend, Texture, Action and Controls.Buffer), and running scenarios.json.
//
//   bun tests/game/actors/swift-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode). Numbers from Swift `Float`s are written with 7 significant digits (a
// 32-bit float carries 7.2; golden.test.ts compares well inside that).
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const here = import.meta.dir
const work = mkdtempSync(join(tmpdir(), 'fairy-actors-golden-'))

const sources = [
  'Engine/Core/Math.swift', 'Engine/Core/GameLoop.swift', 'Engine/Anim/Animator.swift', 'Engine/Physics/Terrain.swift',
  'Engine/Input/InputState.swift', 'Game/Actors/Player.swift', 'Game/Actors/Npc.swift', 'Game/Actors/Sidekick.swift',
  'Game/Prizes/WingStyle.swift', 'Game/Prizes/Wings.swift', 'Game/Prizes/WingCharm.swift',
]
const files: string[] = []
for (const s of sources) {
  const name = s.slice(s.lastIndexOf('/') + 1)
  writeFileSync(join(work, name), await Bun.file(join(ios, 'FairyWings', s)).text())
  files.push(name)
}
// SpriteSheet without its Metal loader (`static func load`), which Stubs.swift replaces.
const sheet = await Bun.file(join(ios, 'FairyWings/Engine/Anim/SpriteSheet.swift')).text()
const start = sheet.indexOf('    /// Loads `name.json`')
const end = sheet.indexOf('    /// The frame index for a name')
if (start < 0 || end < start) throw new Error('SpriteSheet.swift changed shape: update generate.ts')
writeFileSync(join(work, 'SpriteSheet.swift'), sheet.slice(0, start) + sheet.slice(end))
files.push('SpriteSheet.swift')
for (const f of ['main.swift', 'Stubs.swift']) {
  writeFileSync(join(work, f), await Bun.file(join(here, f)).text())
  files.push(f)
}

const binary = join(work, 'golden')
await run(['swiftc', '-swift-version', '5', '-O', '-o', binary, ...files.map((f) => join(work, f))])
const raw = join(work, 'golden.json')
await run([binary, join(here, 'scenarios.json'), join(here, '../../../../assets-src'), raw])

function compact(v: unknown): unknown {
  if (typeof v === 'number') return Number.isInteger(v) ? v : Number(v.toPrecision(7))
  if (Array.isArray(v)) return v.map(compact)
  if (v !== null && typeof v === 'object') {
    const o: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) o[k] = compact(x)
    return o
  }
  return v
}
const out = join(here, '../golden.json')
await Bun.write(out, `${JSON.stringify(compact(await Bun.file(raw).json()))}\n`)
console.log(`wrote tests/game/actors/golden.json (${Bun.file(out).size} bytes)`)

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(' ')}`)
}
