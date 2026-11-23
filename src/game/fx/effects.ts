// Port of FairyWings/Game/FX/Effects.swift
// SKELETON: signatures only

// The world's visual effects (spec 10.1–10.4, 10.13): one particle pool for every burst, puff and
// sparkle in world space, the pollen motes that drift round the camera, the spell orbs, the dizzy
// stars and shadows. Every effect the game triggers is one function here, named as in spec 10.3.
//
// Per step: `headAt(fx, x, y)` (her feet, for the dizzy stars), `update(fx, dt)` and
// `updateMotes(fx, dt, view)`. Draw with `draw(fx, r)` in the world camera view, after the actors
// (the "effects" slot of the draw order). Nothing here allocates after `create`.

import { closed } from '../../engine/core/closedRange'
import * as ParticlePool from '../../engine/fx/particlePool'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import { notPorted } from '../notPorted'

/** Tunables. */
export const Tuning = {
  /** World pool size (ARCHITECTURE budget; the old game allowed 12 000). */
  capacity: 4000,
  /** How many pollen motes drift round the camera. */
  moteCount: 46,
  /** Dizzy stars last this long after a knock, seconds. */
  dizzyFor: 1.3,
  /** Spell orbs alive at once (a child can't cast faster than this). */
  maxSpellOrbs: 6,
  /** A spell orb flies for this long, seconds, at this speed, units/s. */
  spellLife: 1,
  spellSpeed: 720,
  /** Her head is this far above her feet (dizzy stars circle it), world units. */
  headHeight: 330,
} as const

export type Effects = {
  /** The world particle pool (draw it in the camera view). */
  readonly particles: ParticlePool.ParticlePool
  /** Seconds since the effects began (drives motes, dizzy stars, spell orbs). Read only. */
  time: number
  /** Draw the pollen motes (on by default). */
  showsMotes: boolean
  // + private state (the motes' arrays, the dizzy timer and head, the spell orbs, the rng)
}

/** Effects with an empty pool (seed 1234), motes not yet placed (rng seed 4646). */
export function create(): Effects {
  return notPorted('Effects.create')
}

// MARK: - Every step

/** Where she is (feet), so the dizzy stars circle her head. Call every step. */
export function headAt(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.headAt')
}

/** One step: particles, spell orbs (trails, bursting at the end), dizzy timer. */
export function update(_fx: Effects, _dt: number): void {
  return notPorted('Effects.update')
}

/** One step of the pollen motes (spec 10.4) round the camera view. */
export function updateMotes(_fx: Effects, _dt: number, _view: Camera.CameraView): void {
  return notPorted('Effects.updateMotes')
}

// MARK: - Drawing

/** Draws in the current (world camera) view, in spec order: motes, particles (alpha, then
 *  additive), dizzy stars, spell orbs. */
export function draw(_fx: Effects, _r: Quads.Quads): void {
  return notPorted('Effects.draw')
}

/** A soft shadow on the floor (spec 10.13): Disc at (x, floorY + 4), `width` × `height` (null:
 *  0.18 × width, the fairy's and the elf's proportions), rgba(52, 28, 70, alpha). The Swift static
 *  `Effects.drawShadow`; its instance twin (used only by the demo scene) is not ported. */
export function drawShadow(
  _r: Quads.Quads, _x: number, _floorY: number, _width: number, _height: number | null = null, _alpha: number,
): void {
  return notPorted('Effects.drawShadow')
}

// MARK: - Effects (spec 10.3)

/** She jumps: a dust puff at her feet. */
export function jumped(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.jumped')
}

/** She lands at `impact` units/s: a bigger puff the harder she lands. */
export function landed(_fx: Effects, _x: number, _y: number, _impact: number): void {
  return notPorted('Effects.landed')
}

/** A footfall: a little puff kicked up behind her (always when running, half the time walking). */
export function stepped(_fx: Effects, _x: number, _y: number, _facing: number, _running: boolean): void {
  return notPorted('Effects.stepped')
}

/** A wand swing at the wand tip (x, y): two crescent slashes and the swing streaks. */
export function attacked(_fx: Effects, _x: number, _y: number, _facing: number): void {
  return notPorted('Effects.attacked')
}

/** A spell at the cast wand tip: a magic circle, sparkles and a spell orb flying off. */
export function cast(_fx: Effects, _x: number, _y: number, _facing: number): void {
  return notPorted('Effects.cast')
}

/** A catch: a golden ring opening in front of the wand, plus sparkles. (x, y) = the wand tip. */
export function capture(_fx: Effects, _x: number, _y: number, _facing: number): void {
  return notPorted('Effects.capture')
}

/** She's knocked: rings, a flash, hurt stars, and 1.3 s of dizzy stars round her head. */
export function hurt(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.hurt')
}

/** Take-off: a ring and sparkles at (x, y − 20). */
export function tookOff(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.tookOff')
}

/** The elf tosses the sentence up from his hand (x, y). */
export function toss(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.toss')
}

/** The wand bops a clue thing at (x, y): dust, a white ring, bouncing sparkles. */
export function stomp(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.stomp')
}

/** A wrong thing zaps back from (x, y): a violet ring and streaks flying `toward` (±1, the
 *  direction from the thing to her). */
export function zap(_fx: Effects, _x: number, _y: number, _toward: number): void {
  return notPorted('Effects.zap')
}

/** Catching the right thing, or it bursting: rainbow rings, a glow, confetti and hearts. */
export function collect(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.collect')
}

/** A word read: a golden star gift at (x, y). */
export function starGift(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.starGift')
}

/** Things vanishing; wings put on or away: a soft pink glow and sparkles. */
export function poof(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.poof')
}

/** A firework (party, ceremony) of a random one of 12 hues, `size` × the normal size. */
export function firework(_fx: Effects, _x: number, _y: number, _size = 1): void {
  return notPorted('Effects.firework')
}

/** A wing downstroke while flying or celebrating: glitter from behind her back (backX, backY). */
export function flapped(_fx: Effects, _backX: number, _backY: number, _facing: number): void {
  return notPorted('Effects.flapped')
}

/** One trail sparkle (Twinkle moving; wings flying off; a rescue from a gap). */
export function trail(_fx: Effects, _x: number, _y: number): void {
  return notPorted('Effects.trail')
}

/** Wings earned, or a clue thing bursting: big rings in `color` (its alpha replaced by 0.85),
 *  violet and pink, a glow and lots of sparkles. Event time. */
export function earnBurst(_fx: Effects, _x: number, _y: number, _color: Color.Color): void {
  return notPorted('Effects.earnBurst')
}

/** Limited wings ran out mid-air: tired violet sparkles falling from behind her. */
export function wingsTired(_fx: Effects, _x: number, _y: number, _facing: number): void {
  return notPorted('Effects.wingsTired')
}

/** True while dizzy stars are showing. */
export function isDizzy(_fx: Effects): boolean {
  return notPorted('Effects.isDizzy')
}

/** Spell orbs in flight. */
export function spellOrbCount(_fx: Effects): number {
  return notPorted('Effects.spellOrbCount')
}

// MARK: - Palettes (spec 10.2)

function hues(n: number, s: number, l: number, h0 = 0, range = 1): Color.Color[] {
  const out: Color.Color[] = []
  for (let i = 0; i < n; i++) out.push(Color.hsl(h0 + (range * i) / n, s, l))
  return out
}

const rainbow = hues(24, 0.95, 0.62)

/** The colour sets the recipes pick from. All built once. */
export const Palette = {
  magic: [Color.rgb(244, 84, 206), Color.rgb(150, 82, 240), Color.rgb(255, 128, 222), Color.rgb(86, 136, 255)],
  shine: [Color.rgb(255, 220, 250), Color.rgb(235, 215, 255), Color.rgb(255, 255, 255)],
  whiteShine: [Color.rgb(255, 252, 245)],
  /** 24 hues evenly from 0 to 23/24 turns, hsl(h, 0.95, 0.62). */
  rainbow,
  /** Each rainbow hue alone (for glitter in one comet's current hue without allocating). */
  rainbowSingles: rainbow.map((c) => [c]),
  /** 8 hues from 0.72 to 0.95 turns, hsl(h, 0.9, 0.65). */
  violets: hues(8, 0.9, 0.65, 0.72, 0.23),
  dust: [Color.rgba(236, 226, 205, 0.55)],
  /** GOLD_FOUNTAIN's 6 golds hsl(0.10 … 0.15, 1, 0.6). */
  golds: Array.from({ length: 6 }, (_, i) => Color.hsl(0.1 + (0.05 * i) / 5, 1, 0.6)),
  /** The ceremony's glitter rain: 24 hues hsl(h, 0.9, 0.65). */
  rain: hues(24, 0.9, 0.65),
  /** The party's twinkles: 12 hues hsl(h, 0.9, 0.7). */
  twinkle: hues(12, 0.9, 0.7),
  /** Fireworks come in 12 hues h = i/12. */
  fireworkHues: 12,
  /** Per firework hue: streaks in hsl(h − 0.06 … h + 0.06, 0.95, 0.6) (3 hues). */
  fireworkStreaks: Array.from({ length: 12 }, (_, i) => {
    const h = i / 12
    return [Color.hsl(h - 0.06, 0.95, 0.6), Color.hsl(h, 0.95, 0.6), Color.hsl(h + 0.06, 0.95, 0.6)]
  }),
  /** Per firework hue: embers in the complementary hue hsl(h + 0.5, 0.9, 0.65). */
  fireworkEmbers: Array.from({ length: 12 }, (_, i) => [Color.hsl(i / 12 + 0.5, 0.9, 0.65)]),
  hurtStars: [Color.rgb(255, 220, 90), Color.rgb(255, 220, 90), Color.rgb(255, 150, 200)],
  hearts: [Color.rgb(255, 92, 170), Color.rgb(255, 140, 200)],
}

// MARK: - Spray recipes (spec 10.2)

const spray = ParticlePool.makeSpray
const PI = Math.PI

/** Every spray recipe of spec 10.2, built once. Counts marked "trimmed" spend fewer particles than
 *  the old game (ARCHITECTURE: its rates are upper bounds); the look survives because the sizes,
 *  speeds and colours are unchanged. `SpectacleTests` checks every count against the spec's and
 *  the bursts against the pool budget. */
const recipes = {
  /** SPARKLES (casts, poofs, earned). */
  sparkles: spray({ count: 20, shape: Shape.sparkle, spread: 0.2, even: true, speed: closed(175, 500),
    life: closed(0.4, 0.8), size: closed(46, 78), end: closed(14, 14), drag: 3.5, gravity: 120, spin: 6,
    colors: Palette.magic, shine: Palette.shine, shineChance: 0.33 }),
  /** DUST_PUFF (jump, land, stomp). */
  dustPuff: spray({ count: 7, shape: Shape.disc, direction: -0.5, spread: 0.4, mirror: true, speed: closed(70, 180),
    jitter: { x: 40, y: 5 }, life: closed(0.35, 0.6), size: closed(24, 40), end: closed(60, 95), drag: 4,
    colors: Palette.dust }),
  /** STEP_PUFF (a footfall). */
  stepPuff: spray({ count: 1, shape: Shape.disc, direction: PI + 0.45, spread: 0.3, speed: closed(45, 125),
    life: closed(0.45, 0.45), size: closed(26, 26), end: closed(50, 70), drag: 3, colors: Palette.dust }),
  /** SWING (wand). */
  swing: spray({ count: 12, shape: Shape.glow, param: 1, direction: -0.15, spread: 0.75, speed: closed(500, 1100),
    jitter: { x: 0, y: 30 }, life: closed(0.2, 0.34), size: closed(24, 24), end: closed(8, 8), drag: 5, stretch: 0.035,
    colors: Palette.magic, shine: Palette.shine, shineChance: 0.33 }),
  /** HURT_STARS. */
  hurtStars: spray({ count: 12, shape: Shape.sparkle, direction: -PI / 2, spread: 1.4, speed: closed(220, 440),
    life: closed(0.55, 0.85), size: closed(46, 70), end: closed(24, 24), gravity: 900, spin: 8,
    colors: Palette.hurtStars }),
  /** STREAMERS (toss). */
  streamers: spray({ count: 16, shape: Shape.glow, param: 1, direction: -PI / 2, spread: 0.55, speed: closed(900, 1500),
    life: closed(0.5, 0.8), size: closed(30, 30), end: closed(10, 10), drag: 2.2, gravity: 500, stretch: 0.05,
    colors: Palette.rainbow }),
  /** FOUNTAIN (toss). Trimmed 28 → 22. */
  fountain: spray({ count: 22, shape: Shape.sparkle, direction: -PI / 2, spread: 0.9, speed: closed(300, 900),
    life: closed(0.7, 1.2), size: closed(40, 66), end: closed(12, 12), drag: 1.2, gravity: 900, spin: 6,
    colors: Palette.rainbow, shine: Palette.shine, shineChance: 0.33 }),
  /** BOUNCE (stomp). */
  bounce: spray({ count: 16, shape: Shape.sparkle, direction: -0.3, spread: 0.4, mirror: true, speed: closed(300, 700),
    jitter: { x: 20, y: 0 }, life: closed(0.4, 0.7), size: closed(36, 56), end: closed(10, 10), drag: 2.5, gravity: 700,
    spin: 8, colors: Palette.magic, shine: Palette.shine, shineChance: 0.25 }),
  /** ZAP (a wrong thing). */
  zap: spray({ count: 14, shape: Shape.glow, param: 1, direction: 0, spread: 0.8, speed: closed(400, 900),
    jitter: { x: 0, y: 30 }, life: closed(0.2, 0.35), size: closed(26, 26), end: closed(8, 8), drag: 5, stretch: 0.04,
    colors: [Color.rgb(176, 110, 255)], shine: [Color.rgb(240, 225, 255)], shineChance: 0.33 }),
  /** CONFETTI_BURST (collect). Trimmed 40 → 32. */
  confettiBurst: spray({ count: 32, shape: Shape.sparkle, spread: PI, speed: closed(250, 850), rise: -250,
    life: closed(0.7, 1.2), size: closed(40, 64), end: closed(12, 12), drag: 2, gravity: 600, spin: 8,
    colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.25 }),
  /** GOLD_FOUNTAIN (star gift). Trimmed 44 → 34. */
  goldFountain: spray({ count: 34, shape: Shape.sparkle, direction: -PI / 2, spread: 1.3, speed: closed(250, 950),
    life: closed(0.8, 1.4), size: closed(36, 64), end: closed(10, 10), drag: 1.4, gravity: 800, spin: 7,
    colors: Palette.golds, shine: [Color.rgb(255, 252, 230)], shineChance: 0.33 }),
  /** TAKEOFF. */
  takeoff: spray({ count: 14, shape: Shape.sparkle, direction: PI / 2, spread: 1, speed: closed(160, 420),
    jitter: { x: 40, y: 20 }, life: closed(0.4, 0.75), size: closed(40, 66), end: closed(12, 12), drag: 3, spin: 6,
    colors: Palette.magic, shine: Palette.shine, shineChance: 0.33 }),
  /** FLAP_GLITTER (each downstroke). */
  flapGlitter: spray({ count: 3, shape: Shape.sparkle, direction: 2.21, spread: 0.5, speed: closed(50, 200),
    jitter: { x: 85, y: 115 }, life: closed(0.5, 0.95), size: closed(26, 44), end: closed(8, 8), drag: 1.2,
    gravity: 90, spin: 5, colors: Palette.magic, shine: Palette.shine, shineChance: 0.4 }),
  /** STAR_TRAIL. */
  starTrail: spray({ count: 1, shape: Shape.sparkle, direction: PI / 2, spread: 0.6, speed: closed(10, 40),
    jitter: { x: 12, y: 12 }, life: closed(0.45, 0.8), size: closed(24, 38), end: closed(6, 6), drag: 1, spin: 4,
    colors: [Color.rgb(255, 150, 225)], shine: [Color.rgb(255, 244, 210)], shineChance: 0.5 }),
  /** TIRED (limited wings ran out). */
  tired: spray({ count: 12, shape: Shape.sparkle, direction: PI / 2, spread: 0.5, speed: closed(40, 150),
    jitter: { x: 45, y: 60 }, life: closed(0.6, 1.0), size: closed(30, 48), end: closed(6, 6), drag: 1, gravity: 260,
    spin: 3, colors: [Color.rgba(150, 90, 240, 0.9)], shine: [Color.rgb(220, 200, 255)], shineChance: 0.33 }),
  /** HEARTS (they float up). */
  hearts: spray({ count: 7, shape: Shape.heart, direction: -PI / 2, spread: 0.6, speed: closed(300, 560),
    jitter: { x: 50, y: 30 }, life: closed(1.1, 1.6), size: closed(30, 44), end: closed(54, 70), drag: 1.8, gravity: -40,
    spin: 0.6, tilt: 0.35, fadeOut: 0.35, colors: Palette.hearts }),
  /** ORB_TRAIL (behind a spell orb). */
  orbTrail: spray({ count: 1, shape: Shape.sparkle, direction: PI, spread: 0.9, speed: closed(20, 90),
    jitter: { x: 15, y: 22 }, life: closed(0.4, 0.75), size: closed(48, 80), end: closed(14, 14), drag: 1.5, spin: 4,
    colors: Palette.magic, shine: Palette.shine, shineChance: 0.35 }),
  /** FIREWORK_STREAKS (colours per firework). Trimmed 44 → 34. */
  fireworkStreaks: spray({ count: 34, shape: Shape.glow, param: 1, spread: 0.08, even: true, speed: closed(380, 620),
    life: closed(1.0, 1.5), size: closed(30, 30), end: closed(8, 8), drag: 1.6, gravity: 150,
    stretch: 0.045, fadeOut: 0.5, colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.33 }),
  /** FIREWORK_EMBERS (complementary colour per firework). Trimmed 16 → 12. */
  fireworkEmbers: spray({ count: 12, shape: Shape.sparkle, spread: PI, speed: closed(80, 300), life: closed(1.4, 2.2),
    size: closed(34, 34), end: closed(10, 10), drag: 1.2, gravity: 90, spin: 5,
    colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.5 }),

  // The sentence sign's and the wand stream's recipes (screen space, used by the reading package's
  // own pools); listed so all of spec 10.2 lives in one table.

  /** Sign GLINT. */
  signGlint: spray({ count: 1, shape: Shape.sparkle, spread: PI, speed: closed(0, 60), rise: 30, jitter: { x: 30, y: 30 },
    life: closed(0.45, 0.85), size: closed(20, 34), end: closed(5, 5), drag: 1, spin: 6,
    colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.4 }),
  /** Sign FIZZ (rainbow, or pass a gold palette). */
  signFizz: spray({ count: 1, shape: Shape.sparkle, direction: -PI / 2, spread: 1.1, speed: closed(60, 220), rise: -160,
    jitter: { x: 30, y: 30 }, life: closed(0.45, 0.85), size: closed(24, 40), end: closed(5, 5), drag: 1, spin: 6,
    colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.4 }),
  /** Sign BURST. */
  signBurst: spray({ count: 44, shape: Shape.sparkle, spread: 0.2, even: true, speed: closed(250, 800),
    life: closed(0.5, 0.9), size: closed(34, 56), end: closed(10, 10), drag: 3, gravity: 260, spin: 6,
    colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.33 }),
  /** Wand GLINT. */
  wandGlint: spray({ count: 1, shape: Shape.sparkle, spread: PI, speed: closed(15, 70), rise: -15, jitter: { x: 12, y: 12 },
    life: closed(0.35, 0.65), size: closed(20, 32), end: closed(5, 5), drag: 2, spin: 4,
    colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.3 }),
  /** Wand SPLASH. */
  wandSplash: spray({ count: 6, shape: Shape.sparkle, spread: 0.3, even: true, speed: closed(80, 200),
    life: closed(0.25, 0.5), size: closed(18, 30), end: closed(5, 5), drag: 3, spin: 4,
    colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.3 }),

  // The wing ceremony's and the party's recipes.

  /** Ceremony STREAKS (a burst, at scale power). Trimmed 100 → 70. */
  ceremonyStreaks: spray({ count: 70, shape: Shape.glow, param: 1, spread: PI, speed: closed(500, 1400),
    life: closed(0.7, 1.3), size: closed(34, 34), end: closed(8, 8), drag: 2.4, stretch: 0.04,
    colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.33 }),
  /** Ceremony SPARKS (a burst, at scale power). Trimmed 50 → 36. */
  ceremonySparks: spray({ count: 36, shape: Shape.sparkle, spread: PI, speed: closed(150, 600), life: closed(0.9, 1.6),
    size: closed(40, 70), end: closed(10, 10), drag: 1.5, gravity: 120, spin: 6,
    colors: Palette.violets, shine: Palette.whiteShine, shineChance: 0.5 }),
  /** Ceremony GLITTER (round the wings; shed by comets in their hue). */
  ceremonyGlitter: spray({ count: 1, shape: Shape.sparkle, direction: PI / 2, spread: PI, speed: closed(0, 40),
    rise: 20, life: closed(0.5, 0.9), size: closed(22, 34), end: closed(5, 5), drag: 1, gravity: 70,
    spin: 5, colors: Palette.rainbow, shine: Palette.whiteShine, shineChance: 0.4 }),
  /** Ceremony RAIN (glitter falling over the whole view). */
  ceremonyRain: spray({ count: 1, shape: Shape.sparkle, direction: PI / 2, spread: 0.25, speed: closed(90, 220),
    life: closed(1.4, 2.6), size: closed(20, 40), end: closed(6, 6), spin: 3, fadeIn: 0.35, fadeOut: 0.5,
    colors: Palette.rain, shine: Palette.whiteShine, shineChance: 0.4 }),
  /** Ceremony WING_SPRAY (from her back while lifted). */
  wingSpray: spray({ count: 1, shape: Shape.sparkle, direction: PI, spread: 0.6, speed: closed(80, 240),
    jitter: { x: 90, y: 100 }, life: closed(0.5, 1.0), size: closed(26, 46), end: closed(6, 6), drag: 1.4,
    gravity: 60, spin: 6, colors: Palette.violets, shine: [Color.rgb(250, 240, 255)], shineChance: 0.4 }),
  /** Party CONFETTI (little tumbling boxes). */
  partyConfetti: spray({ count: 1, shape: Shape.box, param: 0.2, direction: PI / 2, spread: 0.3,
    speed: closed(220, 420), life: closed(2.2, 3.2), size: closed(18, 28), end: closed(18, 28), spin: 9,
    tilt: PI, fadeOut: 0.4, colors: Palette.rainbow }),
  /** Party TWINKLE (still, additive). */
  partyTwinkle: spray({ count: 1, shape: Shape.sparkle, spread: PI, speed: closed(0, 0), life: closed(0.4, 0.8),
    size: closed(50, 90), end: closed(10, 10), spin: 4, fadeIn: 0.15, colors: Palette.twinkle,
    shine: Palette.whiteShine, shineChance: 0.5, blend: Blend.additive }),
}

/** A recipe's name (a key of `Recipe`, `Recipe.specCounts`). */
export type RecipeName = keyof typeof recipes

/** A named recipe, as `Recipe.all` lists them (the Swift tuple `(name:, spray:)`). */
export type NamedRecipe = { name: RecipeName; spray: ParticlePool.Spray }

const recipeOrder: readonly RecipeName[] = [
  'sparkles', 'dustPuff', 'stepPuff', 'swing', 'hurtStars', 'streamers', 'fountain', 'bounce', 'zap',
  'confettiBurst', 'goldFountain', 'takeoff', 'flapGlitter', 'starTrail', 'tired', 'hearts', 'orbTrail',
  'fireworkStreaks', 'fireworkEmbers', 'signGlint', 'signFizz', 'signBurst', 'ceremonyStreaks', 'ceremonySparks',
  'ceremonyGlitter', 'ceremonyRain', 'wingSpray', 'partyConfetti', 'partyTwinkle', 'wandGlint', 'wandSplash',
]

export const Recipe = {
  ...recipes,
  /** The spec's own counts, for the budget tests and for anyone retuning. */
  specCounts: new Map<RecipeName, number>([
    ['sparkles', 20], ['dustPuff', 7], ['stepPuff', 1], ['swing', 12], ['hurtStars', 12], ['streamers', 16],
    ['fountain', 28], ['bounce', 16], ['zap', 14], ['confettiBurst', 40], ['goldFountain', 44], ['takeoff', 14],
    ['flapGlitter', 3], ['starTrail', 1], ['tired', 12], ['hearts', 7], ['orbTrail', 1], ['fireworkStreaks', 44],
    ['fireworkEmbers', 16], ['signGlint', 1], ['signFizz', 1], ['signBurst', 44], ['ceremonyStreaks', 100],
    ['ceremonySparks', 50], ['ceremonyGlitter', 1], ['ceremonyRain', 1], ['wingSpray', 1], ['partyConfetti', 1],
    ['partyTwinkle', 1], ['wandGlint', 1], ['wandSplash', 6],
  ]),
  /** Every recipe by name, in the Swift's order (tests and tuning). */
  all: recipeOrder.map((name): NamedRecipe => ({ name, spray: recipes[name] })),
} as const
