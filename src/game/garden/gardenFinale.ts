// Level 5 (The Castle Gardens): Finale Idea 2 — "Unicorn Rainbow Thank-You Show".
// Crystal brings the collected carrots back to Rhonoa; they pile up in front of her (scaled to
// how many she found); Rhonoa munches happily as her rainbow horn glows brighter with each crunch;
// she rears up joyfully and sends a giant 7-band rainbow arch across the castle rooftops, making
// garden flowers burst into bloom and butterflies swirl around all four friends!
import { f32, f32Add, lerp, sat, smoothstep, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as SkyFrame from '../clouds/skyFrame'
import * as Effects from '../fx/effects'
import type * as GardenArt from './gardenArt'
import * as GardenCourse from './gardenCourse'
import * as GardenRhonoa from './gardenRhonoa'

export type Stage = 'idle' | 'arrive' | 'pile' | 'munch' | 'rainbow' | 'thanks' | 'hooray' | 'celebrate' | 'done'

export const allStages: readonly Stage[] = [
  'idle', 'arrive', 'pile', 'munch', 'rainbow', 'thanks', 'hooray', 'celebrate', 'done',
]

export const Tuning = {
  /** World x where the carrot pile grows (between Crystal and Rhonoa). */
  pileX: 380,
  pileY: 0,
  /** Duration of the carrot pile-up cascade, seconds. */
  pileFor: 1.6,
  /** Seconds between each happy crunch while Rhonoa eats. */
  crunchEvery: 0.72,
  /** Total crunch cycles before her rainbow horn peaks. */
  crunches: 5,
  /** Duration of the giant rainbow arch bloom burst before Rhonoa speaks her thanks, seconds. */
  rainbowFor: 2.6,
  /** Celebration fireworks & swirling butterflies duration after "Hooray!", seconds. */
  celebrateFor: 5.5,
  /** Number of blooming flowers and swirling butterflies spawned during the rainbow burst. */
  flowerCount: 14,
  butterflyCount: 10,
  /** Center of the giant rainbow arch in world space (spans right above the four friends & castle). */
  rainbowCenterX: 160,
  rainbowBaseY: 40,
  rainbowRadius: 720,
} as const

type PileCarrot = {
  x: number
  y: number
  rot: number
  golden: boolean
  size: number
  visible: boolean
}

type BloomFlower = {
  x: number
  y: number
  kind: number
  delay: number
  scale: number
}

type Butterfly = {
  centerX: number
  centerY: number
  radiusX: number
  radiusY: number
  speed: number
  phase: number
  hue: number
  size: number
}

export type GardenFinaleCallbacks = {
  readonly playSound: (name: 'collect' | 'star' | 'magic' | 'wings' | 'victory' | 'toss', volume: number, rate: number) => void
  readonly startTalk: (which: 'arrive' | 'thanks' | 'hooray') => void
  readonly talkDone: () => boolean
}

export type GardenFinale = {
  stage: Stage
  stageTime: number
  time: number
  /** Total carrots brought back by Crystal (scales the carrot mountain!). */
  totalCarrots: number
  /** How many carrots have been eaten so far. */
  crunchesDone: number
  /** 0 … 1 progress of the giant rainbow arch across the castle rooftops. */
  rainbow: number
  /** 0 … 1 bloom progress of the garden flowers. */
  bloom: number
  /** 0 … 1 gentle warm ending fade (stays gentle so the storybook scene shines). */
  ending: number
  readonly pile: readonly PileCarrot[]
  readonly flowers: readonly BloomFlower[]
  readonly butterflies: readonly Butterfly[]
  readonly rng: Rng.Rng
  nextFirework: number
}

const MAX_PILE = 30
const RAINBOW_BANDS: readonly Color.Color[] = [
  Color.rgba(255, 92, 122, 0.86),
  Color.rgba(255, 168, 72, 0.86),
  Color.rgba(255, 234, 96, 0.86),
  Color.rgba(116, 232, 142, 0.86),
  Color.rgba(102, 198, 255, 0.86),
  Color.rgba(146, 132, 255, 0.86),
  Color.rgba(222, 134, 255, 0.86),
]
const SPARKLE_PALETTE: Color.Color[] = [0, 1, 2, 3, 4, 5].map((i) => Color.hsl(i / 6, 0.95, 0.68))
const BUTTERFLY_COLORS: readonly Color.Color[] = [
  Color.rgb(255, 152, 206),
  Color.rgb(255, 224, 114),
  Color.rgb(142, 228, 255),
  Color.rgb(206, 158, 255),
  Color.rgb(144, 242, 192),
]
const STEM_GREEN = Color.rgb(74, 182, 92)
const FLOWER_CENTER = Color.rgb(255, 234, 112)
const FLOWER_PETALS: readonly Color.Color[] = [
  Color.rgb(255, 118, 182),
  Color.rgb(255, 208, 78),
  Color.rgb(186, 132, 255),
]

export function create(): GardenFinale {
  const rng = Rng.create(50505)
  const pile: PileCarrot[] = Array.from({ length: MAX_PILE }, () => ({
    x: 0, y: 0, rot: 0, golden: false, size: 68, visible: false,
  }))
  const flowers: BloomFlower[] = Array.from({ length: Tuning.flowerCount }, (_, i) => ({
    x: -480 + i * 98 + Rng.spread(rng, 22),
    y: 10 + (i % 3) * 14,
    kind: i % 3,
    delay: (i % 5) * 0.14,
    scale: 0.82 + (i % 4) * 0.12,
  }))
  const butterflies: Butterfly[] = Array.from({ length: Tuning.butterflyCount }, (_, i) => ({
    centerX: -240 + i * 96,
    centerY: -220 - (i % 3) * 110,
    radiusX: 130 + (i % 3) * 55,
    radiusY: 70 + (i % 2) * 45,
    speed: 0.8 + (i % 4) * 0.24,
    phase: (i / Tuning.butterflyCount) * TAU,
    hue: i % BUTTERFLY_COLORS.length,
    size: 46 + (i % 3) * 10,
  }))
  return {
    stage: 'idle', stageTime: 0, time: 0, totalCarrots: 0, crunchesDone: 0,
    rainbow: 0, bloom: 0, ending: 0, pile, flowers, butterflies, rng, nextFirework: 0,
  }
}

export function active(f: GardenFinale): boolean {
  return f.stage !== 'idle'
}

export function begin(f: GardenFinale, carrots: number, cb: GardenFinaleCallbacks): void {
  f.totalCarrots = Math.max(carrots, GardenCourse.Tuning.minCarrots)
  f.crunchesDone = 0
  f.rainbow = 0
  f.bloom = 0
  f.ending = 0
  f.nextFirework = 0
  layoutPile(f)
  go(f, 'arrive')
  cb.startTalk('arrive')
}

function layoutPile(f: GardenFinale): void {
  const count = Math.min(f.totalCarrots, MAX_PILE)
  for (let i = 0; i < MAX_PILE; i++) {
    const c = f.pile[i]!
    if (i >= count) {
      c.visible = false
      continue
    }
    // Pyramid rows so more carrots visibly stack taller!
    const row = Math.floor((Math.sqrt(1 + 8 * i) - 1) / 2)
    const inRow = i - (row * (row + 1)) / 2
    const rowLen = Math.min(row + 1, count - (row * (row + 1)) / 2)
    const maxRows = Math.floor((Math.sqrt(1 + 8 * Math.max(count - 1, 0)) - 1) / 2)
    const invRow = maxRows - row
    c.x = Tuning.pileX + (inRow - (rowLen - 1) * 0.5) * 32 + ((i % 3) - 1) * 6
    c.y = Tuning.pileY - 22 - invRow * 24
    c.rot = ((i % 5) - 2) * 0.28
    c.golden = i === 0 && f.totalCarrots >= 12
    c.size = c.golden ? 84 : 68
    c.visible = false
  }
}

function go(f: GardenFinale, s: Stage): void {
  f.stage = s
  f.stageTime = 0
  console.log(`[garden] finale ${s} (carrots ${f.totalCarrots})`)
}

const hornAt: Vec2 = { x: 0, y: 0 }

export function update(
  f: GardenFinale, dt: number, rhonoa: GardenRhonoa.GardenRhonoa, effects: Effects.Effects,
  cb: GardenFinaleCallbacks,
): void {
  if (f.stage === 'idle') return
  f.time = f32Add(f.time, dt)
  f.stageTime = f32Add(f.stageTime, dt)

  switch (f.stage) {
    case 'arrive':
      if (cb.talkDone()) {
        cb.playSound('toss', 0.8, 1.1)
        go(f, 'pile')
      }
      return

    case 'pile': {
      const count = Math.min(f.totalCarrots, MAX_PILE)
      const shown = Math.min(count, Math.ceil(sat(f.stageTime / Tuning.pileFor) * count))
      for (let i = 0; i < shown; i++) {
        const c = f.pile[i]!
        if (!c.visible) {
          c.visible = true
          cb.playSound('collect', 0.45, 0.95 + (i % 6) * 0.08)
          ParticlePool.spray(effects.particles, c.x, c.y, Effects.Recipe.sparkles, 0.55, 1, SPARKLE_PALETTE)
        }
      }
      if (f.stageTime >= f32(Tuning.pileFor + 0.3)) {
        GardenRhonoa.setPose(rhonoa, 'eat')
        go(f, 'munch')
      }
      return
    }

    case 'munch': {
      const want = Math.min(Tuning.crunches, Math.floor(f.stageTime / Tuning.crunchEvery) + 1)
      if (want > f.crunchesDone) {
        f.crunchesDone = want
        // Hide a few carrots from the top of the pile with each crunchy bite!
        eatFromPile(f, Math.ceil(Math.min(f.totalCarrots, MAX_PILE) / Tuning.crunches))
        cb.playSound('collect', 0.85, 0.85 + 0.1 * want)
        cb.playSound('star', 0.55, 1.0 + 0.12 * want)
        // Horn glows brighter with every crunch!
        rhonoa.hornGlow = sat(want / Tuning.crunches)
        GardenRhonoa.hornTip(rhonoa, hornAt)
        ParticlePool.spray(effects.particles, hornAt.x, hornAt.y, Effects.Recipe.sparkles, 1.1, 1, SPARKLE_PALETTE)
        ParticlePool.spray(effects.particles, Tuning.pileX, Tuning.pileY - 40, Effects.Recipe.sparkles, 0.7, 1, SPARKLE_PALETTE)
      }
      if (f.stageTime >= f32(Tuning.crunches * Tuning.crunchEvery + 0.45)) {
        // Rhonoa rears up joyfully and unleashes the giant rainbow arch!
        GardenRhonoa.setPose(rhonoa, 'cheer')
        rhonoa.hornGlow = 1
        GardenRhonoa.hornTip(rhonoa, hornAt)
        Effects.earnBurst(effects, hornAt.x, hornAt.y, Color.WHITE)
        cb.playSound('magic', 1.0, 1.0)
        cb.playSound('victory', 0.85, 1.0)
        go(f, 'rainbow')
      }
      return
    }

    case 'rainbow':
      f.rainbow = sat(f.stageTime / 1.45)
      f.bloom = sat((f.stageTime - 0.35) / 1.4)
      if (f.stageTime >= f32(Tuning.rainbowFor)) {
        GardenRhonoa.setPose(rhonoa, 'stand')
        cb.startTalk('thanks')
        go(f, 'thanks')
      }
      return

    case 'thanks':
      f.rainbow = 1
      f.bloom = 1
      if (cb.talkDone()) {
        GardenRhonoa.setPose(rhonoa, 'cheer')
        cb.playSound('victory', 0.9, 1.05)
        cb.startTalk('hooray')
        go(f, 'hooray')
      }
      return

    case 'hooray':
      if (cb.talkDone()) {
        f.nextFirework = 0
        go(f, 'celebrate')
      }
      return

    case 'celebrate':
      if (f.stageTime >= f.nextFirework) {
        f.nextFirework = f32Add(f.stageTime, 0.65)
        const fx = Tuning.rainbowCenterX + Rng.spread(f.rng, 680)
        const fy = -520 + Rng.spread(f.rng, 220)
        Effects.firework(effects, fx, fy, 1.35)
        cb.playSound('star', 0.45, Rng.range(f.rng, 0.95, 1.35))
      }
      if (f.stageTime >= f32(Tuning.celebrateFor)) go(f, 'done')
      return

    case 'done':
      // Gentle ongoing celebratory sparkle in the castle gardens!
      if (f.stageTime >= f.nextFirework) {
        f.nextFirework = f32Add(f.stageTime, 1.4)
        const fx = Tuning.rainbowCenterX + Rng.spread(f.rng, 620)
        const fy = -540 + Rng.spread(f.rng, 180)
        Effects.firework(effects, fx, fy, 1.15)
      }
      return
  }
}

function eatFromPile(f: GardenFinale, amount: number): void {
  let removed = 0
  for (let i = 0; i < MAX_PILE && removed < amount; i++) {
    const c = f.pile[i]!
    if (!c.visible) continue
    c.visible = false
    removed += 1
  }
}

/** Draws the giant rainbow arch & blooming garden flowers behind the cast. Frame path. */
export function drawBehind(f: GardenFinale, r: Quads.Quads, things: GardenArt.GardenThings | null): void {
  if (f.stage === 'idle') return
  if (f.rainbow > 0.01) drawRainbowArch(f, r, things)
  if (f.bloom > 0.01) drawFlowers(f, r, things)
}

/** Draws the carrot pile & swirling butterflies in front of the cast. Frame path. */
export function drawFront(f: GardenFinale, r: Quads.Quads, things: GardenArt.GardenThings | null): void {
  if (f.stage === 'idle') return
  // Carrot mountain!
  for (let i = MAX_PILE - 1; i >= 0; i--) {
    const c = f.pile[i]!
    if (!c.visible) continue
    GardenCourse.drawCarrotIcon(r, things, c.x, c.y, c.size, c.golden, c.rot)
  }
  // Swirling pastel butterflies once the rainbow blooms!
  if (f.bloom > 0.05) drawButterflies(f, r, things)
}

function drawRainbowArch(f: GardenFinale, r: Quads.Quads, things: GardenArt.GardenThings | null): void {
  const progress = smoothstep(0, 1, f.rainbow)
  if (things !== null && things.rainbowArch !== null) {
    const drawW = Tuning.rainbowRadius * 2.15 * lerp(0.45, 1, progress)
    CloudsArt.atlasPart(r, things.texture, things.rainbowArch, Tuning.rainbowCenterX, Tuning.rainbowBaseY, drawW, null, 0, Color.WHITE, 0.9 * progress)
    return
  }
  // Luminous 7-band fairytale rainbow arch sweeping across the castle rooftops!
  const segments = 24
  const maxSeg = Math.max(1, Math.ceil(segments * progress))
  const cx = Tuning.rainbowCenterX
  const cy = Tuning.rainbowBaseY
  for (let b = 0; b < RAINBOW_BANDS.length; b++) {
    const bandColor = RAINBOW_BANDS[b]!
    const rad = Tuning.rainbowRadius - b * 24
    for (let s = 0; s < maxSeg; s++) {
      const a0 = Math.PI + (s / segments) * Math.PI
      const a1 = Math.PI + ((s + 1) / segments) * Math.PI
      const am = 0.5 * (a0 + a1)
      const px = cx + Math.cos(am) * rad
      const py = cy + Math.sin(am) * rad
      const segLen = (rad * Math.PI) / segments + 14
      Quads.shape(r, Shape.box, px, py, segLen, 26, bandColor, 1, Blend.additive, 0.52 * progress, am + Math.PI * 0.5)
    }
  }
  // Twinkling star glints riding the rainbow arc.
  for (let k = 0; k < 7; k++) {
    const u = ((k + 0.5) / 7) * progress
    const ang = Math.PI + u * Math.PI
    const rad = Tuning.rainbowRadius - 68
    const sx = cx + Math.cos(ang) * rad
    const sy = cy + Math.sin(ang) * rad
    const pulse = 26 + 10 * Math.sin(f.time * 4.5 + k)
    Quads.shape(r, Shape.star, sx, sy, pulse, pulse, Color.WHITE, 1, Blend.additive, 0.78 * progress, f.time + k)
  }
}

function drawFlowers(f: GardenFinale, r: Quads.Quads, things: GardenArt.GardenThings | null): void {
  for (let i = 0; i < f.flowers.length; i++) {
    const fl = f.flowers[i]!
    const u = smoothstep(0, 1, sat((f.bloom - fl.delay * 0.45) / 0.55))
    if (u <= 0.01) continue
    const sway = Math.sin(f.time * 2.5 + i) * 0.06
    const frame: SkyFrame.SkyFrame | null = things === null ? null
      : fl.kind === 0 ? things.flowerPink
      : fl.kind === 1 ? things.flowerGold
      : things.flowerPurple
    if (things !== null && frame !== null) {
      CloudsArt.atlasPart(r, things.texture, frame, fl.x, fl.y, 92 * fl.scale * u, null, sway)
      continue
    }
    const h = 64 * fl.scale * u
    Quads.shape(r, Shape.box, fl.x, fl.y - h * 0.5, 10 * u, h, STEM_GREEN, 1, Blend.alpha, 0.96, sway)
    const pet = FLOWER_PETALS[fl.kind]!
    const headY = fl.y - h
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * TAU + sway
      Quads.shape(r, Shape.disc, fl.x + Math.cos(a) * 16 * u, headY + Math.sin(a) * 16 * u, 22 * u, 22 * u, pet)
    }
    Quads.shape(r, Shape.disc, fl.x, headY, 16 * u, 16 * u, FLOWER_CENTER)
  }
}

function drawButterflies(f: GardenFinale, r: Quads.Quads, things: GardenArt.GardenThings | null): void {
  const alpha = smoothstep(0, 1, f.bloom)
  for (let i = 0; i < f.butterflies.length; i++) {
    const b = f.butterflies[i]!
    const ang = f.time * b.speed + b.phase
    const bx = b.centerX + Math.cos(ang) * b.radiusX
    const by = b.centerY + Math.sin(ang * 1.4) * b.radiusY
    const flap = Math.sin(f.time * 14 + b.phase)
    const open = flap >= 0
    if (things !== null && things.butterfly1 !== null) {
      const frame = open || things.butterfly2 === null ? things.butterfly1 : things.butterfly2
      CloudsArt.atlasPart(r, things.texture, frame, bx, by, b.size, null, flap * 0.14, Color.WHITE, alpha)
      continue
    }
    const wingW = b.size * (0.42 + 0.34 * Math.abs(flap))
    const col = BUTTERFLY_COLORS[b.hue]!
    Quads.shape(r, Shape.disc, bx - wingW * 0.48, by, wingW, b.size * 0.68, col, 1, Blend.alpha, 0.9 * alpha, -0.25)
    Quads.shape(r, Shape.disc, bx + wingW * 0.48, by, wingW, b.size * 0.68, col, 1, Blend.alpha, 0.9 * alpha, 0.25)
    Quads.shape(r, Shape.box, bx, by, b.size * 0.14, b.size * 0.56, Color.rgb(92, 62, 108), 1, Blend.alpha, 0.95 * alpha)
  }
}
