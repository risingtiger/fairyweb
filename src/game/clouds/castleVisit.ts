// Port of FairyWings/Game/Clouds/CastleVisit.swift
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Npc from '../actors/npc'
import type * as Player from '../actors/player'
import type * as Sidekick from '../actors/sidekick'
import type * as Assets from '../assets'
import type * as Effects from '../fx/effects'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import { notPorted } from '../notPorted'
import type * as VoiceCues from '../quest/voiceCues'
import * as CastleArt from './castleArt'
import type * as CloudPip from './cloudPip'
import type * as Dragon from './dragon'
import type * as SkyAtlas from './skyAtlas'
import type * as SkyCamera from './skyCamera'
import type * as TalkRunner from './talkRunner'
import type * as TwinkleFairy from './twinkleFairy'

/** The scene's beats (the raw values are the names). */
export type Beat = 'arrive' | 'meet' | 'talk' | 'land' | 'dragon' | 'charge' | 'done'

/** Tunables (world units: the stage's own, its middle at the camera's home). */
export const Tuning = {
  /** The stage is this tall (Crystal, about 305 tall, is a fifth of it). */
  viewHeight: 1080 * 1.55,
  /**
   * The tower's canvas is drawn this many times the view's height, its left edge this far off the
   * left of the screen.
   */
  towerHeight: 1.04,
  towerTuck: 40,
  /** Where they stand on the balcony, fractions along its floor: Twinkle, Crystal, Pip. */
  twinkleSpot: 0.17,
  herSpot: 0.52,
  pipSpot: 0.87,
  /** The horizon, a fraction of the view's height above its middle. */
  horizon: 0.06,
  /**
   * Fading in from white, seconds; the camera drifts in from this far right (fraction of the
   * view's width) meanwhile.
   */
  fadeIn: 1.8,
  driftIn: 0.05,
  /**
   * Pip glides in from the right and hovers beside the balcony: his spot is this fraction of the
   * way from the balcony's end to the screen's right edge, this high above the floor. She starts
   * this high above the floor too.
   */
  arriveFor: 3.4,
  pipArriveFor: 3.8,
  pipHover: 0.7,
  hoverAbove: 330,
  /**
   * She flies herself until the meeting's over: this fast (units/s), getting to it this quickly,
   * her feet this far inside the screen's left and right edges (she starts at the right one) and
   * its top (her head is about 305 above them) and bottom.
   */
  flySpeed: 950,
  flyAccel: 5200,
  edge: 110,
  edgeTop: 330,
  edgeBottom: 40,
  /** Hovering, they bob this high (rad/s). */
  bob: 12,
  bobRate: 2.4,
  /**
   * Twinkle notices them this long after they arrive, then flies up to meet them (this far along
   * from the balcony's end, this high above the floor) taking this long.
   */
  noticeFor: 0.6,
  meetAt: 0.12,
  meetAbove: 300,
  meetFor: 1.8,
  /** After the meeting's last line they hover this long before flying down. */
  landAfter: 2,
  /** Flying down onto the balcony takes this long; she drops onto it from this high. */
  landFor: 2.4,
  dropFrom: 40,
  /**
   * The dragon comes this long after the talk on the balcony, flying in for this long from just
   * off the right edge (this high above the floor, this small) to hover this far in from the right
   * edge (a fraction of the view's width), this high above the floor.
   */
  dragonAfter: 0.8,
  dragonFor: 6.0,
  dragonFromAbove: 900,
  dragonFromSize: 0.22,
  dragonIn: 0.28,
  dragonAbove: 520,
  /** Meanwhile the camera pans right this far (a fraction of the view's width) over this long. */
  panRight: 0.08,
  panFor: 4,
  /**
   * They turn to face it this long after it appears; Twinkle points this long after; the talking
   * starts this long after; it roars this long after it's there.
   */
  turnAt: 0.7,
  pointAt: 1.2,
  talkAt: 1.6,
  roarAfter: 0.3,
  /**
   * After the talk they wait this long, then fly up toward it for this long (the camera panning on
   * this much further) while the scene fades out to white, starting this long in and taking this
   * long.
   */
  chargeAfter: 0.4,
  chargeFor: 3.2,
  chargePan: 0.08,
  fadeOutAfter: 0.9,
  fadeOutFor: 2.2,
} as const

/** How Crystal and Pip move now: flown by the player (only her), along a glide, hovering in place or standing. */
export type Mode = 'free' | 'glide' | 'hover' | 'stand'

/**
 * Where everything is for a screen of this shape (the tower is pinned to the left edge, so the
 * open sky grows with a wider screen).
 */
export type Layout = {
  width: number
  height: number
  /** The tower's canvas: left, top, size. */
  towerLeft: number
  towerTop: number
  towerW: number
  towerH: number
  /** The balcony's floor. */
  deckY: number
  deckLeft: number
  deckRight: number
}

/** Swift's `Layout(width:manifest:)` (`height` is `Tuning.viewHeight`). Event time. */
export function createLayout(
  _width: number, _manifest: CastleArt.CastleManifest = CastleArt.createCastleManifest(),
): Layout {
  return notPorted('CastleVisit.createLayout')
}

/** The stage's right edge (Swift's `Layout.right`). */
export function layoutRight(_l: Layout): number {
  return notPorted('CastleVisit.layoutRight')
}

/** A spot on the balcony's floor, `f` along it (Swift's `Layout.deck`). Event time (a new record). */
export function layoutDeck(_l: Layout, _f: number): Vec2 {
  return notPorted('CastleVisit.layoutDeck')
}

/**
 * A spot in the open air `f` of the way from the balcony's end to the right edge, `above` the
 * floor (Swift's `Layout.air`). Event time (a new record).
 */
export function layoutAir(_l: Layout, _f: number, _above: number): Vec2 {
  return notPorted('CastleVisit.layoutAir')
}

/**
 * Level 4, Twinkle's castle (docs/level3/DESIGN.md §10): a scene of its own on a fixed stage,
 * opening from white (Level 3 ends as the flight away over the clouds fades out to white).
 *
 * The stage: the castle framed on the left, one tall tower running off the top and bottom of the
 * screen with a round balcony jutting out to the right; on the right, open sky and the countryside
 * far below to the horizon. Layers, back to front, each moving with the stage's camera at its own
 * rate (parallax): the sky, the far land, far drifting clouds, the bank of cloud the castle floats
 * on, nearer clouds, the castle's other towers, the dragon, the tower and its balcony; then Twinkle
 * and Pip, Crystal (drawn by the game, side-on, her rainbow wings on) and a wisp of cloud in front.
 * The camera drifts in a little as the scene fades in and pans right to frame the dragon.
 *
 * Beats: `arrive` (fading in from white, Crystal at the very right edge of the screen, hers to fly
 * about as she likes until the meeting's talk is over; Pip glides in from the right and hovers
 * beside the balcony) → `meet` (Pip calls to Twinkle as she flies up off her balcony to them) →
 * `talk` (the rest of the meeting, about 17 s from Pip's first words, then a 2 s pause) → `land`
 * (the game takes her over: all three fly down onto the balcony; once they're down, Twinkle tells
 * them about the dragons, about 8 s) → `dragon` (it flies in slowly from the right, they turn to
 * face it; about 7 s of talk) → `charge` (all three fly up off the balcony toward it while the
 * scene fades and blurs out to white) → `done` (the level is over).
 */
export type CastleVisit = {
  readonly player: Player.Player
  readonly elf: Npc.Npc
  readonly star: Sidekick.Sidekick
  readonly effects: Effects.Effects
  readonly sound: SpectacleProtocols.SoundPlayer | null
  readonly terrain: Terrain.Terrain
  readonly camera: SkyCamera.SkyCamera
  readonly pip: CloudPip.CloudPip
  readonly twinkle: TwinkleFairy.TwinkleFairy
  readonly dragon: Dragon.Dragon
  readonly talk: TalkRunner.TalkRunner
  /** Read only. Start 'arrive', 0. */
  beat: Beat
  beatTime: number
  /** 0 … 1: how far the scene is faded (and blurred) out to white. Read only. Starts 1. */
  whiteout: number
  /** The stage as laid out for the screen's shape. Read only. Starts `createLayout(1440 * 1.55)`. */
  stage: Layout
  /** Read only. Start 'free', 'glide'. */
  herMode: Mode
  pipMode: Mode
  // + private state (manifest, layers, things, drifters, aspect, time, now, camera move, glides,
  //   hovers, her flight, input, facings, lastSpeaker, quietFor, dragonStrokes, roared, talked flags)
}

/** Makes Twinkle, the dragon and the talk runner from `assets` (`CastleArt` names). Load time. */
export function create(
  _player: Player.Player, _elf: Npc.Npc, _star: Sidekick.Sidekick, _effects: Effects.Effects,
  _sound: SpectacleProtocols.SoundPlayer | null, _voice: VoiceCues.VoicePlayer | null, _terrain: Terrain.Terrain,
  _camera: SkyCamera.SkyCamera, _pip: CloudPip.CloudPip, _things: SkyAtlas.SkyAtlas | null, _assets: Assets.Assets,
): CastleVisit {
  return notPorted('CastleVisit.create')
}

/**
 * Sets the stage (under a full white veil): Crystal at the very right edge of the screen, hers to
 * fly; Pip off to the right, about to glide in; Twinkle on her balcony. Event time.
 */
export function begin(_v: CastleVisit, _aspect: number, _now: number): void {
  return notPorted('CastleVisit.begin')
}

/** Before she steps: the stick, her glide or her hover carries her. */
export function beforePlayer(_v: CastleVisit, _dt: number): void {
  return notPorted('CastleVisit.beforePlayer')
}

export function update(_v: CastleVisit, _dt: number, _now: number, _aspect: number, _input: InputState.InputState | null): void {
  return notPorted('CastleVisit.update')
}

export function talking(_v: CastleVisit): boolean {
  return notPorted('CastleVisit.talking')
}

export function skipTalk(_v: CastleVisit): void {
  return notPorted('CastleVisit.skipTalk')
}

/** The stage behind everyone: sky, land, clouds, the far towers, the dragon, the tower. Frame path. */
export function drawBackdrop(_v: CastleVisit, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {
  return notPorted('CastleVisit.drawBackdrop')
}

/** Twinkle and Pip (behind Crystal). Frame path. */
export function drawWorld(_v: CastleVisit, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {
  return notPorted('CastleVisit.drawWorld')
}

/** A wisp of cloud low in front. Frame path. */
export function drawFront(_v: CastleVisit, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {
  return notPorted('CastleVisit.drawFront')
}
