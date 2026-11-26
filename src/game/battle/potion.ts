// Port of FairyWings/Game/Battle/GemSky.swift (Potion)
import { approach, f32, f32Add, fract, lerp, sat, smooth } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as BattleArt from './battleArt'

/**
 * The magic potion (docs/level4/DESIGN.md §5.2), pinned to the screen (screen units: the screen
 * is 1080 tall, its middle at (0, 0)). It waits at the very top while she catches gems, a little
 * fuller with every one (a light flies up into it from where the gem was); full, it glows,
 * floats down to the bottom middle of the screen, its cork pops, and out comes the next reading
 * challenge (`mouth`, where the story tosses it from).
 */
export type Potion = {
  /** Read only. */
  stage: Stage
  stageTime: number
  /** How many gems fill it, and how many are in. Read only. */
  goal: number
  count: number
  /** The liquid shown (catching up with `count / goal`). Read only. */
  level: number
  // Private state.
  readonly battle: BattleArt.BattleThings | null
  /** Its colour this time. */
  hue: number
  time: number
  /** The lights flying up: `lightCount` of the kept records (Swift's `[(from: Vec2, time: Float)]`). */
  readonly lights: Light[]
  lightCount: number
}

/** A gem's light flying up into it. */
type Light = { x: number; y: number; time: number }

/** Tunables (screen units). */
export const Tuning = {
  /** At the top (just under the HUD's buttons): its middle and height; down low: its middle and how much bigger. */
  top: { x: 0, y: -330 } as Readonly<Vec2>,
  height: 190,
  low: { x: 0, y: 300 } as Readonly<Vec2>,
  lowGrow: 1.5,
  /** Floating down takes this long; the cork pops this long after it's down. */
  sinkFor: 1.8,
  popAfter: 0.6,
  /** The liquid catches up with the gems this fast (fill per second). */
  fillRate: 0.9,
  /** A gem's light takes this long to fly up into it. */
  lightFor: 0.6,
  /** The painted liquid's inside runs between these fractions of its frame's height, and its
   *  neck opens this far down (process_level4.py prints them). */
  insideTop: 0.183,
  insideBottom: 0.945,
  neck: 0.176,
} as const

export type Stage = 'hidden' | 'appearing' | 'waiting' | 'sinking' | 'popped' | 'leaving'

/** At most this many lights fly at once. */
const maxLights = 12

export function create(battle: BattleArt.BattleThings | null): Potion {
  const lights: Light[] = []
  for (let i = 0; i < maxLights; i++) lights.push({ x: 0, y: 0, time: 0 })
  return { stage: 'hidden', stageTime: 0, goal: 10, count: 0, level: 0, battle, hue: 0.83, time: 0, lights, lightCount: 0 }
}

export function full(p: Potion): boolean {
  return p.count >= p.goal
}

export function visible(p: Potion): boolean {
  return p.stage !== 'hidden'
}

/** Down low with its cork out: the reading can come out of it. */
export function ready(p: Potion): boolean {
  return p.stage === 'popped'
}

function enter(p: Potion, s: Stage): void {
  p.stage = s
  p.stageTime = 0
}

/** Appears empty at the top, `goal` gems to fill, its liquid this colour (hue in turns). */
export function appear(p: Potion, goal: number, hue: number): void {
  p.goal = goal
  p.count = 0
  p.level = 0
  p.hue = hue
  p.lightCount = 0
  enter(p, 'appearing')
}

/** A gem caught at `from` (screen units): its light flies up and the potion fills a little. Event time. */
export function add(p: Potion, fromX: number, fromY: number): void {
  if (p.stage !== 'appearing' && p.stage !== 'waiting') return
  p.count = Math.min(p.goal, p.count + 1)
  if (p.lightCount >= maxLights) return
  const l = p.lights[p.lightCount++]
  l.x = fromX
  l.y = fromY
  l.time = 0
}

/** Floats down to the bottom middle and pops its cork. */
export function sink(p: Potion): void {
  enter(p, 'sinking')
}

/** Fades away (the reading's out). */
export function leave(p: Potion): void {
  enter(p, 'leaving')
}

export function update(p: Potion, dt: number): void {
  p.time += dt
  p.stageTime = f32Add(p.stageTime, dt)
  p.level = approach(p.level, p.count / Math.max(p.goal, 1), Tuning.fillRate * dt)
  ageLights(p, dt)
  switch (p.stage) {
    case 'appearing':
      if (p.stageTime >= f32(0.6)) enter(p, 'waiting')
      return
    case 'sinking':
      if (p.stageTime >= f32(f32(Tuning.sinkFor) + f32(Tuning.popAfter))) enter(p, 'popped')
      return
    case 'leaving':
      if (p.stageTime >= f32(0.8)) enter(p, 'hidden')
      return
    case 'hidden':
    case 'waiting':
    case 'popped':
      return
  }
}

/** Every light a step older; the ones in the potion go (in place, keeping the order: Swift's
 *  `removeAll(where:)`). The records stay, swapped to the end. */
function ageLights(p: Potion, dt: number): void {
  const lights = p.lights
  let kept = 0
  for (let i = 0; i < p.lightCount; i++) {
    const l = lights[i]
    l.time = f32Add(l.time, dt)
    if (l.time >= f32(Tuning.lightFor)) continue
    lights[i] = lights[kept]
    lights[kept++] = l
  }
  p.lightCount = kept
}

/** Where it is now and how big: its middle and its height (Swift's `place`), in module scratch. */
let placeX = 0
let placeY = 0
let placeH = 0

function place(p: Potion): void {
  switch (p.stage) {
    case 'hidden':
    case 'appearing':
    case 'waiting':
      placeX = Tuning.top.x
      placeY = Tuning.top.y
      placeH = Tuning.height * smooth(sat(p.stage === 'appearing' ? p.stageTime / 0.6 : 1))
      return
    case 'sinking': {
      const u = smooth(sat(p.stageTime / Tuning.sinkFor))
      placeX = lerp(Tuning.top.x, Tuning.low.x, u)
      placeY = lerp(Tuning.top.y, Tuning.low.y, u) - 50 * Math.sin(Math.PI * u)
      placeH = Tuning.height * lerp(1, Tuning.lowGrow, u)
      return
    }
    case 'popped':
    case 'leaving':
      placeX = Tuning.low.x
      placeY = Tuning.low.y
      placeH = Tuning.height * Tuning.lowGrow
      return
  }
}

/** Its open neck (the reading comes out of it), screen units, into `out`. */
export function mouth(p: Potion, out: Vec2): Vec2 {
  place(p)
  out.x = placeX
  out.y = placeY + (p.battle !== null && p.battle.bottle !== null ? (Tuning.neck - 0.5) * placeH : -0.55 * placeH)
  return out
}

// MARK: Drawing

const liquid = Color.rgba(0, 0, 0, 0)
const LIGHT_SPARKLE = Color.rgba(255, 255, 255, 0.95)

/** Screen view. Frame path. */
export function draw(p: Potion, r: Quads.Quads): void {
  if (!visible(p)) return
  place(p)
  const cx = placeX
  const cy = placeY
  const h = placeH
  const fade = p.stage === 'leaving' ? 1 - sat(p.stageTime / 0.8) : 1
  Color.hslInto(liquid, p.hue, 0.85, 0.62)
  const glowing = p.stage === 'sinking' || p.stage === 'popped' || full(p)
  const pulse = 0.6 + 0.4 * Math.sin(6 * p.time)
  Quads.shape(r, Shape.glow, cx, cy, 1.8 * h, 1.8 * h, liquid, (glowing ? 0.6 * pulse : 0.2) * fade, Blend.additive, 0.4)
  const battle = p.battle
  if (battle !== null && battle.bottle !== null && battle.liquid !== null) {
    const bottle = battle.bottle
    const inside = battle.liquid
    const w = (h * bottle.w) / bottle.h
    // The liquid shows from the bottom of the inside up to its level.
    const top = lerp(Tuning.insideBottom, Tuning.insideTop, p.level)
    const v0 = inside.v0 + (inside.v1 - inside.v0) * top
    const shown = 1 - top
    Quads.image(r, battle.texture, cx, cy + h * (top + shown / 2 - 0.5), w, h * shown, inside.u0, v0, inside.u1, inside.v1, liquid,
      fade)
    Quads.image(r, battle.texture, cx, cy, w, h, bottle.u0, bottle.v0, bottle.u1, bottle.v1, Color.WHITE, fade)
    const cork = battle.cork
    if (cork !== null && p.stage !== 'popped' && p.stage !== 'leaving') {
      Quads.image(r, battle.texture, cx, cy, w, h, cork.u0, cork.v0, cork.u1, cork.v1, Color.WHITE, fade)
    }
  } else {
    drawStandIn(p, r, cx, cy, h, fade)
  }
  // A light flying up from each gem caught.
  for (let i = 0; i < p.lightCount; i++) {
    const l = p.lights[i]
    const u = smooth(l.time / Tuning.lightFor)
    const lx = lerp(l.x, cx, u)
    const ly = lerp(l.y, cy, u) - 120 * Math.sin(Math.PI * u)
    Quads.shape(r, Shape.glow, lx, ly, 90, 90, liquid, 0.9, Blend.additive)
    Quads.shape(r, Shape.sparkle, lx, ly, 70, 70, LIGHT_SPARKLE, 1, Blend.additive, 0, 6 * l.time)
  }
}

const GLASS = Color.rgb(230, 240, 255)
const WHITE_RGB = Color.rgb(255, 255, 255)
const BAND = Color.rgb(240, 200, 90)
const CORK = Color.rgb(190, 140, 90)

/** Until it's painted: a round flask of glass with a long neck, its liquid rising inside. */
function drawStandIn(p: Potion, r: Quads.Quads, cx: number, cy: number, h: number, fade: number): void {
  const bulb = 0.62 * h
  const bulbY = cy + 0.18 * h
  Quads.shape(r, Shape.disc, cx, bulbY, bulb, bulb, GLASS, 0.35 * fade, Blend.alpha, 0.85)
  // The liquid: an ellipse settling in the bottom of the bulb, taller as it fills.
  if (p.level > 0.01) {
    const lh = bulb * p.level
    Quads.shape(r, Shape.disc, cx, bulbY + bulb / 2 - lh / 2, bulb * (0.7 + 0.3 * Math.sqrt(p.level)), lh, liquid, 0.95 * fade,
      Blend.alpha, 0.85)
    for (let k = 0; k < 3; k++) {
      const bt = fract(0.6 * p.time + k / 3)
      Quads.shape(r, Shape.disc, cx + (k - 1) * 0.12 * bulb, bulbY + bulb / 2 - bt * lh, 14, 14, WHITE_RGB, 0.7 * (1 - bt) * fade,
        Blend.alpha, 0.85)
    }
  }
  Quads.shape(r, Shape.ring, cx, bulbY, bulb, bulb, WHITE_RGB, 0.85 * fade, Blend.alpha, 0.05)
  Quads.shape(r, Shape.box, cx, cy - 0.32 * h, 0.2 * h, 0.34 * h, GLASS, 0.5 * fade, Blend.alpha, 0.3)
  Quads.shape(r, Shape.box, cx, cy - 0.2 * h, 0.26 * h, 0.05 * h, BAND, fade, Blend.alpha, 0.5)
  if (p.stage !== 'popped' && p.stage !== 'leaving') {
    Quads.shape(r, Shape.box, cx, cy - 0.52 * h, 0.18 * h, 0.12 * h, CORK, fade, Blend.alpha, 0.4)
  }
  Quads.shape(r, Shape.glow, cx - 0.12 * bulb, bulbY - 0.2 * bulb, 0.3 * bulb, 0.2 * bulb, WHITE_RGB, 0.6 * fade, Blend.additive)
}
