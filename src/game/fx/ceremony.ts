// Port of FairyWings/Game/FX/Ceremony.swift
// SKELETON: signatures only

// The wing ceremony (spec 10.9): the light show when she finds her wings.
//
// awaken (2.4 s: the wings glow and get excited, the camera frames both) → descend (the wings
// spiral down to her) → contact → lift (4.6 s: she floats up to −430 in a storm of fireworks,
// comets, lanterns, god rays and aurora) → settle (down to −24) → landing (released; done).
// Heights are measured from `floorY` (the meadow's grass, 0; Level 2's wings perch).
//
// The big soft things (violet tint, aurora, bloom, heart glow, god rays, the column of light, the
// burst rings and the flash) are drawn inside the renderer's half-resolution glow layer; particles
// and the comets' heads and tails stay full resolution.
//
// Per step: `update(c, dt, camX, camY, viewW, viewH)` (pass `cameraY(c)` to the camera while it is
// set). Draw `drawBehind` after the elf and before the featured wing charm and the fairy;
// `drawFront` after the effects. Both in the world camera view.

import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import type * as ParticlePool from '../../engine/fx/particlePool'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as Effects from './effects'
import type * as SpectacleProtocols from './spectacleProtocols'

/** Where the ceremony is. */
export type Phase = 'idle' | 'awaken' | 'descend' | 'lift' | 'settle' | 'landing'

/** Tunables (spec 10.9). */
export const Tuning = {
  /** The wings wake up for this long, seconds. */
  awaken: 2.4,
  /** Excitement reaches 1 over this long while awakening, seconds. */
  exciteTime: 0.7,
  /** If the wings haven't touched her after this long descending they're collected anyway, s. */
  descendMax: 6,
  /** She floats to feet y −430 for 4.6 s, then settles to −24 and is released within 6 units. */
  liftY: -430,
  liftTime: 4.6,
  settleY: -24,
  settleWithin: 6,
  /** Landing gives up waiting for the ground after this long, seconds. */
  landingMax: 2,
  /** Glitter rain at full strength, per second (spec 110; 90 keeps the look). */
  rainPerSecond: 90,
  /** Glitter round the wings while awake and descending, per second. */
  wingGlitterPerSecond: 60,
  /** Wing spray from her back while lifted and settling, per second (spec 80; 64 keeps the look). */
  wingSprayPerSecond: 64,
  /** Lanterns per second at full boost. */
  lanternsPerSecond: 16,
  /** Fireworks after contact, seconds into the lift. */
  fireworkTimes: [0.35, 0.75, 1.05, 1.45, 1.8, 2.15, 2.5, 2.85, 3.2, 3.6] as readonly number[],
  /** The crown of fireworks and the second burst, seconds into the lift. */
  crownAt: 0.25,
  secondBurstAt: 1.5,
  /** Comet tails: samples and their spacing in time, seconds. */
  tailSamples: 16,
  tailStep: 0.02,
  /** Comets: how many loop at the start, how many whirl at contact; storage. */
  loopingComets: 10,
  whirlwindComets: 14,
  maxComets: 32,
  /** A comet sheds a glitter every this many seconds at its head (spec 0.03–0.07; trimmed). */
  cometGlitterEvery: closed(0.05, 0.1),
  /** Easing rates toward targets, 1/s; flash decay per second. */
  lightRate: 2,
  boostRate: 3,
  flashDecay: 1.4,
  /** Focus smoothing, seconds. */
  focusSmoothing: 0.08,
  /** Her chest is this far above her feet. */
  chest: 160,
  /** Star-orb escort: radius and spin while awakening/descending, and while lifted. */
  escortRadius: 240,
  escortSpin: 1.6,
  liftEscortRadius: 200,
  liftEscortSpin: 2.6,
  /** Her star orbs are flung outward at contact at this speed, units/s. */
  flingSpeed: 900,
  /** The violet tint colour (alpha × light). */
  tint: Color.rgba(70, 30, 150, 0.38),
  /** Below this light the behind layer isn't drawn. */
  visibleFrom: 0.004,
} as const

/** A comet looping (or whirling) round the focus (spec 10.9 "Comets"). Stored in `comets` and
 *  updated in place. */
export type Comet = {
  phase: number
  omega: number
  reach: number
  flat: number
  tilt: number
  size: number
  /** Whirlwind comets climb from below her feet to high over her head, narrowing. */
  whirl: boolean
  climb: number
  hue: number
  fade: number
  target: number
  glitterIn: number
}

/** Swift's `Comet()`: every field 0 / false, `target` 1. Load time. */
export function makeComet(): Comet {
  return notPorted('Ceremony.makeComet')
}

export type Ceremony = {
  /** The floor the show lifts her from and settles her back onto, world y: `Tuning.liftY` and
   *  `Tuning.settleY` (and the lanterns' rise) are measured from it. The meadow's is the grass
   *  (0); Level 2 sets it to the top of the wings perch, high up the tree. */
  floorY: number
  /** Where she floats while lifted and settling, world x (null: wherever she is, drifting to a
   *  stop — the meadow). Level 2 keeps her over the middle of the wings perch. */
  floorX: number | null

  // Collaborators.
  readonly effects: Effects.Effects
  readonly player: SpectacleProtocols.CeremonyPlayer
  readonly wings: SpectacleProtocols.CeremonyWings
  readonly orbs: SpectacleProtocols.CeremonyOrbs | null
  readonly reactor: SpectacleProtocols.Reactor | null
  readonly sound: SpectacleProtocols.SoundPlayer | null

  /** Where the ceremony is and for how long it's been there. Read only. */
  phase: Phase
  phaseTime: number
  /** Seconds since the ceremony started (keeps running while it fades out). Read only. */
  time: number
  /** 0...1 strengths: the light show, the glitter rain, the lift's boost, the white flash. Read only. */
  light: number
  rain: number
  boost: number
  flash: number
  /** The point the show centres on (the wings, then her chest). Updated in place; read only. */
  readonly focus: Vec2
  /** Comets alive (at most `Tuning.maxComets`; swap-removed). Read only. */
  readonly comets: Comet[]
  /** Lift fireworks fired so far. Read only. */
  fireworksFired: number
  /** The burst rings and glows: big and soft, so drawn in the behind glow layer (capacity 96,
   *  seed 778). */
  readonly big: ParticlePool.ParticlePool
  // + private state (charm, collected, done, the focus dampers, prevFocus, crownDone,
  //   secondBurstDone, lastDt, rng seed 777)
}

export function create(
  _effects: Effects.Effects, _player: SpectacleProtocols.CeremonyPlayer, _wings: SpectacleProtocols.CeremonyWings, _orbs: SpectacleProtocols.CeremonyOrbs | null = null,
  _reactor: SpectacleProtocols.Reactor | null = null, _sound: SpectacleProtocols.SoundPlayer | null = null,
): Ceremony {
  return notPorted('Ceremony.create')
}

// MARK: - Public state

/** The ceremony is running (awaken through landing). */
export function busy(_c: Ceremony): boolean {
  return notPorted('Ceremony.busy')
}

/** The wing charm being given, while the ceremony runs: draw it after `drawBehind` (above the
 *  violet tint), and every other charm before. */
export function featured(_c: Ceremony): SpectacleProtocols.CeremonyCharm | null {
  return notPorted('Ceremony.featured')
}

/** The camera's framing height during awaken and descend ((wingsY + feetY)/2 − 60), else null. */
export function cameraY(_c: Ceremony): number | null {
  return notPorted('Ceremony.cameraY')
}

/** Anything to draw (running, or the light still fading). */
export function isVisible(_c: Ceremony): boolean {
  return notPorted('Ceremony.isVisible')
}

// MARK: - Control

/** Starts the ceremony for `charm` (it has emerged from the burst thing and is rising to −520,
 *  locked). `collected` runs when the wings touch her (or at 6 s): equip them, update the HUD.
 *  `done` runs when she's back on the grass with her wings on. Event time. */
export function start(
  _c: Ceremony, _charm: SpectacleProtocols.CeremonyCharm, _collected: (() => void) | null = null, _done: () => void,
): void {
  return notPorted('Ceremony.start')
}

/** The wings touched her (the ceremony calls this itself when the charm reports `touchingPlayer`
 *  or after 6 s): fanfare, she floats up, the wings celebrate, a flash and a big burst, her star
 *  orbs fling out, the whirlwind comets join, Twinkle cheers. → lift. */
export function contact(_c: Ceremony): void {
  return notPorted('Ceremony.contact')
}

// MARK: - Step

/** One step. (camX, camY) is the camera centre, viewW × viewH the view, world units. */
export function update(_c: Ceremony, _dt: number, _camX: number, _camY: number, _viewW: number, _viewH: number): void {
  return notPorted('Ceremony.update')
}

/** A ceremony burst at (x, y): three huge rings, a glow (glow layer), streaks and sparks. */
export function burst(_c: Ceremony, _x: number, _y: number, _power: number): void {
  return notPorted('Ceremony.burst')
}

// MARK: - Drawing

/** The behind layer (world camera view): through the glow layer the violet tint, the aurora, the
 *  great bloom, the heart glow, the god rays, the column of light and the burst rings; then the
 *  far halves of the comets at full resolution. */
export function drawBehind(_c: Ceremony, _r: Quads.Quads, _view: Camera.CameraView, _alpha = 1): void {
  return notPorted('Ceremony.drawBehind')
}

/** The front layer (world camera view, after the effects): the near halves of the comets, then
 *  the white flash through the glow layer. */
export function drawFront(_c: Ceremony, _r: Quads.Quads, _view: Camera.CameraView, _alpha = 1): void {
  return notPorted('Ceremony.drawFront')
}
