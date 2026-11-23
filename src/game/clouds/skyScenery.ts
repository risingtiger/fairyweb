// Port of FairyWings/Game/Clouds/SkyScenery.swift
// SKELETON: signatures only
import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import { notPorted } from '../notPorted'
import type * as CloudCourse from './cloudCourse'
import type * as SkyAtlas from './skyAtlas'
import type * as SkyFrame from './skyFrame'
import type * as SkyFrameView from './skyFrameView'

/** Tunables. */
export const Tuning = {
  /** The sky picture's horizon row (its canvas is 1536×1024). */
  skyHorizonRow: 594,
  /**
   * The castles: the cloud bank's row in their canvas, the canvas width on screen at the start
   * (screen units), how much it grows per row the camera glides, and the most.
   */
  castleBankRow: 600,
  castleWidth: 900,
  castleGrowth: 0.035,
  castleMaxGrowth: 1.9,
  /**
   * The seas, far to near: canvas scale, where their canvas's row 600 sits below the horizon
   * (screen units), and how much of the camera's sideways motion they follow.
   */
  seaScale: [0.85, 1.15, 1.6],
  seaDrop: [10, 40, 110],
  seaParallax: [0.05, 0.12, 0.24],
  /** Scenery per row: background clouds, and the chances of a tree crown and a dandelion clock. */
  cloudsPerRow: 3,
  canopyChance: 0.55,
  clockChance: 0.3,
  /** Row units per atlas pixel: background clouds, crowns, clocks, small seeds. */
  cloudScale: 1.25,
  canopyScale: 1.15,
  clockScale: 0.5,
  seedScale: 0.16,
  /** Drifting seeds. */
  seeds: 16,
  seed: 808,
  /** Things fade in this far ahead (rows), over this many rows, and out this near. */
  farthest: 7,
  fadeIn: 1.5,
  nearFade: closed(0.12, 0.4),
  /** Far things take on the sky's haze (toward white, at most this much, over this many rows). */
  hazeMost: 0.45,
  hazeOver: 6,
} as const

/** One piece of scenery at a fixed place and depth. */
export type Piece = {
  /** Its own record (mirrored or not), not shared with the atlas. */
  frame: SkyFrame.SkyFrame
  x: number
  y: number
  depth: number
  scale: number
  alpha: number
  bobPhase: number
}

/** A small drifting seed. */
export type Seed = {
  x: number
  y: number
  depth: number
  vx: number
  vy: number
  phase: number
  size: number
}

/**
 * The cloud level's backdrop (docs/level3/DESIGN.md §5): the sky, Twinkle's castles far away on
 * the horizon (growing very slowly as the camera glides on) and three bands of cloud sea in front
 * of them, all in screen space; then the scenery set among the rows at every depth — background
 * clouds (soft, no outline, so the stepping clouds stand out), the crowns of giant trees poking up
 * through the sea, whole dandelion clocks — and small dandelion seeds drifting by.
 */
export type SkyScenery = {
  readonly sky: Texture.Texture | null
  readonly castles: Texture.Texture | null
  readonly seas: readonly (Texture.Texture | null)[]
  readonly things: SkyAtlas.SkyAtlas | null
  /** The scenery, deepest first. Read only. */
  pieces: Piece[]
  /** Read only. */
  seeds: Seed[]
  /** Indices into `seeds`, deepest first (sorted each step, no allocation). Read only. */
  seedOrder: number[]
  // + private state (cut rectangles from clouds.json, seedFrame, rng, time)
}

/** `clouds.json`'s shape (Swift's private Decodable `Manifest`): where each horizon cut sits in its
 *  1536×1024 canvas, pixels. */
export type ManifestFile = {
  readonly layers: { readonly [name: string]: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } }
}

/** Looks its art up in `assets` (`CloudsArt` names), reads `clouds.json` (`ManifestFile`; a file
 *  without that shape leaves the cuts empty) and lays the scenery out among `course`'s rows. Load
 *  time. */
export function create(_assets: Assets.Assets, _course: CloudCourse.CloudCourse): SkyScenery {
  return notPorted('SkyScenery.create')
}

export function update(_s: SkyScenery, _dt: number, _cameraDepth: number): void {
  return notPorted('SkyScenery.update')
}

/** 0…1: how much of something at `delta` rows ahead shows (fading in far off, out up close). Frame path. */
export function presence(_delta: number): number {
  return notPorted('SkyScenery.presence')
}

/** The haze (toward white) on something `delta` rows ahead. Frame path. */
export function haze(_delta: number): number {
  return notPorted('SkyScenery.haze')
}

/**
 * Where the castles' tallest towers are on the screen (screen units): the flight away aims there.
 * Event time (a new record).
 */
export function castlesOnScreen(_s: SkyScenery, _view: SkyFrameView.SkyFrameView): Vec2 {
  return notPorted('SkyScenery.castlesOnScreen')
}

/** The sky, the castles and the cloud sea (screen view). Frame path. */
export function drawHorizon(_s: SkyScenery, _r: Quads.Quads, _view: SkyFrameView.SkyFrameView): void {
  return notPorted('SkyScenery.drawHorizon')
}

/** One piece of scenery (screen view). Frame path. */
export function drawPiece(_s: SkyScenery, _r: Quads.Quads, _i: number, _view: SkyFrameView.SkyFrameView): void {
  return notPorted('SkyScenery.drawPiece')
}

/** One drifting seed (screen view). Frame path. */
export function drawSeed(_s: SkyScenery, _r: Quads.Quads, _i: number, _view: SkyFrameView.SkyFrameView): void {
  return notPorted('SkyScenery.drawSeed')
}
