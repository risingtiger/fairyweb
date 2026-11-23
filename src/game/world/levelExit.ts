// Port of FairyWings/Game/World/LevelExit.swift
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Player from '../actors/player'
import type * as BetweenWorlds from '../fx/betweenWorlds'
import type * as Effects from '../fx/effects'
import type * as OrbDoor from '../fx/orbDoor'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import { notPorted } from '../notPorted'
import type * as MeadowArt from '../reading/meadowArt'
import type * as Level from './level'
import type * as SkyIsland from './skyIsland'

// The island itself (Swift `SkyIsland`, declared in this file) is its own module: world/skyIsland.ts.

/**
 * Draws the exit's platform in place of the meadow's leafy island (Level 2: the perch painter's
 * big leaf). Set once at load (`LevelExit.platformDrawer`), so drawing allocates nothing. A record
 * of functions.
 */
export type ExitPlatformDrawer = {
  /**
   * Draw the platform whose walking surface's middle is at (x, surfaceY) and which she can
   * stand on `reach` either side of x, world units (the world view is set). The door is drawn
   * on top afterwards.
   */
  drawExitPlatform: (r: Quads.Quads, x: number, surfaceY: number, reach: number, alpha: number) => void
}

/**
 * Where it is in its story. Numbered: the states are ordered (Swift `Comparable` on the raw
 * value), so compare them with `<` / `>=`.
 * - hidden: not there yet.
 * - arriving: drifting down into the spot the story gave (`ExitDef.arriveDrop`); not standable yet.
 * - waiting: swaying, shut, waiting for her catch.
 * - opening: the leaves swing open.
 * - entering: she walks (or, off the island, glides) into the doorway.
 * - flash: a flash of light swallows her.
 * - between: she floats in the space between worlds.
 */
export const State = { hidden: 0, arriving: 1, waiting: 2, opening: 3, entering: 4, flash: 5, between: 6 } as const
export type State = (typeof State)[keyof typeof State]

/** Tunables. */
export const Tuning = {
  /**
   * A catch opens the door when she's within the island's reach plus this far of it
   * (sideways) and this far of the island's surface (up or down; she may be flying just
   * above it), world units.
   */
  openBeyond: 40,
  openHeight: 140,
  /**
   * The hint shows while she's within the island's reach plus this far of the door, on or
   * just above the island, world units.
   */
  hintBeyond: 60,
  /** The hint eases in and out at this rate, 1/s. */
  hintRate: 4,
  /** The leaves take this long to open; she sets off into the doorway then, seconds. */
  openFor: 1.4,
  /** She's in the doorway within this far of its middle, world units. */
  doorwayX: 10,
  doorwayY: 30,
  /** Giving up on walking in after this long (she's carried in instead), seconds. */
  walkInFor: 4,
  /**
   * The flash rises over this long, swaps the world for the space between, then fades over
   * `flashOut`, seconds.
   */
  flashIn: 0.5,
  flashOut: 1.4,
  /**
   * Between worlds she bobs this far up and down and sways this far, world units, over
   * these periods, seconds, floating this far above where she went in.
   */
  floatBob: 28,
  floatSway: 22,
  bobPeriod: 4.4,
  swayPeriod: 9,
  floatAbove: 60,
  /** Twinkle trails her between worlds this often, seconds. */
  trailEvery: 0.09,
} as const

/**
 * The end of every level: a floating island with a door of glowing orbs on it appears (a couple
 * of screens ahead, or where the story says); she flies up to it, opens the door with a catch,
 * walks through, a flash of light swallows her and she floats on into the space between worlds.
 * The level is done then (`onThrough`).
 *
 * The story says when it appears (`appear(exit, fromX, terrain)` ahead of her, or
 * `appearAt(exit, x, y, terrain)` at a spot, per `ExitDef.placement`); the game runs the rest. Per
 * step: `update(exit, dt)` before the player steps (the island reports `moved` for the carry),
 * `direct(exit, player, dt)` after the story (walks her in, floats her about between worlds; it
 * holds her still from the opening on). A catch goes to `tryOpen` first.
 *
 * Drawing: `drawBehind` after the course's islands (island — or the story's own platform through
 * `platformDrawer` — and door), `drawFlash` last in the world view, and once `inBetween`,
 * `drawBetween` instead of the level (the game puts her on top). Fields the Swift marks
 * `private(set)` are read only outside this module.
 */
export type LevelExit = {
  readonly def: Level.ExitDef
  /** The island in play (laid out where it belongs by `appear`; a new record each time). */
  island: SkyIsland.SkyIsland
  readonly door: OrbDoor.OrbDoor
  readonly space: BetweenWorlds.BetweenWorlds
  readonly effects: Effects.Effects
  readonly sound: SpectacleProtocols.SoundPlayer | null
  /** Called once, as she arrives between worlds: the level is done. */
  onThrough: (() => void) | null
  /** Draws the platform instead of the leafy island (null: the meadow's island). Set once at load. */
  platformDrawer: ExitPlatformDrawer | null
  /** The painted island (null: the island shader). Set once at load. */
  islandArt: MeadowArt.MeadowArt | null
  state: State
  /** Seconds in the current state. */
  stateTime: number
  /** 0 … 1: the flash of light over everything. */
  flash: number
  // + private state
}

/**
 * Defaults: island a `SkyIsland` at middle 0 with the def's swing, period, surfaceY and reach
 * (replaced by `appear`); onThrough, platformDrawer, islandArt null; state `State.hidden`; stateTime,
 * flash 0.
 */
export function create(def: Level.ExitDef, effects: Effects.Effects, sound: SpectacleProtocols.SoundPlayer | null): LevelExit {
  void [def, effects, sound]
  return notPorted('LevelExit.init')
}

/** True once it has appeared. */
export function isShown(exit: LevelExit): boolean {
  void exit
  return notPorted('LevelExit.isShown')
}

/** True from the door opening on (the story lets the elf stay behind then). */
export function isOpen(exit: LevelExit): boolean {
  void exit
  return notPorted('LevelExit.isOpen')
}

/** She's being walked in or is through: her controls are ignored. */
export function holdsHer(exit: LevelExit): boolean {
  void exit
  return notPorted('LevelExit.holdsHer')
}

/** The level is gone: she's between worlds. */
export function inBetween(exit: LevelExit): boolean {
  void exit
  return notPorted('LevelExit.inBetween')
}

/** The door's x now (the island's centre). */
export function doorX(exit: LevelExit): number {
  void exit
  return notPorted('LevelExit.doorX')
}

/** While arriving, how far above its spot it is drawn now, world units (0 once in place). */
export function arrivalLift(exit: LevelExit): number {
  void exit
  return notPorted('LevelExit.arrivalLift')
}

/**
 * The island with its door appears `def.ahead` right of `fromX`, swaying, and joins the
 * terrain's platforms (placement 'ahead'). Swift `appear(fromX:terrain:)`.
 */
export function appear(exit: LevelExit, fromX: number, terrain: Terrain.Terrain): void {
  void [exit, fromX, terrain]
  return notPorted('LevelExit.appear')
}

/**
 * The island with its door appears with the middle of its walking surface at (x, y)
 * (placement 'story'): it drifts down into place from `def.arriveDrop` above over
 * `def.arriveTime`, then joins the terrain's platforms and waits for her. Swift `appear(at:terrain:)`.
 */
export function appearAt(exit: LevelExit, x: number, y: number, terrain: Terrain.Terrain): void {
  void [exit, x, y, terrain]
  return notPorted('LevelExit.appearAt')
}

/** True if her feet are on the exit island. */
export function standsOn(exit: LevelExit, player: Player.Player): boolean {
  void [exit, player]
  return notPorted('LevelExit.standsOn')
}

/**
 * One step before the player moves: the island sways (and drifts into place), the door
 * shimmers.
 */
export function update(exit: LevelExit, dt: number): void {
  void [exit, dt]
  return notPorted('LevelExit.update')
}

/** Her catch: opens the door if she's at it. Returns true if it did (the catch is used up). */
export function tryOpen(exit: LevelExit, player: Player.Player): boolean {
  void [exit, player]
  return notPorted('LevelExit.tryOpen')
}

/**
 * One step after the story: the hint, the opening, walking her in, the flash, and floating
 * her about between worlds.
 */
export function direct(exit: LevelExit, player: Player.Player, dt: number): void {
  void [exit, player, dt]
  return notPorted('LevelExit.direct')
}

/** The middle of the doorway, world units, into `out`. Frame path. */
export function doorMiddle(exit: LevelExit, out: Vec2): Vec2 {
  void [exit, out]
  return notPorted('LevelExit.doorMiddle')
}

// Drawing

/**
 * The island (or the story's own platform, `platformDrawer`) and its door (and the door's
 * aura, in a glow layer). Call right after the course's islands, before the characters.
 */
export function drawBehind(exit: LevelExit, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  void [exit, r, view, alpha]
  return notPorted('LevelExit.drawBehind')
}

/**
 * The flash of light as she steps through, over everything (a glow layer). Call last in
 * the world view.
 */
export function drawFlash(exit: LevelExit, r: Quads.Quads, view: Camera.CameraView): void {
  void [exit, r, view]
  return notPorted('LevelExit.drawFlash')
}

/** The space between worlds over the whole view (the game draws her on top, then `drawFlash`). */
export function drawBetween(exit: LevelExit, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  void [exit, r, view, alpha]
  return notPorted('LevelExit.drawBetween')
}
