// Port of FairyWings/Game/ClimbReading/GuideOrb.swift
// SKELETON: signatures only
// Also holds this file's `extension PerchColor` (`orbHue`).
import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { Shape } from '../../engine/render/shape'
import * as PerchColor from '../climb/perchColor'
import type * as Effects from '../fx/effects'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as Story from '../quest/story'
import type * as ClueProtocols from './clueProtocols'
import { notPorted } from '../notPorted'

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
  // + private state
}

/** Load time. */
export function create(_effects: Effects.Effects | null, _sound: SpectacleProtocols.SoundPlayer | null): GuideOrb {
  return notPorted('GuideOrb.create')
}

/** True from the pop until it has sunk into the perch. */
export function shown(_orb: GuideOrb): boolean {
  return notPorted('GuideOrb.shown')
}

/** True while it hovers over the right perch, beckoning. */
export function atTarget(_orb: GuideOrb): boolean {
  return notPorted('GuideOrb.atTarget')
}

/** Its position between the last two steps, into `out`. Frame path. (Swift `position(alpha:)`.) */
export function positionAlpha(_orb: GuideOrb, _alpha: number, _out: Vec2): Vec2 {
  return notPorted('GuideOrb.position')
}

/**
 * The spot it hovers at over the right perch now, into `out`; false (and `out` untouched) when it
 * has none, or it's gone.
 */
export function hoverPoint(_orb: GuideOrb, _out: Vec2): boolean {
  return notPorted('GuideOrb.hoverPoint')
}

/**
 * Starts forming at (x, y), world units: after `delay` seconds sparkles gather there for 0.6 s, then
 * it pops and drifts to its spot on `side` (−1 left, +1 right) of the screen. `color` is the colour
 * the sentence names (null: rainbow).
 */
export function form(
  _orb: GuideOrb,
  _x: number,
  _y: number,
  _color: PerchColor.PerchColor | null,
  _side: number,
  _delay = 0,
): void {
  return notPorted('GuideOrb.form')
}

/**
 * She found the right perch: the orb gathers and pops about 170 above `candidate` and hovers there
 * (beckoning) until it is told to `dive` into it. `color` as for `form`. (Swift `appear(over:color:)`.)
 */
export function appear(_orb: GuideOrb, _candidate: ClueProtocols.ClueCandidate, _color: PerchColor.PerchColor | null): void {
  return notPorted('GuideOrb.appear')
}

/** Drifts over to hover above `candidate` (from aside, or from over another perch). (Swift `guide(to:)`.) */
export function guide(_orb: GuideOrb, _candidate: ClueProtocols.ClueCandidate): void {
  return notPorted('GuideOrb.guide')
}

/** A wrong perch was picked: from now on it beckons brighter and quicker, starting now. */
export function urge(_orb: GuideOrb): void {
  return notPorted('GuideOrb.urge')
}

/** She landed on `candidate` (the right one): the orb dives into it and is gone. (Swift `dive(into:)`.) */
export function dive(_orb: GuideOrb, _candidate: ClueProtocols.ClueCandidate): void {
  return notPorted('GuideOrb.dive')
}

/** Gone at once (no splash). */
export function reset(_orb: GuideOrb): void {
  return notPorted('GuideOrb.reset')
}

/** One step. `view` is the camera's view now (its hovering spot aside follows the screen). Frame path. */
export function update(_orb: GuideOrb, _dt: number, _view: Story.QuestView): void {
  return notPorted('GuideOrb.update')
}

/**
 * Draws it in the world camera view: its bloom (half-resolution glow layer), beckoning rings, comet
 * tail, halo, body, core, twinkle and circling lights. Frame path.
 */
export function draw(_orb: GuideOrb, _r: Quads.Quads, _alpha: number): void {
  return notPorted('GuideOrb.draw')
}
