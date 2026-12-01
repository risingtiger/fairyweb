// Every atlas frame the pool's pictures name is in the atlas the site ships
// (public/assets/sprites/…/*.json): the sky-sights frames SkySightArt requires, its batch-3 and
// newer ones (`moreFrames`), every name the figures' painting looks up (each must be one of
// `moreFrames`, or `SkySightArt.frame` can never find it), and Level 1's toy bodies for every toy
// picture and near miss in the pool.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import * as Phrases from '../../../src/game/pool/phrases'
import * as SkySightArt from '../../../src/game/pool/skySightArt'
import * as ThingColor from '../../../src/game/reading/thingColor'
import * as ThingShape from '../../../src/game/reading/thingShape'

const root = join(import.meta.dir, '../../..')
const frames = async (atlas: string) =>
  new Set(Object.keys(((await Bun.file(join(root, `public/assets/sprites/${atlas}/${atlas}.json`)).json()) as {
    frames: Record<string, unknown> }).frames))
const source = (file: string) => Bun.file(join(root, 'src/game/pool', file)).text()
const all = (text: string, re: RegExp) => [...text.matchAll(re)].map((m) => m[1])

test('the frames SkySightArt looks up are all in the shipped sky-sights atlases', async () => {
  const sky = await frames('sky-sights')
  const extra = await frames('sky-sights-2')
  const art = await source('skySightArt.ts')
  const looked = all(art, /SkyAtlas\.frame\(sky, '([^']+)'\)/g)
  expect(looked.length).toBe(21)
  expect(SkySightArt.moreFrames.length).toBe(88)
  for (const name of looked) expect(sky.has(name), name).toBe(true)
  for (const name of SkySightArt.moreFrames) expect(sky.has(name) || extra.has(name), name).toBe(true)
})

test('every frame the figures paint is one of moreFrames (and so in the atlas)', async () => {
  const figures = await source('skySightsFigures.ts')
  const more = new Set(SkySightArt.moreFrames)
  const names = [
    ...all(figures, /SkySightArt\.frame\((?:art|b\.art), '([^']+)'\)/g),
    ...all(figures, /put\(b, tint, [^\n]*, '([a-z][a-z-]*)'\)$/gm), // paint layers
    ...[...figures.matchAll(/paintChild\(b, tint, '([a-z-]+)', '([a-z-]+)'/g)].flatMap((m) => [m[1], m[2]]),
  ]
  // Things painted under their own name (Swift's `art.frame(f.thing.rawValue)`).
  const own = /case 'goat': case 'snail':[^\n]*\n[^\n]*\n/.exec(figures)?.[0] ?? ''
  names.push(...all(own, /case '([a-z]+)'/g))
  expect(names.length).toBeGreaterThan(50)
  for (const name of names) expect(more.has(name), name).toBe(true)
  // And every newer frame is used by something.
  for (const name of SkySightArt.moreFrames) expect(names.includes(name), `${name} is painted`).toBe(true)
})

test('Level 1\'s toy bodies (and add-ons) for every toy picture and near miss are in the shipped meadow-things atlas', async () => {
  const meadow = await frames('meadow-things')
  const bodies = new Set<string>()
  for (const p of Phrases.all) {
    for (const s of [p.picture, ...p.decoys]) {
      if (s.kind.kind === 'toy') bodies.add(`toy-${ThingShape.word(s.kind.look.shape)}-${ThingColor.word(s.kind.look.color)}`)
    }
  }
  expect(bodies.size).toBeGreaterThan(20)
  const addOns = ['toy-face', 'toy-tooth', 'toy-mouth-tooth', 'toy-dot', 'top-hat', 'chick-1', 'chick-2', 'dish-back',
    'dish-front', 'bench']
  for (const name of [...bodies, ...addOns]) expect(meadow.has(name), name).toBe(true)
})
