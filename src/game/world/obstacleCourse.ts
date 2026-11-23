// Port of FairyWings/Game/World/ObstacleCourse.swift
// SKELETON: signatures only
import type * as Span from '../../engine/core/span'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import type * as Player from '../actors/player'
import type * as CloudsArt from '../clouds/cloudsArt'
import { notPorted } from '../notPorted'
import type * as MeadowArt from '../reading/meadowArt'
import type * as CourseDef from './courseDef'
import type * as FloatingIsland from './floatingIsland'

// The islands (Swift `FloatingIsland`, declared in this file) are their own module: world/floatingIsland.ts.

/**
 * What the course tells the game when its magic catches her falling into a gap (spec 2.6). A
 * record of functions; both have empty defaults (`courseEventsWithDefaults`).
 */
export type CourseEvents = {
  /**
   * Magic caught her (her feet at x, y). The game plays a sparkle poof at (x, y − 120), sound
   * `toss` at volume 0.6 / rate 0.85, and Twinkle reacts `curious` for 1.2 s.
   */
  courseCaught: (x: number, y: number) => void
  /** Once per step while she's carried back up: one STAR_TRAIL sparkle at (x, y). */
  courseRescueTrail: (x: number, y: number) => void
}

/** What `courseEventsWithDefaults` takes: any of the events. */
export type CourseEventsParts = Partial<CourseEvents>

/** Fills the events `parts` leaves out with the Swift extension's empty defaults. Load time. */
export function courseEventsWithDefaults(parts: CourseEventsParts): CourseEvents {
  void parts
  return notPorted('CourseEvents.withDefaults')
}

/** Spec 2.5, 2.6. */
export const Tuning = {
  /** Gaps further than this outside the view aren't drawn, world units. */
  viewMargin: 200,
  /** Magic catches her once her feet pass this far below the grass, world y. */
  catchBelow: 140,
  /** She's lifted to this feet height while being carried back, world y. */
  catchLiftY: -60,
  /** …and set down this far from the gap's edge on the side she came from, world units. */
  catchSide: 120,
  /** Released after this long, seconds… */
  catchMaxTime: 2.2,
  /** …or once she's this close to the target (x, y), world units. */
  catchNearX: 25,
  catchNearY: 30,
  /** Colours of the gap views. */
  skyFade: Color.rgb(178, 214, 252),
  farCloud: Color.rgb(226, 224, 252),
  nearCloud: Color.rgb(248, 246, 255),
} as const

/** One cloud puff seen in (or in front of) a gap. */
export type Puff = {
  x: number
  y: number
  size: number
  phase: number
  /** Index of its gap. */
  gap: number
}

/** Painted puffy clouds: a texture and its `cloud-puffy-` frames (Swift's `(texture:frames:)` tuple). */
export type CloudArt = {
  texture: Texture.Texture
  frames: readonly CloudsArt.SkyFrame[]
}

/**
 * A painted island is this much wider than the shader's quad (its lawn reaches the quad's
 * edges as the shader's grass top does).
 */
export const paintedIslandWidth = 1.08

/**
 * The obstacle course (spec 2.5, 2.6): gaps cut into the meadow, gliding islands over the wide
 * ones, the sky and clouds seen down the gaps, and the magic that catches her if she falls in.
 *
 * Per step: `update(course, dt)` **before** the player steps (islands report `moved` for the
 * carry), then `rescue(course, player, dt)` after she has moved. Drawing: `drawBeneath` inside the
 * parallax background's beneath callback, `drawBehind` (the islands) right after the ground,
 * `drawFront` (near clouds) after the characters. Fields the Swift marks `private(set)` are read
 * only outside this module.
 */
export type ObstacleCourse = {
  readonly def: CourseDef.CourseDef
  /** The terrain the course cuts its gaps into and adds its islands to. */
  readonly terrain: Terrain.Terrain
  events: CourseEvents | null
  /** Where it was laid out (X0), or null before `start`. */
  origin: number | null
  /** The gaps in world x (empty until laid out). */
  gaps: Span.Span[]
  /** One per island gap. */
  islands: FloatingIsland.FloatingIsland[]
  /** The right edge of the last gap, and where the clue field begins (world x). */
  endX: number
  fieldX: number
  /**
   * The painted islands (null: the island shader) and puffy clouds (Level 3's `sky-things`
   * frames; null or no frames: the cloud shader). Set once at load.
   */
  art: MeadowArt.MeadowArt | null
  cloudArt: CloudArt | null
  // The fall rescue.
  /** Her x the last time she stood on the ground (not an island). */
  lastGroundX: number
  /** True while magic is carrying her back up. */
  rescuing: boolean
  // + private state
}

/**
 * Defaults: events null; origin null; gaps, islands []; endX, fieldX 0; art, cloudArt null;
 * lastGroundX 0; rescuing false.
 */
export function create(def: CourseDef.CourseDef, terrain: Terrain.Terrain): ObstacleCourse {
  void [def, terrain]
  return notPorted('ObstacleCourse.init')
}

/** True once `start` has laid the course out. */
export function isLaidOut(course: ObstacleCourse): boolean {
  void course
  return notPorted('ObstacleCourse.isLaidOut')
}

/**
 * Lays the course out from X0 = `x` (the game uses max(playerX, elfX) when the elf says
 * "Let's go"): cuts the gaps into the terrain, adds the islands, scatters the clouds.
 * Returns where the course ends (the right edge of the last gap). Event time.
 */
export function start(course: ObstacleCourse, x: number): number {
  void [course, x]
  return notPorted('ObstacleCourse.start')
}

/** Takes the course away again (gaps filled, islands gone). */
export function clear(course: ObstacleCourse): void {
  void course
  return notPorted('ObstacleCourse.clear')
}

/** One step: the islands glide. Call before the player steps. */
export function update(course: ObstacleCourse, dt: number): void {
  void [course, dt]
  return notPorted('ObstacleCourse.update')
}

/** The fall rescue (spec 2.6). Call once per step after the player has moved. */
export function rescue(course: ObstacleCourse, player: Player.Player, dt: number): void {
  void [course, player, dt]
  return notPorted('ObstacleCourse.rescue')
}

/** True if any gap lies strictly between a and b (or either is inside one). */
export function gapBetween(course: ObstacleCourse, a: number, b: number): boolean {
  void [course, a, b]
  return notPorted('ObstacleCourse.gapBetween')
}

// Drawing

/**
 * What's seen down the gaps (sky fade, far clouds). Call inside `ParallaxBackground.draw`'s
 * beneath callback (the plain camera view).
 */
export function drawBeneath(course: ObstacleCourse, r: Quads.Quads, view: Camera.CameraView): void {
  void [course, r, view]
  return notPorted('ObstacleCourse.drawBeneath')
}

/** The floating islands. Call right after the ground, before the characters. */
export function drawBehind(course: ObstacleCourse, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  void [course, r, view, alpha]
  return notPorted('ObstacleCourse.drawBehind')
}

/** Near clouds in the gaps (she sinks into them). Call after the characters. */
export function drawFront(course: ObstacleCourse, r: Quads.Quads, view: Camera.CameraView): void {
  void [course, r, view]
  return notPorted('ObstacleCourse.drawFront')
}
