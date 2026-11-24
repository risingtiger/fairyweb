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

/** The step Swift's letter 15 lands (`since ≥ flight` with its `Float` toss clock); ours lands a step later. */
const LETTER_15_LANDS = 264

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

function sameCall(got: Call, want: Call, tolerance: number, what: string): void {
  expect(`${what} kind ${got[0]}`).toBe(`${what} kind ${want[0]}`)
  for (let i = 1; i < want.length; i++) {
    const g = got[i]
    const w = want[i]
    if (Array.isArray(w) && Array.isArray(g)) {
      for (let k = 0; k < w.length; k++) nearAbs(g[k], w[k], k < 3 ? 1e-4 : 2e-3, `${what} [${i}][${k}]`)
    } else if (typeof w === 'number' && typeof g === 'number') {
      // The blend exactly; the rest within `tolerance` (positions, sizes), or 1e-4 (params, turns, ratios: the turns follow the clock, which Swift sums in `Float`).
      const blend = want[0] === 'orb' ? i === 8 : i === 6
      const fine = want[0] === 'orb' ? i >= 6 : i >= 7
      nearAbs(g, w, blend ? 0 : fine ? 1e-4 : tolerance, `${what} [${i}]`)
    } else {
      expect(`${what} [${i}] ${g}`).toBe(`${what} [${i}] ${w}`)
    }
  }
}

/** How many of `want`'s particle calls have no match in `got` (each of ours matched once). */
function matchParticles(got: Call[], want: Call[]): number {
  const used = new Uint8Array(got.length)
  let missing = 0
  for (const w of want) {
    let found = -1
    for (let i = 0; i < got.length && found < 0; i++) {
      if (used[i] === 0 && sameParticle(got[i], w)) found = i
    }
    if (found < 0) missing += 1
    else used[found] = 1
  }
  return missing
}

function sameParticle(a: Call, b: Call): boolean {
  if (a[0] !== b[0] || a[6] !== b[6]) return false
  const ca = a[5] as number[]
  const cb = b[5] as number[]
  for (let k = 0; k < 4; k++) if (Math.abs(ca[k] - cb[k]) > 2e-3) return false
  const near = (i: number, tol: number): boolean => Math.abs((a[i] as number) - (b[i] as number)) <= tol
  return near(1, 0.5) && near(2, 0.5) && near(3, 0.01 * Math.abs(b[3] as number) + 0.01) && near(4, 0.01 * Math.abs(b[4] as number) + 0.01)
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
    for (let i = 0; i < own; i++) sameCall(calls[i], g.calls[i], 0.05, `step ${step} call ${i}`)
    compared += own
    nearAbs(sign.particles.count, g.particles, 5, `step ${step} particles`)
    // A particle that dies a step apart from the Swift's changes the pool's swap-remove order from
    // then on (docs/engine/logic.md), so the particles are matched as a set: each of the Swift's to
    // one of ours of the same shape, blend and colour within half a unit and 1 % of its size. That
    // holds until letter 15 lands, at step 264 in Swift and 265 here: Swift sums the toss clock in
    // `Float`, so its 16th letter leaves its flight a step earlier, one fewer GLINT roll is drawn
    // from the sign's generator, and every random choice after that differs (an 8 ms difference
    // nobody can see; the counts stay close).
    if (step >= LETTER_15_LANDS) continue
    expect(matchParticles(calls.slice(own), g.calls.slice(g.calls.length - g.particles))).toBe(0)
    particleFrames += 1
  }
  expect(glowLayers).toBeGreaterThan(0)
  console.log(`[golden] sign drawing: ${compared} backdrop and letter calls match the Swift; every particle matched in ` +
    `the ${particleFrames} drawn frames before step ${LETTER_15_LANDS}, counts within 5 after`)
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
