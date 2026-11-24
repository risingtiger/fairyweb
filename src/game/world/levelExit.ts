// Port of FairyWings/Game/World/LevelExit.swift
import { approach, f32, f32Add, f32Sub, fract, sat, smooth, TAU, type Vec2 } from '../../engine/core/math'
import * as Terrain from '../../engine/physics/terrain'
import * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Player from '../actors/player'
import * as CloudsArt from '../clouds/cloudsArt'
import * as BetweenWorlds from '../fx/betweenWorlds'
import * as Effects from '../fx/effects'
import * as OrbDoor from '../fx/orbDoor'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import * as MeadowArt from '../reading/meadowArt'
import type * as Level from './level'
import * as ObstacleCourse from './obstacleCourse'
import * as SkyIsland from './skyIsland'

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
  // Private state.
  /** Between worlds she floats about this point (a kept record). */
  readonly floatAt: Vec2
  trailClock: number
  /** Seconds since it appeared. */
  time: number
  /** While arriving: the terrain it joins once it's in place. */
  joining: Terrain.Terrain | null
}

/** The burst as the door opens. */
const OPEN_BURST = Color.rgb(220, 120, 255)
/** The leafy island's light, magic and sparkles (alphas given at each draw). */
const ISLAND_LIGHT = Color.rgb(255, 245, 255)
const ISLAND_MAGIC = Color.rgb(200, 130, 255)
const ISLAND_SPARKLE = Color.rgb(255, 220, 255)
/** The flash of light: its white and its violet bloom. */
const FLASH_WHITE = Color.rgb(255, 240, 255)
const FLASH_BLOOM = Color.rgb(230, 160, 255)

/** Scratch for the doorway's middle (`tryOpen`). */
const doorPoint: Vec2 = { x: 0, y: 0 }

/**
 * Defaults: island a `SkyIsland` at middle 0 with the def's swing, period, surfaceY and reach
 * (replaced by `appear`); onThrough, platformDrawer, islandArt null; state `State.hidden`; stateTime,
 * flash 0.
 */
export function create(def: Level.ExitDef, effects: Effects.Effects, sound: SpectacleProtocols.SoundPlayer | null): LevelExit {
  return {
    def, island: SkyIsland.create(0, def.swing, def.period, def.surfaceY, def.reach), door: OrbDoor.create(),
    space: BetweenWorlds.create(), effects, sound, onThrough: null, platformDrawer: null, islandArt: null,
    state: State.hidden, stateTime: 0, flash: 0, floatAt: { x: 0, y: 0 }, trailClock: 0, time: 0, joining: null,
  }
}

/** True once it has appeared. */
export function isShown(exit: LevelExit): boolean {
  return exit.state !== State.hidden
}

/** True from the door opening on (the story lets the elf stay behind then). */
export function isOpen(exit: LevelExit): boolean {
  return exit.state >= State.opening
}

/** She's being walked in or is through: her controls are ignored. */
export function holdsHer(exit: LevelExit): boolean {
  return exit.state >= State.opening
}

/** The level is gone: she's between worlds. */
export function inBetween(exit: LevelExit): boolean {
  return exit.state === State.between
}

/** The door's x now (the island's centre). */
export function doorX(exit: LevelExit): number {
  return exit.island.x
}

/** While arriving, how far above its spot it is drawn now, world units (0 once in place). */
export function arrivalLift(exit: LevelExit): number {
  if (!(exit.state === State.arriving && exit.def.arriveTime > 0)) return 0
  return exit.def.arriveDrop * (1 - smooth(sat(exit.stateTime / exit.def.arriveTime)))
}

/**
 * The island with its door appears `def.ahead` right of `fromX`, swaying, and joins the
 * terrain's platforms (placement 'ahead'). Swift `appear(fromX:terrain:)`.
 */
export function appear(exit: LevelExit, fromX: number, terrain: Terrain.Terrain): void {
  if (exit.state !== State.hidden) return
  const def = exit.def
  exit.island = SkyIsland.create(fromX + def.ahead, def.swing, def.period, def.surfaceY, def.reach)
  terrain.platforms.push(exit.island)
  enter(exit, State.waiting)
}

/**
 * The island with its door appears with the middle of its walking surface at (x, y)
 * (placement 'story'): it drifts down into place from `def.arriveDrop` above over
 * `def.arriveTime`, then joins the terrain's platforms and waits for her. Swift `appear(at:terrain:)`.
 */
export function appearAt(exit: LevelExit, x: number, y: number, terrain: Terrain.Terrain): void {
  if (exit.state !== State.hidden) return
  const def = exit.def
  exit.island = SkyIsland.create(x, def.swing, def.period, y, def.reach)
  if (def.arriveDrop > 0 && def.arriveTime > 0) {
    exit.joining = terrain
    enter(exit, State.arriving)
    return
  }
  terrain.platforms.push(exit.island)
  enter(exit, State.waiting)
}

/** True if her feet are on the exit island. */
export function standsOn(exit: LevelExit, player: Player.Player): boolean {
  const i = exit.island
  return player.grounded && Math.abs(player.y - i.surfaceY) < Terrain.Tuning.standEpsilon
    && player.x >= i.left && player.x <= i.right
}

/**
 * One step before the player moves: the island sways (and drifts into place), the door
 * shimmers.
 */
export function update(exit: LevelExit, dt: number): void {
  if (exit.state === State.hidden) return
  exit.time += dt
  exit.stateTime = f32Add(exit.stateTime, dt)
  SkyIsland.update(exit.island, dt)
  OrbDoor.update(exit.door, dt)
  if (exit.state === State.arriving && exit.stateTime >= f32(exit.def.arriveTime)) {
    exit.joining?.platforms.push(exit.island)
    exit.joining = null
    enter(exit, State.waiting)
  }
  if (exit.state === State.between) BetweenWorlds.update(exit.space, dt)
}

/** Her catch: opens the door if she's at it. Returns true if it did (the catch is used up). */
export function tryOpen(exit: LevelExit, player: Player.Player): boolean {
  if (!(exit.state === State.waiting && near(exit, player, exit.island.reach + Tuning.openBeyond))) return false
  enter(exit, State.opening)
  SkyIsland.settle(exit.island)
  const m = doorMiddle(exit, doorPoint)
  Effects.earnBurst(exit.effects, m.x, m.y, OPEN_BURST)
  exit.sound?.play('toss', 0.9, 0.8)
  exit.sound?.play('star', 1, 1)
  return true
}

/**
 * One step after the story: the hint, the opening, walking her in, the flash, and floating
 * her about between worlds.
 */
export function direct(exit: LevelExit, player: Player.Player, dt: number): void {
  switch (exit.state) {
    case State.hidden:
    case State.arriving:
      return
    case State.waiting:
      directWaiting(exit, player, dt)
      break
    case State.opening:
      directOpening(exit, dt)
      break
    case State.entering:
      directEntering(exit, player, dt)
      break
    case State.flash:
      directFlash(exit, player)
      break
    case State.between:
      directBetween(exit, player, dt)
      break
  }
  if (holdsHer(exit)) player.still = true
}

/** Waiting: the catch hint eases in while she's by the door. */
function directWaiting(exit: LevelExit, player: Player.Player, dt: number): void {
  const by = near(exit, player, exit.island.reach + Tuning.hintBeyond)
  exit.door.hint = approach(exit.door.hint, by ? 1 : 0, Tuning.hintRate * dt)
}

/** Opening: the hint goes, the leaves swing open; then she sets off into the doorway. */
function directOpening(exit: LevelExit, dt: number): void {
  exit.door.hint = approach(exit.door.hint, 0, Tuning.hintRate * dt)
  exit.door.open = smooth(sat(exit.stateTime / Tuning.openFor))
  if (exit.stateTime >= f32(Tuning.openFor)) enter(exit, State.entering)
}

/** Entering: she walks (or magic carries her) into the doorway; there, the flash begins. */
function directEntering(exit: LevelExit, player: Player.Player, dt: number): void {
  const i = exit.island
  exit.door.open = 1
  exit.door.glare = approach(exit.door.glare, 1, dt)
  const atX = Math.abs(player.x - i.x) < Tuning.doorwayX
  const atY = Math.abs(player.y - i.surfaceY) < Tuning.doorwayY
  if (standsOn(exit, player) && exit.stateTime < f32(Tuning.walkInFor)) {
    Player.walk(player, i.x)
  } else {
    // Off the island (she opened it flying, or slipped off): magic carries her in.
    Player.walk(player, null)
    Player.levitate(player, i.surfaceY, i.x)
  }
  if (!(atX && atY)) return
  Player.walk(player, null)
  enter(exit, State.flash)
  exit.sound?.play('wings', 1, 1)
  Effects.poof(exit.effects, player.x, player.y - 150)
}

/** The flash rises over her; at its brightest she goes between worlds. */
function directFlash(exit: LevelExit, player: Player.Player): void {
  exit.flash = smooth(sat(exit.stateTime / Tuning.flashIn))
  exit.door.glare = 1
  if (exit.stateTime >= f32(Tuning.flashIn)) goBetween(exit, player)
}

/** Between worlds: the flash fades and she floats about, Twinkle's trail round her. */
function directBetween(exit: LevelExit, player: Player.Player, dt: number): void {
  exit.flash = 1 - smooth(sat(exit.stateTime / Tuning.flashOut))
  const t = exit.stateTime
  player.facing = 1
  Player.levitate(player, exit.floatAt.y + Tuning.floatBob * Math.sin(TAU * t / Tuning.bobPeriod),
    exit.floatAt.x + Tuning.floatSway * Math.sin(TAU * t / Tuning.swayPeriod))
  exit.trailClock = f32Sub(exit.trailClock, dt)
  if (exit.trailClock > 0) return
  exit.trailClock = f32Add(exit.trailClock, Tuning.trailEvery)
  const time = exit.time
  Effects.trail(exit.effects, player.x + 70 * Math.sin(3.1 * time), player.y - 120 + 60 * Math.cos(2.3 * time))
}

/**
 * The flash is at its brightest: the level is swapped for the space between worlds and she
 * floats there.
 */
function goBetween(exit: LevelExit, player: Player.Player): void {
  enter(exit, State.between)
  exit.flash = 1
  BetweenWorlds.reset(exit.space)
  exit.floatAt.x = player.x
  exit.floatAt.y = player.y - Tuning.floatAbove
  Player.levitate(player, exit.floatAt.y, exit.floatAt.x)
  exit.onThrough?.()
}

function near(exit: LevelExit, player: Player.Player, reach: number): boolean {
  const i = exit.island
  return Math.abs(player.x - i.x) <= reach && Math.abs(player.y - i.surfaceY) <= Tuning.openHeight
}

function enter(exit: LevelExit, s: State): void {
  exit.state = s
  exit.stateTime = 0
}

/** The middle of the doorway, world units, into `out`. Frame path. */
export function doorMiddle(exit: LevelExit, out: Vec2): Vec2 {
  out.x = exit.island.x
  out.y = exit.island.surfaceY + OrbDoor.middle.y
  return out
}

// Drawing

/**
 * The island (or the story's own platform, `platformDrawer`) and its door (and the door's
 * aura, in a glow layer). Call right after the course's islands, before the characters.
 */
export function drawBehind(exit: LevelExit, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  if (exit.state === State.hidden || exit.state === State.between) return
  const i = exit.island
  const x = SkyIsland.drawX(i, alpha)
  const w = Math.max(SkyIsland.Tuning.width, 2 * i.reach)
  const h = SkyIsland.Tuning.height
  const doorW = OrbDoor.Tuning.width
  if (!(x + w > Camera.left(view) - doorW && x - w < Camera.right(view) + doorW)) return
  const y = i.surfaceY - arrivalLift(exit)

  const drawer = exit.platformDrawer
  if (drawer !== null) {
    drawer.drawExitPlatform(r, x, y, i.reach, alpha)
  } else {
    drawIsland(exit, r, x, y, w, h)
  }

  Quads.beginGlowLayer(r)
  OrbDoor.drawAura(exit.door, r, x, y, alpha)
  Quads.endGlowLayer(r)
  OrbDoor.draw(exit.door, r, x, y, alpha)
}

/** The meadow's leafy island under the door, with the light and the magic holding it up. */
function drawIsland(exit: LevelExit, r: Quads.Quads, x: number, y: number, w: number, h: number): void {
  const t = exit.time
  // A soft light behind it, the magic holding it up, the island.
  Quads.shape(r, Shape.glow, x, y + 70, 1.6 * w, 1.5 * h, ISLAND_LIGHT, 0.45, Blend.alpha, 0.2)
  Quads.shape(r, Shape.glow, x, y + 150, 420, 250, ISLAND_MAGIC, 0.6, Blend.additive, 0.4)
  const art = exit.islandArt
  if (art !== null) {
    CloudsArt.atlasPart(r, art.texture, MeadowArt.island(art, Math.trunc(SkyIsland.Tuning.seed)), x, y,
      w * ObstacleCourse.paintedIslandWidth)
  } else {
    Quads.shape(r, Shape.island, x, y + SkyIsland.Tuning.centreBelowSurface, w, h, Color.WHITE, 1, Blend.alpha,
      SkyIsland.Tuning.seed)
  }
  for (let k = 0; k < 5; k++) {
    const u = fract(t * 0.42 + k / 5)
    const size = 40 * Math.sin(u * Math.PI)
    Quads.shape(r, Shape.sparkle, x + Math.sin(2.1 * k + 1) * 80, y + 170 + 120 * u, size, size, ISLAND_SPARKLE, 0.85,
      Blend.additive, 0, 2 * t + k)
  }
}

/**
 * The flash of light as she steps through, over everything (a glow layer). Call last in
 * the world view.
 */
export function drawFlash(exit: LevelExit, r: Quads.Quads, view: Camera.CameraView): void {
  const flash = exit.flash
  if (!(flash > 0.002)) return
  Quads.beginGlowLayer(r)
  Quads.shape(r, Shape.box, view.x, view.y, 1.1 * view.width, 1.1 * view.height, FLASH_WHITE, flash, Blend.alpha, 0)
  Quads.shape(r, Shape.glow, view.x, view.y, 1.6 * view.width, 1.6 * view.width, FLASH_BLOOM, 0.8 * flash,
    Blend.additive, 0.2)
  Quads.endGlowLayer(r)
}

/** The space between worlds over the whole view (the game draws her on top, then `drawFlash`). */
export function drawBetween(exit: LevelExit, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  BetweenWorlds.draw(exit.space, r, view, alpha)
}
