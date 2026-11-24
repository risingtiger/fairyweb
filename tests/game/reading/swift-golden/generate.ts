// Regenerates tests/game/reading/golden.json from the real Swift reading package: compiles
// SentenceSign.swift, OrbLetter.swift, ReadAlong.swift, WordPick.swift and MarkedSentence.swift (read
// from the iOS checkout, never modified) with the engine files they use, `Stubs.swift` (a recording
// renderer, the settings, the word pick's pool) and `main.swift`, and runs the scenarios below.
//
//   bun tests/game/reading/swift-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode). Numbers from Swift `Float`s are written with 9 significant digits.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { poolSentences } from './pool'
import { readScript } from './script'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const app = join(ios, 'FairyWings')
const here = import.meta.dir
const work = mkdtempSync(join(tmpdir(), 'fairy-reading-golden-'))

const sources = [
  'Engine/Core/Math.swift', 'Engine/FX/ParticlePool.swift', 'Engine/FX/Swarm.swift', 'Engine/Physics/Terrain.swift',
  'Engine/Text/StrokeFont.swift', 'Engine/Render/Color.swift', 'Engine/Render/Shape.swift', 'Engine/Input/Pointer.swift',
  'Game/Reading/SentenceSign.swift', 'Game/Reading/OrbLetter.swift', 'Game/Reading/ReadAlong.swift',
  'Game/Reading/WordPick.swift', 'Game/Reading/MarkedSentence.swift',
]
const files: string[] = []
for (const s of sources) {
  const name = s.slice(s.lastIndexOf('/') + 1)
  writeFileSync(join(work, name), await Bun.file(join(app, s)).text())
  files.push(join(work, name))
}
for (const f of ['main.swift', 'Stubs.swift']) {
  writeFileSync(join(work, f), await Bun.file(join(here, f)).text())
  files.push(join(work, f))
}

const pool = poolSentences(await Bun.file(join(app, 'Game/Pool/Phrases.swift')).text())
const split = (s: string): string[] => s.split(' ')
const layoutSentences = [
  'A Big Pink Ball', 'Jump To The Red Leaf That Is Big', 'A Big Ball That Hops Up And Down',
  'The Happy Puppy Is Splashed By Water', 'Twinkle?', 'Yes No', 'A Star With A Grin In The Sky', 'I Am A Big Red Star',
  'A Red Box With A Hat And A Grin', 'Is It You, Twinkle?', 'Fly Up And Get The Wings', ...pool.slice(40, 52),
]
const layouts: Record<string, unknown>[] = []
for (const s of layoutSentences) for (const width of [1440, 1820, 700, 1920]) layouts.push({ words: split(s), width })
layouts.push({ words: split('Yes No'), width: 1440, topInset: 520, maxLetterHeight: 100 })
layouts.push({ words: split('Jump To The Red Leaf That Is Big'), width: 1820, topInset: 300, maxLetterHeight: 90 })

const picks: [string, string[], number[]][] = []
for (const [i, s] of pool.entries()) {
  const words = split(s)
  const id = words.map((w) => w.replace(/[?!.,]/g, '').toLowerCase()).join('-')
  picks.push([id, words, []])
  picks.push([id, words, [(i * 7) % words.length, (i * 3 + 1) % words.length]])
}

const input = {
  pool, layouts, picks,
  dynamicsWords: split('Jump To The Red Leaf That Is Big'), dynamicsWidth: 1440,
  recordSteps: [1, 2, 10, 30, 60, 90, 120, 150, 200, 240, 260, 300, 330, 362, 380, 400, 430, 480, 505, 530, 570, 600],
  drawSteps: [60, 260, 362, 430, 505],
  readWords: split('A Big Pink Ball'), readScript: readScript(),
}
const inputPath = join(work, 'input.json')
writeFileSync(inputPath, JSON.stringify(input))

const binary = join(work, 'golden')
await run(['swiftc', '-swift-version', '5', '-O', '-o', binary, ...files])
const raw = join(work, 'golden.json')
await run([binary, inputPath, raw])

const KEEP = new Set(['time', 'wordBeganAt'])
function compact(v: unknown, keep: boolean): unknown {
  if (typeof v === 'number') return keep || Number.isInteger(v) ? v : Number(v.toPrecision(9))
  if (Array.isArray(v)) return v.map((x) => compact(x, keep))
  if (v !== null && typeof v === 'object') {
    const o: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) o[k] = compact(x, keep || KEEP.has(k))
    return o
  }
  return v
}
const out = compact(await Bun.file(raw).json(), false) as Record<string, unknown>
await Bun.write(join(here, '..', 'golden.json'), `${JSON.stringify({ input, ...out })}\n`)
console.log('wrote tests/game/reading/golden.json')

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd[0]}`)
}
