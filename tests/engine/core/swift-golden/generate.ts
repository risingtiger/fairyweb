// Regenerates the golden files the engine tests compare against, by compiling the real Swift
// engine (read from the iOS checkout, never modified) with `main.swift` and `Stubs.swift` (a
// recording QuadRenderer, Color, Shape, Blend, Texture) and running the scenarios in `main.swift`.
//
//   bun tests/engine/core/swift-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode). Numbers that came from Swift `Float`s are written with 9 significant
// digits (enough to round-trip a 32-bit float); Swift `Double`s keep every digit.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const engine = join(ios, 'FairyWings/Engine')
const here = import.meta.dir
const tests = join(here, '../..')
const work = mkdtempSync(join(tmpdir(), 'fairy-golden-'))

const sources = ['Core/Math.swift', 'Core/GameLoop.swift', 'Anim/Animator.swift', 'FX/ParticlePool.swift', 'FX/Swarm.swift',
  'Physics/Terrain.swift', 'Text/StrokeFont.swift']
for (const s of sources) writeFileSync(join(work, s.slice(s.indexOf('/') + 1)), await Bun.file(join(engine, s)).text())
// SpriteSheet without its Metal loader (`static func load`), which the stubs cannot satisfy.
const sheet = await Bun.file(join(engine, 'Anim/SpriteSheet.swift')).text()
const start = sheet.indexOf('    /// Loads `name.json`')
const end = sheet.indexOf('    /// The frame index for a name')
if (start < 0 || end < start) throw new Error('SpriteSheet.swift changed shape: update generate.ts')
writeFileSync(join(work, 'SpriteSheet.swift'), sheet.slice(0, start) + sheet.slice(end))
for (const f of ['main.swift', 'Stubs.swift']) writeFileSync(join(work, f), await Bun.file(join(here, f)).text())

const binary = join(work, 'golden')
const files = ['Math', 'GameLoop', 'Animator', 'ParticlePool', 'Swarm', 'Terrain', 'StrokeFont', 'SpriteSheet', 'main', 'Stubs']
await run(['swiftc', '-swift-version', '5', '-O', '-o', binary, ...files.map((f) => join(work, `${f}.swift`))])
const raw = join(work, 'golden.json')
await run([binary, join(tests, 'anim/fairy.json'), raw])

const DOUBLE_KEYS = new Set(['nextDouble', 'now', 'frameTime', 'frameStart', 'time', 'centreOffsetX', 'u32', 'seed', 'rngState'])
function compact(v: unknown, keep: boolean): unknown {
  if (typeof v === 'number') return keep || Number.isInteger(v) ? v : Number(v.toPrecision(9))
  if (Array.isArray(v)) return v.map((x) => compact(x, keep))
  if (v !== null && typeof v === 'object') {
    const o: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) o[k] = compact(x, keep || DOUBLE_KEYS.has(k))
    return o
  }
  return v
}
const all = compact(await Bun.file(raw).json(), false) as Record<string, unknown>
const split: Record<string, string[]> = {
  core: ['rng', 'math', 'gameLoop'], anim: ['animator', 'animatorRuns', 'spriteSheet'], fx: ['particles', 'swarm'], physics: ['terrain'],
  text: ['strokeFont'],
}
for (const [folder, keys] of Object.entries(split)) {
  const part: Record<string, unknown> = {}
  for (const k of keys) part[k] = all[k]
  await Bun.write(join(tests, folder, 'golden.json'), `${JSON.stringify(part)}\n`)
  console.log(`wrote tests/engine/${folder}/golden.json`)
}

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(' ')}`)
}
