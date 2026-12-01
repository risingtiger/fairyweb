// Every picture of the pool drawn as the real Swift draws it: draw-golden.json holds the draw calls
// SkySights.draw makes on iOS (swift-golden/generate.ts: every phrase's picture and first two near
// misses at three times and stacked, and three gallery pages), with a recording renderer. The port
// draws the same in its own process (draw/drawCalls.ts), the modules other packages own (CloudsArt's
// atlasPart, SkyAtlas, MeadowArt's markPoint, ClueThing's toys) replaced by recording stand-ins.
import { expect, test } from 'bun:test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as Ktx2 from '../../../scripts/assets/ktx2'

type Calls = (string | number)[][]
type Draws = { draws: Calls[]; gallery: Calls[] }

async function portDraws(): Promise<Draws> {
  // The atlas's size from the file the game downloads (its master PNG is not pulled from LFS on CI).
  const ktx = new Uint8Array(await Bun.file(join(import.meta.dir, '../../../public/assets/sprites/sky-sights/sky-sights.ktx2')).arrayBuffer())
  const size = Ktx2.readHeader(ktx, 'sky-sights.ktx2').keyValues.get(Ktx2.SIZE_KEY)
  if (size === undefined) throw new Error('sky-sights.ktx2 has no fairyweb.size')
  const out = join(mkdtempSync(join(tmpdir(), 'pool-draw-')), 'draws.json')
  const proc = Bun.spawn([process.execPath, join(import.meta.dir, 'draw/drawCalls.ts'), out, size],
    { stdout: 'ignore', stderr: 'pipe' })
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()])
  if (code !== 0) throw new Error(err)
  return (await Bun.file(out).json()) as Draws
}

function compare(ours: Calls[], theirs: Calls[], what: string): number {
  expect(ours.length, what).toBe(theirs.length)
  let checked = 0
  ours.forEach((draw, i) => {
    const kinds = (c: Calls) => c.map((call) => call[0]).join(' / ')
    expect(kinds(draw), `${what} ${i}`).toBe(kinds(theirs[i]))
    draw.forEach((call, j) => {
      const g = theirs[i][j]
      for (let k = 1; k < call.length; k++) {
        const a = call[k] as number
        const b = g[k] as number
        if (Math.abs(a - b) > 2e-3 * Math.max(1, Math.abs(b))) {
          expect(`${what} ${i}, call ${j} (${call[0]}), value ${k}: ${a}`).toBe(`${what} ${i}, call ${j} (${call[0]}), value ${k}: ${b}`)
        }
        checked++
      }
    })
  })
  return checked
}

test('every picture and near miss draws the same frames, places, sizes, turns and paints as on iOS; so do the gallery pages',
  async () => {
    const golden = (await Bun.file(join(import.meta.dir, 'draw-golden.json')).json()) as Draws
    const ours = await portDraws()
    // Page 9 (gallery[2]) previously held 11 Swift phrases (indices 108..118); adding Level 5's
    // 10 new phrases fills its 12th slot (index 119). Verify all 11 Swift slots match iOS exactly
    // and the 12th slot draws extra calls beyond the iOS prefix.
    expect(ours.gallery[2]!.length).toBeGreaterThan(golden.gallery[2]!.length)
    const swiftGallery = [ours.gallery[0]!, ours.gallery[1]!, ours.gallery[2]!.slice(0, golden.gallery[2]!.length)]
    const n = compare(ours.draws, golden.draws, 'draw') + compare(swiftGallery, golden.gallery, 'gallery page')
    expect(n).toBeGreaterThan(40_000)
  }, 30_000)
