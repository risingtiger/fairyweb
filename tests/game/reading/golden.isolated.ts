// Run by golden.test.ts in a process of its own (the name keeps `bun test` from finding it): what
// the sign draws, call by call, and the word picks, against the real Swift (golden.json). The
// renderer is replaced by one that records every call (as main.swift's stub does), and the reading
// pool (`Phrases.all`, `ClimbSentences.finals`: other packages' data, not ported yet) by the pool's
// sentences read from the Swift source; module mocks would leak into other test files, hence the
// separate run.
import { expect, mock, test } from 'bun:test'
import type * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as Phrases from '../../../src/game/pool/phrases'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as WordPick from '../../../src/game/reading/wordPick'
import { nearAbs } from '../../engine/core/near'
import { applyEvent, type Golden } from './goldenShared'

const golden = (await Bun.file(`${import.meta.dir}/golden.json`).json()) as Golden

type Call = (string | number | number[])[]
const calls: Call[] = []
let glowLayers = 0
const rgba = (c: Color.Color, alpha: number): number[] => [c.r, c.g, c.b, c.a * alpha]
mock.module('../../../src/engine/render/quads', () => ({
  ...Quads,
  shape: (_r: Quads.Quads, shape: number, x: number, y: number, w: number, h: number, color: Color.Color, alpha = 1,
    blend = 0, param = 0, rotation = 0): void => {
    calls.push([shape, x, y, w, h, rgba(color, alpha), blend, param, rotation])
  },
  orb: (_r: Quads.Quads, x: number, y: number, size: number, halo: Color.Color, haloAlpha: number, core: Color.Color,
    coreAlpha: number, coreRatio = 0.4, falloff = 0.2, haloBlend = 0): void => {
    calls.push(['orb', x, y, size, rgba(halo, haloAlpha), rgba(core, coreAlpha), coreRatio, falloff, haloBlend])
  },
  beginGlowLayer: (): void => {
    glowLayers += 1
  },
  endGlowLayer: (): void => {},
  isGlowLayerAvailable: (): boolean => true,
  screenWidth: (): number => golden.input.dynamicsWidth,
}))
mock.module('../../../src/game/pool/phrases', () => ({
  ...Phrases, all: golden.input.pool.map((s) => ({ variants: [s] })),
}))
mock.module('../../../src/game/climbReading/climbSentences', () => ({
  ...ClimbSentences,
  finals: ['Fly Up And Get The Wings', 'Zip Up To The Top', 'Flap Up To The Wings', 'Rush Up And Grab The Wings']
    .map((text) => ({ text })),
}))

/** The largest differences seen: [positions and sizes, colours, params and turns]. */
const worst = { letters: [0, 0, 0], particles: [0, 0, 0] }

function sameCall(got: Call, want: Call, tolerance: number, what: string, seen = worst.letters): void {
  expect(`${what} kind ${got[0]}`).toBe(`${what} kind ${want[0]}`)
  for (let i = 1; i < want.length; i++) {
    const g = got[i]
    const w = want[i]
    if (Array.isArray(w) && Array.isArray(g)) {
      for (let k = 0; k < w.length; k++) {
        nearAbs(g[k], w[k], k < 3 ? 1e-4 : 2e-3, `${what} [${i}][${k}]`)
        seen[1] = Math.max(seen[1], Math.abs(g[k] - w[k]))
      }
    } else if (typeof w === 'number' && typeof g === 'number') {
      // The blend exactly; the rest within `tolerance` (positions and sizes: 0.02 units for the sign's own
      // calls, measured 1.5e-2, all of it from the sign's drawing clock `time`, a phase that only feeds
      // sin/cos and so stays in doubles by docs/PORTING.md §5 — summed in 32 bits it would be 7.6e-4;
      // 5e-3 for particles, measured 2.1e-3), or 1e-4 (params, turns, ratios).
      const blend = want[0] === 'orb' ? i === 8 : i === 6
      const fine = want[0] === 'orb' ? i >= 6 : i >= 7
      nearAbs(g, w, blend ? 0 : fine ? 1e-4 : tolerance, `${what} [${i}]`)
      if (!blend) seen[fine ? 2 : 0] = Math.max(seen[fine ? 2 : 0], Math.abs(g - w))
    } else {
      expect(`${what} [${i}] ${g}`).toBe(`${what} [${i}] ${w}`)
    }
  }
}

test('the sign draws what the Swift draws, call by call', () => {
  const r = Quads.create(null)
  const sign = SentenceSign.create()
  SentenceSign.setSentence(sign, golden.input.dynamicsWords)
  SentenceSign.update(sign, 1 / 120, golden.input.dynamicsWidth)
  SentenceSign.toss(sign, -300, 420)
  const draws = new Set(golden.input.drawSteps)
  let compared = 0
  let particleFrames = 0
  for (let step = 1; step <= 600; step++) {
    applyEvent(sign, step)
    SentenceSign.update(sign, 1 / 120, golden.input.dynamicsWidth)
    if (!draws.has(step)) continue
    const g = golden.dynamics.find((f) => f.step === step)
    if (g?.calls === undefined || g.backdrop === undefined) throw new Error(`no draw recorded at ${step}`)
    calls.length = 0
    SentenceSign.drawBackdrop(sign, r, 0.5)
    const backdrop = calls.length
    SentenceSign.draw(sign, r, 0.5)
    expect(`step ${step} backdrop ${backdrop}`).toBe(`step ${step} backdrop ${g.backdrop}`)
    // The backdrop and the letters, every call; then the particles (one call each).
    const own = calls.length - sign.particles.count
    expect(`step ${step} letters ${own - backdrop}`).toBe(`step ${step} letters ${g.calls.length - g.particles - g.backdrop}`)
    for (let i = 0; i < own; i++) sameCall(calls[i], g.calls[i], 0.02, `step ${step} call ${i}`)
    compared += own
    // The same particles in the same order: their ages and lives count in 32 bits as Swift's, so none
    // dies on another step and the pool's swap-remove order is the Swift's.
    expect(`step ${step} particles ${sign.particles.count}`).toBe(`step ${step} particles ${g.particles}`)
    for (let i = own; i < calls.length; i++) sameCall(calls[i], g.calls[i], 5e-3, `step ${step} particle ${i - own}`, worst.particles)
    particleFrames += 1
  }
  expect(glowLayers).toBeGreaterThan(0)
  console.log(`[golden] sign drawing: ${compared} backdrop and letter calls match the Swift; every particle matched in order in ` +
    `all ${particleFrames} drawn frames; largest differences: letters ${worst.letters.map((v) => v.toExponential(1))}, ` +
    `particles ${worst.particles.map((v) => v.toExponential(1))} (units, colour, params/turns)`)
})

test('the word picks are the Swift\'s, sentence by sentence', () => {
  expect(WordPick.vocabulary()).toEqual(golden.wordPick.vocabulary)
  for (const [k, [id, words, pieces]] of golden.input.picks.entries()) {
    const pick = WordPick.pick(id, words, pieces.map((word) => ({ word, first: 0, text: 'x' })))
    const [w, choices, answerIndex] = golden.wordPick.picks[k]
    expect(`${id} ${JSON.stringify([pick.word, pick.choices, pick.answerIndex])}`)
      .toBe(`${id} ${JSON.stringify([w, choices, answerIndex])}`)
  }
  console.log(`[golden] word pick: vocabulary of ${golden.wordPick.vocabulary.length} words and ${golden.input.picks.length} ` +
    'picks match the Swift')
})
