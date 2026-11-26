// Regenerates the golden files the pool's tests compare against, by compiling the real Swift pool
// (read from the iOS checkout, never modified) with `main.swift` and `Stubs.swift` and running the
// scenarios in `main.swift`. The real `SkyFrame`/`SkyAtlas`, `SkyFrame.markPoint` and
// `ClueThing.toyColor` are cut from their iOS files so frames decode and marks land as in the game.
//
//   bun tests/game/pool/swift-golden/generate.ts [path to the fairywings checkout]
//
// Needs `swiftc` (Xcode). Numbers that came from Swift `Float`s are written with 7 significant
// digits (the tests compare them to within 1e-4).
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ios = process.argv[2] ?? `${process.env.HOME}/Code/fairywings`
const game = join(ios, 'FairyWings')
const here = import.meta.dir
const out = join(here, '..')
const work = mkdtempSync(join(tmpdir(), 'fairy-pool-golden-'))

const sources = ['Engine/Core/Math.swift', 'Engine/Render/Color.swift', 'Game/Reading/Sentences.swift',
  'Game/Reading/MarkedSentence.swift', 'Game/Pool/Picture.swift', 'Game/Pool/Phrases.swift', 'Game/Pool/PhraseWords.swift',
  'Game/Pool/PhrasePool.swift', 'Game/Pool/SkySights.swift', 'Game/Pool/SkySights+Figures.swift',
  'Game/Pool/PictureGallery.swift']
const files: string[] = []
for (const s of sources) {
  const name = s.slice(s.lastIndexOf('/') + 1).replace('+', '_')
  writeFileSync(join(work, name), await Bun.file(join(game, s)).text())
  files.push(name)
}

/** The source from `start` to the brace closing the first block opened after it. */
function block(text: string, start: string): string {
  const i = text.indexOf(start)
  if (i < 0) throw new Error(`not found: ${start}: update generate.ts`)
  let depth = 0
  for (let j = text.indexOf('{', i); j < text.length; j++) {
    if (text[j] === '{') depth++
    if (text[j] === '}' && --depth === 0) return text.slice(i, j + 1)
  }
  throw new Error(`unclosed: ${start}`)
}
const clouds = await Bun.file(join(game, 'Game/Clouds/CloudsArt.swift')).text()
const meadow = await Bun.file(join(game, 'Game/Reading/MeadowArt.swift')).text()
const clue = await Bun.file(join(game, 'Game/Reading/ClueThings.swift')).text()
const extracted = ['import Foundation', 'import simd', block(clouds, 'struct SkyFrame: Sendable {'),
  `@MainActor\n${block(clouds, 'final class SkyAtlas {')}`, block(meadow, 'extension SkyFrame {'),
  `extension ClueThing {\n${block(clue, 'static func toyColor(')}\n}`].join('\n\n')
writeFileSync(join(work, 'Extracted.swift'), extracted)
for (const f of ['main.swift', 'Stubs.swift']) writeFileSync(join(work, f), await Bun.file(join(here, f)).text())
files.push('Extracted.swift', 'Stubs.swift', 'main.swift')

const binary = join(work, 'golden')
await run(['swiftc', '-swift-version', '5', '-O', '-o', binary, ...files.map((f) => join(work, f))])
const atlas = join(here, '../../../../assets-src/sprites/sky-sights/sky-sights.json')
const png = await Bun.file(join(here, '../../../../assets-src/sprites/sky-sights/sky-sights.png')).arrayBuffer()
const view = new DataView(png)
const [tw, th] = [view.getUint32(16), view.getUint32(20)]
await run([binary, atlas, String(tw), String(th), work])

function compact(v: unknown, digits: number): unknown {
  if (typeof v === 'number') return Number.isInteger(v) ? v : Number(v.toPrecision(digits))
  if (Array.isArray(v)) return v.map((x) => compact(x, digits))
  if (v !== null && typeof v === 'object') {
    const o: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) o[k] = compact(x, digits)
    return o
  }
  return v
}
const goldenValues = compact(await Bun.file(join(work, 'golden.json')).json(), 7) as Record<string, unknown>
// `GapRules.trickyWords` as the source lists it (a Swift `Set` keeps no order; the run gives it sorted).
const marked = await Bun.file(join(game, 'Game/Reading/MarkedSentence.swift')).text()
const tricky = /static let trickyWords: Set<String> = \[([^\]]*)\]/.exec(marked)
if (tricky === null) throw new Error('MarkedSentence.swift changed shape: update generate.ts')
goldenValues.trickyWordsSource = [...tricky[1].matchAll(/"([^"]*)"/g)].map((m) => m[1])
await Bun.write(join(out, 'golden.json'), `${JSON.stringify(goldenValues)}\n`)
await Bun.write(join(out, 'draw-golden.json'), `${JSON.stringify(compact(await Bun.file(join(work, 'draw.json')).json(), 7))}\n`)
console.log(`wrote tests/game/pool/golden.json and draw-golden.json (atlas ${tw}×${th})`)

async function run(cmd: string[]): Promise<void> {
  const p = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit' })
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(' ')}`)
}
