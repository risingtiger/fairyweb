// Run by golden.test.ts in a process of its own (the name keeps `bun test` from finding it): the
// clue things against the real Swift (golden.json's `clue`, from ClueThings.swift compiled with the
// real MeadowArt.swift, CloudsArt.swift and Sentences.swift): every toy phrase's field layout (its
// near misses from Swift's own `Sentences.nearMisses`), phrase 0's field over 720 steps with catches,
// a bop, recycling and the reach check, 53 looks each drawn in six moments (rest, nope, bonk,
// opening, opened) painted from the shipped meadow-things atlas, and the bench, `skyFrame`,
// `atlasPart` (mirrored, painted), `markPoint` and the islands.
//
// Mocked here (the mocks would leak into other test files): the renderer records every call (as
// main.swift's stub does); `Effects` counts its bursts and draws the shadow exactly as Swift's
// `Effects.drawShadow` (fx/effects is not ported on this branch); `PhraseChoice.sight` is the
// Swift's `phrase.picture` and `ThingShape.word`/`ThingColor.word` the case names (pool/phraseChoice,
// reading/thingShape, reading/thingColor: likewise).
import { expect, mock, test } from 'bun:test'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { Shape } from '../../../src/engine/render/shape'
import * as Texture from '../../../src/engine/render/texture'
import type * as Assets from '../../../src/game/assets'
import * as CloudsArt from '../../../src/game/clouds/cloudsArt'
import * as SkyFrame from '../../../src/game/clouds/skyFrame'
import * as Effects from '../../../src/game/fx/effects'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import type * as SkySight from '../../../src/game/pool/skySight'
import * as ClueField from '../../../src/game/reading/clueField'
import * as ClueThing from '../../../src/game/reading/clueThing'
import * as MeadowArt from '../../../src/game/reading/meadowArt'
import * as ThingColor from '../../../src/game/reading/thingColor'
import type * as ThingLook from '../../../src/game/reading/thingLook'
import * as ThingShape from '../../../src/game/reading/thingShape'
import { nearAbs } from '../../engine/core/near'

type Look = ThingLook.ThingLook
type Call = (string | number | number[])[]
type Clue = {
  layouts: { decoys: Look[]; targetIndex: number; things: [number, number, boolean, Look][] }[]
  field: { steps: [number, (string | number | boolean)[][], number, number][]; events: string[] }
  draws: { look: Look; frames: [number, (string | number | boolean)[], Call[]][] }[]
  parts: { calls: Call[]; markPoints: number[][]; mirrored: (number | number[] | null)[]; islands: number[][] }
}
const golden = (await Bun.file(`${import.meta.dir}/golden.json`).json()) as {
  clue: Clue; input: { clue: { phrases: { look: Partial<Look>; namesColor: boolean }[]; atlasSize: number[] } }
}
const clue = golden.clue
const atlasJson = (await Bun.file(`${import.meta.dir}/../../../public/assets/sprites/meadow-things/meadow-things.json`)
  .json()) as Assets.Json

const calls: Call[] = []
const events: string[] = []
const rgba = (c: Color.Color, alpha: number): number[] => [c.r, c.g, c.b, c.a * alpha]
mock.module('../../../src/engine/render/quads', () => ({
  ...Quads,
  shape: (_r: Quads.Quads, shape: number, x: number, y: number, w: number, h: number, color: Color.Color, alpha = 1,
    blend = 0, param = 0, rotation = 0): void => {
    calls.push([shape, x, y, w, h, rgba(color, alpha), blend, param, rotation])
  },
  image: (_r: Quads.Quads, _t: Texture.Texture, x: number, y: number, w: number, h: number, u0 = 0, v0 = 0, u1 = 1,
    v1 = 1, color: Color.Color = Color.WHITE, alpha = 1, _blend = 0, rotation = 0, flash = 0): void => {
    calls.push(['image', x, y, w, h, rgba(color, alpha), [u0, v0, u1, v1], flash, rotation])
  },
  imagePaint: (_r: Quads.Quads, _t: Texture.Texture, x: number, y: number, w: number, h: number, u0: number, v0: number,
    u1: number, v1: number, paint: Color.Color, alpha: number, lightness: number, rotation = 0): void => {
    calls.push(['paint', x, y, w, h, rgba(paint, alpha), [u0, v0, u1, v1], lightness, rotation])
  },
}))
const SHADOW = Color.rgba(52, 28, 70, 1)
mock.module('../../../src/game/fx/effects', () => ({
  ...Effects,
  // Swift's `Effects.drawShadow`, word for word.
  drawShadow: (r: Quads.Quads, x: number, floorY: number, width: number, height: number | null, alpha: number): void => {
    if (!(alpha > 0.001) || !(width > 0.5)) return
    Quads.shape(r, Shape.disc, x, floorY + 4, width, height ?? 0.18 * width, SHADOW, alpha, 0, 0.1)
  },
  stomp: (): void => {
    events.push('stomp')
  },
  zap: (): void => {
    events.push('zap')
  },
  collect: (): void => {
    events.push('collect')
  },
  poof: (): void => {
    events.push('poof')
  },
  earnBurst: (): void => {
    events.push('earnBurst')
  },
}))
// reading/thingShape and reading/thingColor (Sentences.swift's, not mine): `word` is the case's name.
mock.module('../../../src/game/reading/thingShape', () => ({ ...ThingShape, word: (s: string): string => s }))
mock.module('../../../src/game/reading/thingColor', () => ({ ...ThingColor, word: (c: string): string => c }))
mock.module('../../../src/game/pool/phraseChoice', () => ({
  ...PhraseChoice,
  sight: (c: PhraseChoice.PhraseChoice): SkySight.SkySight => c.phrase.picture,
}))

const toy = (look: Look): SkySight.SkySight => ({ kind: { kind: 'toy', look }, tint: null, partner: true, move: 'still' })

function choice(decoys: readonly Look[], target: Look): PhraseChoice.PhraseChoice {
  return {
    phrase: { id: 'p', variants: [], picture: toy(target), decoys: decoys.map(toy), difficulty: 1, hint: '' },
    variant: 0, words: [], pieces: [],
  }
}

function lookOf(s: SkySight.SkySight): Look {
  if (s.kind.kind !== 'toy') throw new Error('not a toy')
  return s.kind.look
}

function state(t: ClueThing.ClueThing): (string | number | boolean)[] {
  return [t.state, t.stateTime, t.time, t.homeX, t.x, t.centreY, t.halfWidth, t.isActive, ClueThing.isOpened(t),
    t.squash.value, ClueThing.size(t), ClueThing.hover(t), ClueThing.hopHeight(t)]
}

function sameState(got: (string | number | boolean)[], want: (string | number | boolean)[], what: string): void {
  for (let i = 0; i < want.length; i++) {
    const w = want[i]
    const g = got[i]
    // The clocks (state time, time) are 32-bit timers: exactly the Swift's `Float`s.
    if (typeof w === 'number' && typeof g === 'number' && (i === 1 || i === 2)) {
      expect(`${what} [${i}] ${g}`).toBe(`${what} [${i}] ${Math.fround(w)}`)
    } else if (typeof w === 'number' && typeof g === 'number') nearAbs(g, w, 2e-3, `${what} [${i}]`)
    else expect(`${what} [${i}] ${g}`).toBe(`${what} [${i}] ${w}`)
  }
}

function sameCalls(got: Call[], want: Call[], what: string): void {
  expect(`${what}: ${got.length} calls ${got.map((c) => c[0]).join(' ')}`)
    .toBe(`${what}: ${want.length} calls ${want.map((c) => c[0]).join(' ')}`)
  for (const [k, w] of want.entries()) {
    const g = got[k]
    for (let i = 1; i < w.length; i++) {
      const wi = w[i]
      const gi = g[i]
      if (Array.isArray(wi) && Array.isArray(gi)) {
        for (let j = 0; j < wi.length; j++) nearAbs(gi[j], wi[j], 1e-5, `${what} call ${k} [${i}][${j}]`)
      } else {
        nearAbs(gi as number, wi as number, i <= 4 ? 2e-3 : 1e-4, `${what} call ${k} [${i}]`)
      }
    }
  }
}

function art(): MeadowArt.MeadowArt {
  const json = atlasJson
  const [w, h] = golden.input.clue.atlasSize
  const made = MeadowArt.create({ texture: Texture.create(null, 'meadow-things', w, h), json })
  if (made === null) throw new Error('the meadow-things atlas does not decode')
  return made
}

test('every toy phrase lays its field out as the Swift does', () => {
  expect(clue.layouts.length).toBe(48)
  for (const [k, g] of clue.layouts.entries()) {
    const target = clue.layouts[k].things[g.targetIndex][3]
    const f = ClueField.create()
    ClueField.start(f, choice(g.decoys, target), 600)
    expect(`${k} target ${f.targetIndex}`).toBe(`${k} target ${g.targetIndex}`)
    expect(f.target).toBe(f.things[g.targetIndex])
    for (const [i, [x, phase, isTarget, look]] of g.things.entries()) {
      const t = f.things[i]
      expect(`${k}.${i} x ${t.homeX} ${t.isTarget}`).toBe(`${k}.${i} x ${x} ${isTarget}`)
      nearAbs(t.phase, phase, 1e-6, `${k}.${i} phase`)
      expect(lookOf(t.sight)).toEqual(look)
    }
  }
  const zero = clue.layouts[0]
  console.log(`[golden] clue layouts: 48 toy phrases match; phrase 0 target ${zero.targetIndex}, xs ` +
    `${zero.things.map((t) => t[0]).join(',')}`)
})

test('phrase 0\'s field steps, catches, recycles and reaches as the Swift', () => {
  const g = clue.layouts[0]
  const f = ClueField.create({} as Effects.Effects) // (the mocked Effects functions ignore it)
  ClueField.start(f, choice(g.decoys, g.things[g.targetIndex][3]), 600)
  let next = 0
  for (let step = 1; step <= 720; step++) {
    let wall = -10_000
    if (step === 100) ClueField.catchWrong(f, f.things[0], f.things[0].x - 130)
    if (step === 160) ClueField.bop(f, f.things[1])
    if (step >= 300 && step < 400) wall = f.things[f.targetIndex].homeX - 60
    const target = f.target
    if (target === null) throw new Error('no target')
    if (step === 420) ClueField.catchRight(f, target)
    ClueField.update(f, 1 / 120, wall)
    if (step === 600) ClueField.burst(f, target)
    const want = clue.field.steps[next]
    if (want === undefined || want[0] !== step) continue
    next += 1
    for (const [i, s] of want[1].entries()) sameState(state(f.things[i]), s, `step ${step} thing ${i}`)
    const q = ClueField.inFront(f, f.things[2].x - 130, 0, 1)
    expect(`step ${step} in front ${q === null ? -1 : f.things.indexOf(q)}`).toBe(`step ${step} in front ${want[2]}`)
    expect(`step ${step} events ${events.length}`).toBe(`step ${step} events ${want[3]}`)
  }
  expect(next).toBe(clue.field.steps.length)
  expect(events).toEqual(clue.field.events)
})

test('every look draws what the Swift draws, in every state, from the real atlas', () => {
  const meadow = art()
  const r = Quads.create(null)
  let compared = 0
  for (const [k, d] of clue.draws.entries()) {
    const t = ClueThing.create(toy(d.look), 300, k * 0.77)
    let next = 0
    for (let step = 1; step <= 260; step++) {
      if (step === 80) ClueThing.nope(t)
      if (step === 120) ClueThing.bonk(t)
      if (step === 180) ClueThing.open(t)
      ClueThing.update(t, 1 / 120)
      const want = d.frames[next]
      if (want === undefined || want[0] !== step) continue
      next += 1
      const what = `look ${k} (${JSON.stringify(d.look)}) step ${step}`
      sameState(state(t), want[1], what)
      calls.length = 0
      ClueThing.draw(t, r, 0.25 / 120, meadow)
      sameCalls(calls, want[2], what)
      compared += calls.length
    }
  }
  console.log(`[golden] clue things: ${clue.draws.length} looks × 6 moments, ${compared} draw calls match the Swift`)
})

test('the bench, skyFrame, atlasPart (mirrored, painted), markPoint and the islands match the Swift', () => {
  const meadow = art()
  const r = Quads.create(null)
  calls.length = 0
  ClueThing.drawBench(r, meadow, 40, 0, -90, 300, 0.7)
  const m = SkyFrame.mirrored(meadow.hat, SkyFrame.create(0, 0, 0, 0, 0, 0, 0, 0, 0, 0))
  CloudsArt.skyFrame(r, meadow.texture, meadow.hat, 10, 20, 0.5, Color.WHITE, 1, 30, 0.2, 0.1)
  CloudsArt.atlasPart(r, meadow.texture, m, -50, 70, 120, 90, -0.4, Color.WHITE, 0.5, 0.3)
  CloudsArt.atlasPart(r, meadow.texture, MeadowArt.body(meadow, 'star', 'pink'), 5, 6, 200, null, 1.1, Color.WHITE, 0.8, 0,
    Color.rgba(200, 40, 90, 0.9), 1, 0.7)
  sameCalls(calls, clue.parts.calls, 'parts')
  const out = { x: 0, y: 0 }
  MeadowArt.markPoint(meadow.bench, 3, 4, 150, 120, 0.3, out)
  nearAbs(out.x, clue.parts.markPoints[0][0], 1e-4, 'bench mark x')
  nearAbs(out.y, clue.parts.markPoints[0][1], 1e-4, 'bench mark y')
  MeadowArt.markPoint(meadow.hat, 3, 4, 150, null, 0, out)
  nearAbs(out.x, clue.parts.markPoints[1][0], 1e-4, 'hat mark x')
  nearAbs(out.y, clue.parts.markPoints[1][1], 1e-4, 'hat mark y')
  const [u0, v0, u1, v1, ax, ay, mark] = clue.parts.mirrored as [number, number, number, number, number, number, number[] | null]
  for (const [g, w] of [[m.u0, u0], [m.v0, v0], [m.u1, u1], [m.v1, v1], [m.anchor.x, ax], [m.anchor.y, ay]]) nearAbs(g, w, 1e-5, 'mirrored')
  expect(m.hasMark).toBe(mark !== null)
  if (mark !== null) nearAbs(m.mark.x, mark[0], 1e-4, 'mirrored mark')
  expect(meadow.islands.length).toBe(clue.parts.islands.length)
  for (const [i, w] of clue.parts.islands.entries()) {
    const f = meadow.islands[i]
    const got = [f.u0, f.v0, f.anchor.x, f.anchor.y, f.span.x, f.span.y]
    for (let j = 0; j < w.length; j++) nearAbs(got[j], w[j], 1e-4, `island ${i} [${j}]`)
  }
})
