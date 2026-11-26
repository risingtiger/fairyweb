// Measures what drawing the pool's pictures allocates (docs/PORTING.md §4), as
// tests/engine/render/allocation.test.ts measures a frame: after a full collection JSC's
// `heapCapacity` grows with every block taken for new objects, so a window of frames that leaves it
// unchanged allocated nothing. A frame draws every phrase's picture and all its near misses (every
// kind, thing, move and paint; stacked too), the gallery page, and asks every picture's extent and
// hang, on the real headless renderer. The modules other packages own are stand-ins that go on into
// Quads (cloudsArtPass, clueThingPass; SkyAtlas and markPoint as in drawCalls.ts). Run by
// allocation.test.ts in its own process; prints JSON.
import { plugin } from 'bun'
import { heapStats } from 'bun:jsc'
import { join } from 'node:path'

const src = join(import.meta.dir, '../../../../src')
const stubs: [RegExp, string][] = [
  [/\/src\/game\/clouds\/cloudsArt\.ts$/, 'cloudsArtPass.ts'],
  [/\/src\/game\/clouds\/skyAtlas\.ts$/, 'skyAtlasStub.ts'],
  [/\/src\/game\/reading\/meadowArt\.ts$/, 'meadowArtStub.ts'],
  [/\/src\/game\/reading\/clueThing\.ts$/, 'clueThingPass.ts'],
]
plugin({
  name: 'pool-allocation-stubs',
  setup(build) {
    for (const [filter, file] of stubs) {
      build.onLoad({ filter }, () => ({ contents: `export * from ${JSON.stringify(join(import.meta.dir, file))}`, loader: 'ts' }))
    }
  },
})

const Texture = await import('../../../../src/engine/render/texture')
const Quads = await import('../../../../src/engine/render/quads')
const Phrases = await import('../../../../src/game/pool/phrases')
const SkySightArt = await import('../../../../src/game/pool/skySightArt')
const SkySights = await import('../../../../src/game/pool/skySights')
const SkySightsFigures = await import('../../../../src/game/pool/skySightsFigures')
const PictureGallery = await import('../../../../src/game/pool/pictureGallery')
const MeadowArt = await import('../../../../src/game/reading/meadowArt')

const json = await Bun.file(join(src, '../public/assets/sprites/sky-sights/sky-sights.json')).json()
const art = SkySightArt.create({ texture: Texture.create(null, 'sky-sights', 3048, 4072), json })
if (art === null) throw new Error('the sky-sights atlas did not decode')
art.toys = MeadowArt.create({ texture: Texture.create(null, 'meadow-things', 1, 1), json: {} })
const r = Quads.create(null)
Quads.setDrawableSize(r, 2048, 1536)
const sights = Phrases.all.flatMap((p) => [p.picture, ...p.decoys])
const extent = { x: 0, y: 0 }
const hang = SkySights.makeHang()

let quads = 0
function frame(i: number): void {
  const t = i / 60
  Quads.beginFrame(r)
  for (let k = 0; k < sights.length; k++) {
    const sight = sights[k]
    const e = SkySightsFigures.extent(sight, extent)
    const h = SkySights.hang(sight, true, hang)
    SkySights.draw(r, sight, (k % 20) * 70 - 700, (k % 9) * 100 - 300 + h.hold * 0.01, 300 / Math.max(e.x, e.y, 1), 1, t + k, art,
      (k & 1) === 0)
  }
  PictureGallery.draw(r, t, 3, art)
  Quads.endFrame(r)
  quads = r.quadCount
}
for (let i = 0; i < 300; i++) frame(i) // warm up: JIT, lazily made scratch brushes, the gallery's one log
const windows: number[] = []
for (let w = 0; w < 3; w++) {
  Bun.gc(true)
  const before = heapStats().heapCapacity
  for (let i = 0; i < 1500; i++) frame(300 + w * 1500 + i)
  windows.push(heapStats().heapCapacity - before)
}
console.log(JSON.stringify({ windows, quads, sights: sights.length }))
