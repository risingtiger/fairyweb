// Port of FairyWings/Game/ClimbReading/GuideOrb.swift
// Also holds this file's `extension PerchColor` (`orbHue`).
import { closed } from '../../engine/core/closedRange'
import { f32, f32Add, f32Sub, fract, lerp, sat, smooth, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Damped from '../../engine/core/damped'
import * as Rng from '../../engine/core/rng'
import * as Spring from '../../engine/core/spring'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as PerchColor from '../climb/perchColor'
import type * as Effects from '../fx/effects'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as Story from '../quest/story'
import type * as ClueProtocols from './clueProtocols'

/**
 * What the orb is doing. `hidden`: not there. `forming`: sparkles gathering where it will pop (after
 * an optional delay). `aside`: hovering to one side of the screen, bobbing. `guiding`: drifting over
 * to the right perch. `beckoning`: hovering over the right perch, beckoning. `diving`: diving into
 * the perch she landed on.
 */
export type Mode = 'hidden' | 'forming' | 'aside' | 'guiding' | 'beckoning' | 'diving'

/** Every mode, in order (`Mode.allCases`). */
export const allModes: readonly Mode[] = ['hidden', 'forming', 'aside', 'guiding', 'beckoning', 'diving']

/**
 * The color orb's hue for a sentence naming this colour, in turns (null: it goes rainbow — white and
 * brown make a dull orb). Swift's `PerchColor.orbHue` (an extension in GuideOrb.swift).
 * Filled in already (a constant table): `Tuning.palettes` reads it when this module loads.
 */
export function orbHue(color: PerchColor.PerchColor): number | null {
  return ORB_HUES[color]
}

const ORB_HUES: Readonly<Record<PerchColor.PerchColor, number | null>> = {
  red: 0.995,
  yellow: 0.14,
  green: 0.34,
  pink: 0.91,
  blue: 0.6,
  purple: 0.78,
  white: null,
  brown: null,
}

const RAINBOW: readonly Color.Color[] = Array.from({ length: 12 }, (_, i) => Color.hsl(i / 12, 0.95, 0.62))

/** Tunables (DESIGN §6.2). */
export const Tuning = {
  /**
   * Sparkles gather for this long before the orb pops, seconds (the design's ~0.6 s, cut to keep
   * pace with the quicker dissolve).
   */
  gatherFor: 0.3,
  /** …from up to this far away, world units, this many a second. */
  gatherRadius: 460,
  gatherRate: 70,
  /** Hovering aside: this fraction of the view's width either side of its middle… */
  asideX: 0.35,
  /** …and this far above the view's middle (the middle of its upper third), world units. */
  asideY: -360,
  /** It glides to (and keeps up with) its spot aside over about this long, seconds. */
  asideSmoothing: 0.45,
  /** Its bob: ± world units, at this many radians a second. */
  bob: 16,
  bobRate: 2.4,
  /** Drifting over to the right perch takes this long, seconds, arcing this high in the middle, world units. */
  guideFor: 1.4,
  guideArc: 90,
  /** It hovers this far above the right perch's surface, world units. */
  hoverAbove: 170,
  /** A beckoning ring this often, seconds (after a wrong pick, `urgentEvery`). */
  beckonEvery: 1.2,
  urgentEvery: 0.8,
  /** A ring grows from the orb's body to this wide over `ringLife` seconds (world units). */
  ringSize: 560,
  ringLife: 1.0,
  /** Rings alive at once. */
  rings: 4,
  /** After a wrong pick it shines this much brighter (and its rings grow this much bigger). */
  urgentBoost: 0.6,
  urgentRingGrow: 0.3,
  /** A flash of extra brightness (the pop, a wrong pick) fades this much per second. */
  flashDecay: 1.5,
  /** Diving into the perch takes this long, seconds. */
  diveFor: 0.55,
  /**
   * Sizes, world units: the soft bloom (glow layer), the halo, the body, the hot core and its
   * four-point twinkle. Big, so a child's eye finds it at once.
   */
  bloom: 640,
  halo: 300,
  body: 104,
  core: 86,
  twinkle: 230,
  /** Comet tail: samples kept, and how often one is taken, seconds. */
  tail: 14,
  tailEvery: 1.0 / 45,
  /** Little lights circling it: how many, how far out (world units), radians a second. */
  moons: 4,
  moonRadius: 120,
  moonSpeed: 2.2,
  /** Sparkles shed a second while it moves fast / while it hovers. */
  shedMoving: 26,
  shedHovering: 7,
  /** "Moving fast" means faster than this, world units a second. */
  movingSpeed: 120,
  /** Without a colour word it goes once round the rainbow in this many seconds. */
  rainbowPeriod: 4,
  /** Its colour's saturation and lightness (hsl). */
  saturation: 0.95,
  lightness: 0.6,
  /** The pop's size spring (stiffness 1/s², damping 1/s) and the size it starts from (× full). */
  popStiffness: 140,
  popDamping: 9,
  popFrom: 0.25,
  /** The pop's sound: its volume and rate (pitch). */
  popVolume: 0.8,
  popRate: 0.85,
  /** Random numbers (the gathering sparkles). */
  seed: 6180,
  /** A sparkle shed as it moves (world effects). */
  shed: ParticlePool.makeSpray({
    count: 1,
    shape: Shape.sparkle,
    spread: Math.PI,
    speed: closed(10, 60),
    rise: 25,
    jitter: { x: 40, y: 40 },
    life: closed(0.5, 0.9),
    size: closed(26, 44),
    end: closed(6, 6),
    drag: 1.2,
    spin: 5,
    colors: [Color.WHITE],
    shine: [Color.rgb(255, 252, 240)],
    shineChance: 0.35,
  }),
  /** The pop: sparkles flung out in a ring. */
  pop: ParticlePool.makeSpray({
    count: 30,
    shape: Shape.sparkle,
    spread: 0.25,
    even: true,
    speed: closed(260, 720),
    life: closed(0.5, 0.9),
    size: closed(36, 60),
    end: closed(10, 10),
    drag: 3,
    gravity: 200,
    spin: 6,
    colors: [Color.WHITE],
    shine: [Color.rgb(255, 252, 240)],
    shineChance: 0.3,
  }),
  /** Diving in: a fountain of sparkles out of the perch. */
  splash: ParticlePool.makeSpray({
    count: 26,
    shape: Shape.sparkle,
    direction: -Math.PI / 2,
    spread: 1.1,
    speed: closed(240, 760),
    life: closed(0.6, 1.1),
    size: closed(36, 58),
    end: closed(10, 10),
    drag: 1.5,
    gravity: 700,
    spin: 6,
    colors: [Color.WHITE],
    shine: [Color.rgb(255, 252, 240)],
    shineChance: 0.3,
  }),
  /**
   * The sparkle palettes: one per `PerchColor` (its hue, lighter and darker; index = the colour's
   * place in `PerchColor.allPerchColors`), and the rainbow last (for sentences with no colour, and
   * the colours with no hue of their own).
   */
  palettes: [
    ...PerchColor.allPerchColors.map((c): readonly Color.Color[] => {
      const h = orbHue(c)
      if (h === null) return RAINBOW
      return [Color.hsl(h, 0.95, 0.62), Color.hsl(h, 0.95, 0.72), Color.hsl(h + 0.04, 0.9, 0.66), Color.hsl(h - 0.04, 0.9, 0.58)]
    }),
    RAINBOW,
  ] as readonly (readonly Color.Color[])[],
  rainbow: RAINBOW,
  /** The rainbow's index in `palettes`. */
  rainbowPalette: PerchColor.allPerchColors.length,
} as const

/**
 * The color orb (DESIGN §6.2, steps 6–9). The climb keeps it hidden until she has found the right
 * perch herself (`appear`): sparkles gather about 170 above it, the orb pops out of them, hovers a
 * moment and dives into the perch with a splash of sparkles — her prize.
 *
 * It can also guide (`form`, `guide`): sparkles gather where the sentence was and the orb pops out
 * of them, drifts off to one side of the screen and hovers, bobbing; then it drifts over to the
 * right perch and hovers above its surface (following its drift), sending out a beckoning ring
 * every 1.2 s — brighter and quicker after a wrong pick — until she lands there.
 *
 * It looks like a big star orb (core, halo, comet tail, twinkle and little circling lights) in the
 * colour the sentence names ("A Red Flower" → red), or cycling through the rainbow when the sentence
 * names no colour. Procedural shapes only; its big soft bloom goes through the renderer's
 * half-resolution glow layer.
 *
 * World space. Each step: `update` (the view places its hovering spot aside). Draw with `draw` in
 * the world camera view. Nothing here allocates after `create`.
 */
export type GuideOrb = {
  /** The world's effects (sparkles, the pop, the splash; null: none). */
  readonly effects: Effects.Effects | null
  /** Sound effects (the pop; null: silent). */
  readonly sound: SpectacleProtocols.SoundPlayer | null
  /** What it's doing, and for how long, seconds. */
  mode: Mode
  modeTime: number
  /** Where it is now (latest step), world units. Its own record: read the fields, never keep it. */
  readonly position: Vec2
  /** 0 normally; 1 once she has picked a wrong perch (it beckons brighter and quicker). */
  urgency: number
  /** Beckoning rings sent out since it reached the right perch. */
  beckons: number
  /** Which side of the screen it hovers on while waiting (−1 left, +1 right). */
  side: number
  /** The colour it takes (null: the rainbow). */
  color: PerchColor.PerchColor | null
  // Private state (this module only).
  readonly previous: Vec2
  flash: number
  /** 0…1: how much of it shows (it fades as it sinks into the perch). */
  presence: number
  formDelay: number
  /** Where a drift or a dive began. */
  readonly from: Vec2
  readonly ax: Damped.Damped
  readonly ay: Damped.Damped
  target: ClueProtocols.ClueCandidate | null
  readonly size: Spring.Spring
  beckonClock: number
  /** Seconds since each ring was sent (`NEVER`: not sent). */
  readonly ringAge: number[]
  /** The comet tail's samples (a ring buffer). */
  readonly tail: Vec2[]
  tailHead: number
  tailCount: number
  tailClock: number
  time: number
  /** Forming over the right perch (`appear`): it pops there and stays, rather than going aside. */
  overTarget: boolean
  readonly rng: Rng.Rng
}

/** Swift's `Float.greatestFiniteMagnitude`: a ring never sent. */
const NEVER = 3.4028234663852886e38

/** Load time. */
export function create(effects: Effects.Effects | null, sound: SpectacleProtocols.SoundPlayer | null): GuideOrb {
  const tail: Vec2[] = []
  for (let i = 0; i < Tuning.tail; i++) tail.push({ x: 0, y: 0 })
  return {
    effects, sound, mode: 'hidden', modeTime: 0, position: { x: 0, y: 0 }, urgency: 0, beckons: 0, side: 1, color: null,
    previous: { x: 0, y: 0 }, flash: 0, presence: 0, formDelay: 0, from: { x: 0, y: 0 }, ax: Damped.create(),
    ay: Damped.create(), target: null, size: Spring.create(Tuning.popStiffness, Tuning.popDamping, 1, 1), beckonClock: 0,
    ringAge: new Array<number>(Tuning.rings).fill(NEVER), tail, tailHead: 0, tailCount: 0, tailClock: 0, time: 0,
    overTarget: false, rng: Rng.create(Tuning.seed),
  }
}

// MARK: Read-only views

/** True from the pop until it has sunk into the perch. */
export function shown(orb: GuideOrb): boolean {
  switch (orb.mode) {
    case 'hidden':
    case 'forming':
      return false
    case 'aside':
    case 'guiding':
    case 'beckoning':
    case 'diving':
      return true
  }
}

/** True while it hovers over the right perch, beckoning. */
export function atTarget(orb: GuideOrb): boolean {
  return orb.mode === 'beckoning'
}

/** Its position between the last two steps, into `out`. Frame path. (Swift `position(alpha:)`.) */
export function positionAlpha(orb: GuideOrb, alpha: number, out: Vec2): Vec2 {
  out.x = lerp(orb.previous.x, orb.position.x, alpha)
  out.y = lerp(orb.previous.y, orb.position.y, alpha)
  return out
}

/**
 * The spot it hovers at over the right perch now, into `out`; false (and `out` untouched) when it
 * has none, or it's gone.
 */
export function hoverPoint(orb: GuideOrb, out: Vec2): boolean {
  const t = orb.target
  if (t === null || t.gone()) return false
  out.x = t.surfaceX()
  out.y = t.surfaceY() - Tuning.hoverAbove + bobOffset(orb)
  return true
}

/** Its sparkle palette. */
function palette(orb: GuideOrb): Color.Color[] {
  const i = orb.color === null ? Tuning.rainbowPalette : PerchColor.allPerchColors.indexOf(orb.color)
  return Tuning.palettes[i] as Color.Color[]
}

function bobOffset(orb: GuideOrb): number {
  return Tuning.bob * Math.sin(Tuning.bobRate * orb.time)
}

// MARK: Driving

/**
 * Starts forming at (x, y), world units: after `delay` seconds sparkles gather there for 0.6 s, then
 * it pops and drifts to its spot on `side` (−1 left, +1 right) of the screen. `color` is the colour
 * the sentence names (null: rainbow).
 */
export function form(
  orb: GuideOrb,
  x: number,
  y: number,
  color: PerchColor.PerchColor | null,
  side: number,
  delay = 0,
): void {
  orb.color = color
  orb.side = side < 0 ? -1 : 1
  orb.formDelay = f32(Math.max(0, delay))
  orb.position.x = x
  orb.position.y = y
  orb.previous.x = x
  orb.previous.y = y
  orb.target = null
  orb.urgency = 0
  orb.flash = 0
  orb.presence = 0
  orb.beckons = 0
  orb.tailCount = 0
  orb.overTarget = false
  orb.ringAge.fill(NEVER)
  enter(orb, 'forming')
}

/**
 * She found the right perch: the orb gathers and pops about 170 above `candidate` and hovers there
 * (beckoning) until it is told to `dive` into it. `color` as for `form`. (Swift `appear(over:color:)`.)
 */
export function appear(orb: GuideOrb, candidate: ClueProtocols.ClueCandidate, color: PerchColor.PerchColor | null): void {
  form(orb, candidate.surfaceX(), candidate.surfaceY() - Tuning.hoverAbove, color, 1)
  orb.target = candidate
  orb.overTarget = true
}

/** Drifts over to hover above `candidate` (from aside, or from over another perch). (Swift `guide(to:)`.) */
export function guide(orb: GuideOrb, candidate: ClueProtocols.ClueCandidate): void {
  if (orb.mode !== 'aside' && orb.mode !== 'guiding' && orb.mode !== 'beckoning') return
  orb.target = candidate
  orb.from.x = orb.position.x
  orb.from.y = orb.position.y
  enter(orb, 'guiding')
}

/** A wrong perch was picked: from now on it beckons brighter and quicker, starting now. */
export function urge(orb: GuideOrb): void {
  if (!shown(orb)) return
  orb.urgency = 1
  orb.flash = 1
  orb.beckonClock = Math.min(orb.beckonClock, f32(0.1))
}

/** She landed on `candidate` (the right one): the orb dives into it and is gone. (Swift `dive(into:)`.) */
export function dive(orb: GuideOrb, candidate: ClueProtocols.ClueCandidate): void {
  switch (orb.mode) {
    case 'aside':
    case 'guiding':
    case 'beckoning':
      break
    case 'forming':
      if (!orb.overTarget) {
        reset(orb)
        return
      }
      // Over the perch but not popped yet: it pops where it is and dives at once.
      pop(orb)
      break
    case 'hidden':
    case 'diving':
      return
  }
  orb.target = candidate
  orb.from.x = orb.position.x
  orb.from.y = orb.position.y
  enter(orb, 'diving')
}

/** Gone at once (no splash). */
export function reset(orb: GuideOrb): void {
  orb.target = null
  orb.presence = 0
  enter(orb, 'hidden')
}

// MARK: Step

const to: Vec2 = { x: 0, y: 0 }

/** One step. `view` is the camera's view now (its hovering spot aside follows the screen). Frame path. */
export function update(orb: GuideOrb, dt: number, view: Story.QuestView): void {
  orb.time += dt
  orb.modeTime = f32Add(orb.modeTime, dt)
  orb.previous.x = orb.position.x
  orb.previous.y = orb.position.y
  Spring.update(orb.size, dt)
  orb.flash = Math.max(0, orb.flash - Tuning.flashDecay * dt)
  for (let i = 0; i < Tuning.rings; i++) if (orb.ringAge[i] < NEVER) orb.ringAge[i] = f32Add(orb.ringAge[i], dt)

  switch (orb.mode) {
    case 'hidden':
      return
    case 'forming': {
      const g = f32Sub(orb.modeTime, orb.formDelay)
      if (g >= 0 && g < f32(Tuning.gatherFor)) gather(orb, dt, f32Sub(Tuning.gatherFor, g))
      if (g >= f32(Tuning.gatherFor)) pop(orb)
      break
    }
    case 'aside': {
      const x = view.x + orb.side * Tuning.asideX * view.width
      const y = view.y + Tuning.asideY + bobOffset(orb)
      orb.position.x = Damped.follow(orb.ax, x, Tuning.asideSmoothing, dt)
      orb.position.y = Damped.follow(orb.ay, y, Tuning.asideSmoothing, dt)
      break
    }
    case 'guiding':
      updateGuiding(orb)
      break
    case 'beckoning':
      if (hoverPoint(orb, to)) {
        orb.position.x = to.x
        orb.position.y = to.y
      }
      orb.beckonClock = f32Sub(orb.beckonClock, dt)
      if (orb.beckonClock <= 0) {
        beckon(orb)
        orb.beckonClock = f32Add(orb.beckonClock, orb.urgency > 0 ? Tuning.urgentEvery : Tuning.beckonEvery)
      }
      break
    case 'diving':
      if (updateDiving(orb)) return
      break
  }
  if (!shown(orb)) return
  trail(orb, dt)
}

function updateGuiding(orb: GuideOrb): void {
  if (!hoverPoint(orb, to)) return
  const u = sat(f32(orb.modeTime / f32(Tuning.guideFor)))
  const k = smooth(u)
  orb.position.x = lerp(orb.from.x, to.x, k)
  orb.position.y = lerp(orb.from.y, to.y, k) - Tuning.guideArc * Math.sin(Math.PI * u)
  if (u >= 1) {
    enter(orb, 'beckoning')
    orb.beckonClock = 0
  }
}

/** Diving into the perch; true once it's in (it splashed and is gone). */
function updateDiving(orb: GuideOrb): boolean {
  const t = orb.target
  if (t !== null) {
    to.x = t.surfaceX()
    to.y = t.surfaceY()
  } else {
    to.x = orb.from.x
    to.y = orb.from.y + Tuning.hoverAbove
  }
  const u = sat(f32(orb.modeTime / f32(Tuning.diveFor)))
  orb.position.x = lerp(orb.from.x, to.x, u * u)
  orb.position.y = lerp(orb.from.y, to.y, u * u)
  orb.presence = 1 - smooth(sat((u - 0.55) / 0.45))
  if (!(u >= 1)) return false
  splash(orb, to.x, to.y)
  reset(orb)
  return true
}

// MARK: Drawing

const p: Vec2 = { x: 0, y: 0 }
const c = Color.rgb(0, 0, 0)
const ringColor = Color.rgb(0, 0, 0)
const coreColor = Color.rgb(0, 0, 0)

/**
 * Draws it in the world camera view: its bloom (half-resolution glow layer), beckoning rings, comet
 * tail, halo, body, core, twinkle and circling lights. Frame path.
 */
export function draw(orb: GuideOrb, r: Quads.Quads, alpha: number): void {
  const t = orb.time
  positionAlpha(orb, alpha, p)
  colorNow(orb, c)
  if (orb.mode === 'forming') {
    drawGathering(orb, r, t)
    return
  }
  if (!shown(orb) || !(orb.presence > 0.001)) return
  const a = orb.presence
  const s = Math.max(0, orb.size.value) * (orb.mode === 'diving' ? lerp(1, 0.35, sat(orb.modeTime / Tuning.diveFor)) : 1)
  const tw = 0.5 + 0.5 * Math.sin(5 * t)
  const bright = 1 + Tuning.urgentBoost * orb.urgency + 0.5 * orb.flash

  // The bloom: big and soft, so it goes to the half-resolution glow layer.
  const bloom = Tuning.bloom * s * (0.9 + 0.15 * tw) * (1 + 0.25 * orb.urgency)
  Quads.beginGlowLayer(r)
  Quads.shape(r, Shape.glow, p.x, p.y, bloom, bloom, c, Math.min(1, 0.36 * bright) * a, Blend.alpha, 0)
  Quads.endGlowLayer(r)

  // Beckoning rings.
  Color.whitenedInto(ringColor, c, 0.35)
  const ringMax = Tuning.ringSize * (1 + Tuning.urgentRingGrow * orb.urgency)
  for (let i = 0; i < Tuning.rings; i++) {
    if (!(orb.ringAge[i] < f32(Tuning.ringLife))) continue
    const u = orb.ringAge[i] / Tuning.ringLife
    const e = 1 - (1 - u) * (1 - u)
    const d = lerp(Tuning.body * s, ringMax, e)
    Quads.shape(r, Shape.ring, p.x, p.y, d, d, ringColor, (1 - u) * (0.7 + 0.3 * orb.urgency) * a, Blend.alpha, 0.05)
  }

  // The comet tail, oldest samples faintest.
  for (let k = 1; k < orb.tailCount; k++) {
    const q = orb.tail[(orb.tailHead - k + Tuning.tail) % Tuning.tail]
    const f = 1 - k / Tuning.tail
    const ts = Tuning.body * (0.35 + 0.55 * f) * s
    Quads.shape(r, Shape.disc, q.x, q.y, ts, ts, c, 0.55 * f * f * a, Blend.alpha, 0.3)
  }

  // Halo, body, hot core, twinkle.
  const hs = Tuning.halo * s * (0.9 + 0.2 * tw)
  Quads.shape(r, Shape.glow, p.x, p.y, hs, hs, c, Math.min(1, (0.5 + 0.15 * tw) * bright) * a, Blend.alpha, 0.2)
  const bs = Tuning.body * s
  Quads.shape(r, Shape.disc, p.x, p.y, bs, bs, c, 0.95 * a, Blend.alpha, 0.45)
  const cs = Tuning.core * s * (0.9 + 0.2 * tw)
  Quads.shape(r, Shape.orb, p.x, p.y, cs, cs, Color.whitenedInto(coreColor, c, 0.75), a, Blend.additive)
  const ws = Tuning.twinkle * s * (0.85 + 0.3 * tw) * Math.min(1.4, bright)
  Quads.shape(r, Shape.sparkle, p.x, p.y, ws, ws, Color.WHITE, 0.85 * a, Blend.additive, 0, 0.8 * t)

  // Little lights circling it.
  for (let m = 0; m < Tuning.moons; m++) {
    const ang = Tuning.moonSpeed * t + m / Tuning.moons * TAU
    const ms = (22 + 12 * Math.sin(4 * t + 2 * m)) * s
    Quads.shape(r, Shape.sparkle, p.x + Math.cos(ang) * Tuning.moonRadius * s, p.y + Math.sin(ang) * 0.55 * Tuning.moonRadius * s,
      ms, ms, ringColor, 0.9 * a, Blend.additive, 0, 2 * t + m)
  }
}

/** The gathering glow, growing as the sparkles arrive. */
function drawGathering(orb: GuideOrb, r: Quads.Quads, t: number): void {
  const g = f32Sub(orb.modeTime, orb.formDelay)
  if (!(g > 0)) return
  const u = sat(g / Tuning.gatherFor)
  const s = 60 + 280 * u * u
  Quads.shape(r, Shape.glow, p.x, p.y, s, s, c, 0.55 * u, Blend.additive, 0.3)
  Quads.shape(r, Shape.sparkle, p.x, p.y, 0.8 * s, 0.8 * s, Color.WHITE, 0.7 * u, Blend.additive, 0, 3 * t)
}

// MARK: Beats

function enter(orb: GuideOrb, m: Mode): void {
  orb.mode = m
  orb.modeTime = 0
}

/** Its colour now (the named colour, or the rainbow turning), into `out`. */
function colorNow(orb: GuideOrb, out: Color.Color): Color.Color {
  const h = orb.color === null ? null : orbHue(orb.color)
  if (h !== null) return Color.hslInto(out, h, Tuning.saturation, Tuning.lightness)
  return Color.hslInto(out, fract(orb.time / Tuning.rainbowPeriod), Tuning.saturation, Tuning.lightness)
}

const particle = ParticlePool.makeParticle(0, 0)

/** Sparkles fly in from all round and arrive together at the pop (`left` seconds from now). */
function gather(orb: GuideOrb, dt: number, left: number): void {
  const effects = orb.effects
  if (effects === null || !(left > 0.02)) return
  const colors = palette(orb)
  const rng = orb.rng
  const n = Rng.spawnCount(Tuning.gatherRate * dt, rng)
  for (let i = 0; i < n; i++) {
    const a = Rng.next(rng) * TAU
    const d = Rng.range(rng, 0.5, 1) * Tuning.gatherRadius
    const q = ParticlePool.resetParticle(particle, orb.position.x + Math.cos(a) * d, orb.position.y + Math.sin(a) * d)
    q.vx = -Math.cos(a) * d / left
    q.vy = -Math.sin(a) * d / left
    q.life = left
    q.size0 = Rng.range(rng, 30, 48)
    q.size1 = 12
    q.fadeIn = 0.1
    q.fadeOut = 0.2
    q.spin = Rng.spread(rng, 6)
    q.shape = Shape.sparkle
    q.color = colors[Rng.int(rng, colors.length)]
    q.blend = Blend.additive
    ParticlePool.emit(effects.particles, q)
  }
}

const fxColor = Color.rgb(0, 0, 0)

/** Out it pops, with rings and a ring of sparkles, then drifts aside. */
function pop(orb: GuideOrb): void {
  enter(orb, orb.overTarget ? 'beckoning' : 'aside')
  orb.beckonClock = 0
  Damped.reset(orb.ax, orb.position.x)
  Damped.reset(orb.ay, orb.position.y)
  orb.size.value = Tuning.popFrom
  orb.size.velocity = 0
  orb.presence = 1
  orb.flash = 1
  orb.tailCount = 0
  colorNow(orb, c)
  const effects = orb.effects
  if (effects !== null) {
    const x = orb.position.x
    const y = orb.position.y
    const pool = effects.particles
    ParticlePool.ring(pool, x, y, 60, 520, 0.55, Color.withAlphaInto(fxColor, c, 0.85), 0.08)
    ParticlePool.ring(pool, x, y, 40, 320, 0.4, Color.withAlphaInto(fxColor, Color.WHITE, 0.9), 0.08)
    ParticlePool.glow(pool, x, y, 460, 140, 0.45, whitenedWithAlpha(c, 0.5, 0.8), 0.4)
    ParticlePool.spray(pool, x, y, Tuning.pop, 1, 1, palette(orb))
  }
  orb.sound?.play('attack', Tuning.popVolume, Tuning.popRate)
}

/** `c.whitened(t).withAlpha(a)` into the effects scratch. */
function whitenedWithAlpha(color: Color.Color, t: number, a: number): Color.Color {
  Color.whitenedInto(fxColor, color, t)
  fxColor.a = a
  return fxColor
}

/** One beckoning ring ("come here!"). */
function beckon(orb: GuideOrb): void {
  let oldest = 0
  for (let i = 1; i < Tuning.rings; i++) if (orb.ringAge[i] > orb.ringAge[oldest]) oldest = i
  orb.ringAge[oldest] = 0
  orb.beckons += 1
}

/** Sunk into the perch: a fountain of its sparkles and a ring. */
function splash(orb: GuideOrb, x: number, y: number): void {
  const effects = orb.effects
  if (effects === null) return
  colorNow(orb, c)
  const pool = effects.particles
  ParticlePool.ring(pool, x, y, 60, 420, 0.5, Color.withAlphaInto(fxColor, c, 0.8), 0.08)
  ParticlePool.glow(pool, x, y, 380, 120, 0.4, whitenedWithAlpha(c, 0.5, 0.75), 0.4)
  ParticlePool.spray(pool, x, y, Tuning.splash, 1, 1, palette(orb))
}

/** Comet-tail samples and the sparkles it sheds. */
function trail(orb: GuideOrb, dt: number): void {
  orb.tailClock = f32Add(orb.tailClock, dt)
  if (orb.tailClock >= f32(Tuning.tailEvery)) {
    orb.tailClock = f32Sub(orb.tailClock, Tuning.tailEvery)
    orb.tailHead = (orb.tailHead + 1) % Tuning.tail
    orb.tail[orb.tailHead].x = orb.position.x
    orb.tail[orb.tailHead].y = orb.position.y
    orb.tailCount = Math.min(orb.tailCount + 1, Tuning.tail)
  }
  const effects = orb.effects
  if (effects === null || !(dt > 0)) return
  const vx = orb.position.x - orb.previous.x
  const vy = orb.position.y - orb.previous.y
  const speed = Math.sqrt(vx * vx + vy * vy) / dt
  const rate = speed > Tuning.movingSpeed ? Tuning.shedMoving : Tuning.shedHovering
  const n = Rng.spawnCount(rate * dt * orb.presence, orb.rng)
  for (let i = 0; i < n; i++) ParticlePool.spray(effects.particles, orb.position.x, orb.position.y, Tuning.shed, 1, 1, palette(orb))
}
