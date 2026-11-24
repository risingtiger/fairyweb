// Regenerates tests/game/fx/golden.json from the real Swift: compiles the FX files and the engine
// files they need (read from the iOS checkout, never modified) with `Stubs.swift` (a recording
// QuadRenderer and small stand-ins) and `main.swift` (the scenarios), runs it, and keeps 7
// significant digits (Swift computes in 32-bit floats; the TypeScript in doubles).
//
//   bun tests/game/fx/swift-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode).
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const here = import.meta.dir
const work = mkdtempSync(join(tmpdir(), 'fairy-fx-golden-'))
const sources = ['Engine/Core/Math.swift', 'Engine/Core/GameLoop.swift', 'Engine/FX/ParticlePool.swift',
  'Game/FX/SpectacleProtocols.swift', 'Game/FX/Effects.swift', 'Game/FX/Party.swift', 'Game/FX/Ceremony.swift',
  'Game/FX/StarOrbs.swift', 'Game/FX/WandStream.swift', 'Game/FX/BetweenWorlds.swift', 'Game/FX/OrbDoor.swift']
const files: string[] = []
for (const s of sources) {
  const file = join(work, s.slice(s.lastIndexOf('/') + 1))
  writeFileSync(file, await Bun.file(join(ios, 'FairyWings', s)).text())
  files.push(file)
}
for (const f of ['main.swift', 'Stubs.swift']) {
  writeFileSync(join(work, f), await Bun.file(join(here, f)).text())
  files.push(join(work, f))
}
const binary = join(work, 'golden')
await run(['swiftc', '-swift-version', '5', '-O', '-o', binary, ...files])
const raw = join(work, 'golden.json')
await run([binary, raw])
const compact = (v: unknown): unknown => {
  if (typeof v === 'number') return Number.isInteger(v) ? v : Number(v.toPrecision(7))
  if (Array.isArray(v)) return v.map(compact)
  if (v !== null && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, compact(x)]))
  return v
}
const target = join(here, '..', 'golden.json')
await Bun.write(target, `${JSON.stringify(compact(await Bun.file(raw).json()))}\n`)
console.log(`wrote ${target}`)

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(' ')}`)
}
