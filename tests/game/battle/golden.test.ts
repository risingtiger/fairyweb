// Level 4's actors, magic and scenery against the real Swift, step for step and quad for quad:
// swift-golden/main.swift scripts each one (FightDragon with and without its art, hue-turned and
// tinted, knocked out and kicked away; Rhonoa through every act; Pip with his fight frames, his
// hover loop or neither, tumbling in a SkyFall onto a dandypuff; BattleMagic's zaps, fizzles, stars
// and seeds; the wands; GemSky's shower, field and catches; the Potion; SpellTrail, SpellOrb, the
// runes, lightning, the thread and the rune storm; FairylandSky painted, from shapes and bare;
// BattleCamera; BattleArt's frames) and battleRun.ts runs the TypeScript through the same calls in
// the same order. Regenerate golden.json with `bun tests/game/battle/swift-golden/generate.ts`
// (needs Xcode's `swiftc`).
//
// What must match: every recorded row of state (the act or stage, its clock, positions, sizes,
// the fire, the reel, the falls, the gems, the potion, the trail's points and seeds, the orb) and
// every quad drawn (count, shape and flags exactly; texture rectangle, centre, size, premultiplied
// colour, rotation, skew and param within the tolerance), plus every particle a spray emitted (the
// pools are never stepped) and every gem's record every 100 steps.
//
// Tolerance: Swift moves things in 32-bit `Float`s, the port in doubles (its timers in 32 bits,
// PORTING §5), and golden.json keeps 7 significant digits. A continuous value matches within
// 1e-3 × |expected| or an absolute floor: `POS` (0.02 of a unit) for positions and sizes, `UNIT`
// (1e-4) for colours, texture coordinates, params, rotations; a timer column within 1e-6 of its
// value (exactly the same `Float`, as far as seven digits tell). Discrete values (acts, counts,
// flags, shapes) are whole numbers, so any difference fails.
import { beforeAll, describe, expect, test } from 'bun:test'
import golden from './golden.json'
import * as Run from './battleRun'

const TOLERANCE = 1e-3
const POS = 0.02
const UNIT = 1e-4
/** The quad's 17 numbers: u0 v0 u1 v1, x y, w h, r g b a, rotation, skew, param, shape, flags. */
const QUAD_FLOORS = [UNIT, UNIT, UNIT, UNIT, POS, POS, POS, POS, UNIT, UNIT, UNIT, UNIT, UNIT, UNIT, UNIT, 0, 0]

type Recording = Run.Recording
const gold = golden as unknown as Record<string, Recording>

/** Row columns (after the step) that are 32-bit timers, per scenario: compared to seven digits. */
const TIMERS: Record<string, number[]> = {
  dragonStandIn: [1, 6, 7], dragonArt: [1, 6, 7], dragonRed: [1, 6, 7], boss: [1, 6, 7], bossStandIn: [1, 6, 7],
  pipArt: [3, 15], pipHover: [3, 15], pipBare: [3, 15], fall: [1],
  potionArt: [1], potionBare: [1], gemsArt: [8], gemsBare: [8],
  bossBare: [1, 12, 16, 17], bossArt: [1, 12, 16, 17],
}

function within(actual: number, expected: number, floor: number): boolean {
  return Math.abs(actual - expected) <= Math.max(floor, TOLERANCE * Math.abs(expected))
}

function timerWithin(actual: number, expected: number): boolean {
  return Math.abs(actual - expected) <= 1e-6 * Math.max(1, Math.abs(expected))
}

/** Null when the rows match, else where they first differ. */
function compareRows(name: string, got: number[][], want: number[][]): string | null {
  if (got.length !== want.length) return `${got.length} rows, Swift has ${want.length}`
  const timers = new Set(TIMERS[name] ?? [])
  for (let i = 0; i < want.length; i++) {
    const g = got[i]
    const w = want[i]
    if (g.length !== w.length) return `row ${i} (step ${w[0]}): ${g.length} values, Swift ${w.length}`
    for (let c = 0; c < w.length; c++) {
      const ok = timers.has(c - 1) ? timerWithin(g[c], w[c]) : within(g[c], w[c], POS)
      if (!ok) return `row ${i} (step ${w[0]}) column ${c - 1}: ${g[c]}, Swift ${w[c]}\n  got  ${g.join(' ')}\n  want ${w.join(' ')}`
    }
  }
  return null
}

/**
 * The final dragon's scene runs a minute before its spell: its glitter twinkles with
 * `sin(5·t·(0.6 + seed))` of the trail's own clock, which iOS sums in 32 bits and the port in
 * doubles (PORTING §5: a clock only drawn with); 55 s on they are 2e-3 s apart and a sparkle's size
 * (sizes only: shape 2's w and h) differs by up to ~10 % (allowed: 20 %). Everything else in those frames matches
 * within the usual tolerance.
 */
const TWINKLE = 0.2

/** Null when the frames' quads match, else where they first differ. */
function compareQuads(got: number[][], want: number[][], what: string, twinkle = false): string | null {
  if (got.length !== want.length) return `${got.length} ${what}, Swift has ${want.length}`
  for (let i = 0; i < want.length; i++) {
    const g = got[i]
    const w = want[i]
    if (g[0] !== w[0]) return `${what} ${i}: step ${g[0]}, Swift ${w[0]}`
    if (g.length !== w.length) return `${what} ${i} (step ${w[0]}): ${(g.length - 1) / 17} quads, Swift ${(w.length - 1) / 17}`
    for (let k = 1; k < w.length; k++) {
      const field = (k - 1) % 17
      const sparkleSize = twinkle && (field === 6 || field === 7) && w[k - field + 15] === 2
      if (sparkleSize && Math.abs(g[k] - w[k]) <= TWINKLE * Math.abs(w[k])) continue
      if (!within(g[k], w[k], QUAD_FLOORS[field])) {
        const q = Math.floor((k - 1) / 17)
        return `${what} ${i} (step ${w[0]}) quad ${q} field ${field}: ${g[k]}, Swift ${w[k]}\n  got  ${g.slice(1 + q * 17, 18 + q * 17).join(' ')}\n  want ${w.slice(1 + q * 17, 18 + q * 17).join(' ')}`
      }
    }
  }
  return null
}

/** Gem lists (8 numbers a gem) and particle frames share `extra`: a gem list is tagged −step − 1. */
function compareExtra(got: number[][], want: number[][]): string | null {
  if (got.length !== want.length) return `${got.length} extra records, Swift has ${want.length}`
  for (let i = 0; i < want.length; i++) {
    const g = got[i]
    const w = want[i]
    if (g.length !== w.length) return `extra ${i} (tag ${w[0]}): ${g.length} values, Swift ${w.length}`
    if (w[0] >= 0 && w.length > 3) {
      const e = compareQuads([g], [w], 'particle frame')
      if (e !== null) return e
      continue
    }
    for (let k = 0; k < w.length; k++) {
      if (!within(g[k], w[k], POS)) return `extra ${i} (tag ${w[0]}) value ${k}: ${g[k]}, Swift ${w[k]}`
    }
  }
  return null
}

let runs: Record<string, Recording> = {}

beforeAll(async () => {
  runs = await Run.runAll(await Run.loadArt())
})

describe('Level 4 against the Swift', () => {
  for (const name of Object.keys(gold)) {
    test(name, () => {
      const got = runs[name]
      const want = gold[name]
      expect(got).toBeDefined()
      expect(compareRows(name, got.rows, want.rows)).toBeNull()
      expect(compareQuads(got.quads, want.quads, 'frame', name.startsWith('boss'))).toBeNull()
      if (name.startsWith('boss') && want.extra.length > 0) {
        // The sounds the scene played, in order: (name, volume, rate) each.
        expect(compareRows(name, got.extra, want.extra)).toBeNull()
        expect(got.voice).toEqual(want.voice)
      } else {
        expect(compareExtra(got.extra, want.extra)).toBeNull()
      }
    })
  }
  test('every scenario the TypeScript runs is in the golden file', () => {
    expect(Object.keys(runs).sort()).toEqual(Object.keys(gold).sort())
  })
})
