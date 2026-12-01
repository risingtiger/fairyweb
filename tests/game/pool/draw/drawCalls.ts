// Draws every picture of the pool (and three gallery pages) as main.swift does, with the modules
// other packages own replaced by recording stand-ins, and writes the calls to the file named by the
// first argument. Run by draw.test.ts in its own process: the stand-ins replace those modules for
// the whole process, which must not leak into other tests.
import { plugin } from 'bun'
import { join } from 'node:path'

const src = join(import.meta.dir, '../../../../src')
const stubs: [RegExp, string][] = [
  [/\/src\/engine\/render\/quads\.ts$/, 'quadsStub.ts'],
  [/\/src\/game\/clouds\/cloudsArt\.ts$/, 'cloudsArtStub.ts'],
  [/\/src\/game\/clouds\/skyAtlas\.ts$/, 'skyAtlasStub.ts'],
  [/\/src\/game\/reading\/meadowArt\.ts$/, 'meadowArtStub.ts'],
  [/\/src\/game\/reading\/clueThing\.ts$/, 'clueThingStub.ts'],
]
plugin({
  name: 'pool-draw-stubs',
  setup(build) {
    for (const [filter, file] of stubs) {
      build.onLoad({ filter }, () => ({ contents: `export * from ${JSON.stringify(join(import.meta.dir, file))}`, loader: 'ts' }))
    }
  },
})

const { calls } = await import('./recorder')
const Texture = await import('../../../../src/engine/render/texture')
const Quads = await import('../../../../src/engine/render/quads')
const Phrases = await import('../../../../src/game/pool/phrases')
const SkySightArt = await import('../../../../src/game/pool/skySightArt')
const SkySights = await import('../../../../src/game/pool/skySights')
const PictureGallery = await import('../../../../src/game/pool/pictureGallery')
const MeadowArt = await import('../../../../src/game/reading/meadowArt')

const json = await Bun.file(join(src, '../public/assets/sprites/sky-sights/sky-sights.json')).json()
const [tw, th] = (process.argv[3] ?? '3048x4072').split('x').map(Number)
const art = SkySightArt.create({ texture: Texture.create(null, 'sky-sights', tw, th), json })
if (art === null) throw new Error('the sky-sights atlas did not decode')
art.toys = MeadowArt.create({ texture: Texture.create(null, 'meadow-things', 1, 1), json: {} })
const r = Quads.create(null)

// Swift iOS baseline (119 phrases) compared against `draw-golden.json`; the 10 new web-original
// 2nd-grade phrases draw without atlas frames until ChatGPT's art is packed into `sky-sights`.
const swiftPhrases = [
  ...Phrases.toys, ...Phrases.perches, ...Phrases.sights, ...Phrases.newOnes, ...Phrases.newerOnes,
  ...Phrases.newestOnes,
]
const draws: unknown[] = []
for (const p of swiftPhrases) {
  for (const sight of [p.picture, ...p.decoys.slice(0, 2)]) {
    for (const [t, stacked] of [[0.1, false], [1.7, false], [2.95, false], [0.1, true]] as const) {
      calls.length = 0
      SkySights.draw(r, sight, 100, 200, Math.fround(0.8), Math.fround(0.9), Math.fround(t), art, stacked)
      draws.push(calls.map((c) => [...c]))
    }
  }
}
const gallery: unknown[] = []
for (const [page, t] of [[0, 0.5], [5, 2.2], [9, 3.9]]) {
  calls.length = 0
  PictureGallery.draw(r, Math.fround(t), page, art)
  gallery.push(calls.map((c) => [...c]))
}
await Bun.write(process.argv[2], JSON.stringify({ draws, gallery }))
