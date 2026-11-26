// Port of FairyWings/Game/World/ObstacleCourse.swift
import { f32, f32Add, fract, TAU } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Span from '../../engine/core/span'
import * as Terrain from '../../engine/physics/terrain'
import * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import * as Player from '../actors/player'
import * as CloudsArt from '../clouds/cloudsArt'
import * as MeadowArt from '../reading/meadowArt'
import * as CourseDef from './courseDef'
import * as FloatingIsland from './floatingIsland'
import type * as SkyFrame from '../clouds/skyFrame'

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
  return {
    courseCaught: parts.courseCaught ?? ignoreCourseEvent,
    courseRescueTrail: parts.courseRescueTrail ?? ignoreCourseEvent,
  }
}

function ignoreCourseEvent(_x: number, _y: number): void {}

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
  frames: readonly SkyFrame.SkyFrame[]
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
  // Private state.
  /** The cloud puffs seen down the gaps, and the near ones she sinks into (laid out by `start`). */
  readonly farClouds: Puff[]
  readonly nearClouds: Puff[]
  /** Seconds since it was made (the puffs bob, the islands sparkle). */
  time: number
  /** The rescue under way: for how long, and the x she is carried back to. */
  rescueTime: number
  rescueX: number
}

/** The islands' light and magic, and their sparkles (alphas given at each draw). */
const ISLAND_LIGHT = Color.rgb(255, 250, 240)
const ISLAND_MAGIC = Color.rgb(200, 130, 255)
const ISLAND_SPARKLE = Color.rgb(255, 220, 255)

/**
 * Defaults: events null; origin null; gaps, islands []; endX, fieldX 0; art, cloudArt null;
 * lastGroundX 0; rescuing false.
 */
export function create(def: CourseDef.CourseDef, terrain: Terrain.Terrain): ObstacleCourse {
  return {
    def, terrain, events: null, origin: null, gaps: [], islands: [], endX: 0, fieldX: 0, art: null, cloudArt: null,
    lastGroundX: 0, rescuing: false, farClouds: [], nearClouds: [], time: 0, rescueTime: 0, rescueX: 0,
  }
}

/** True once `start` has laid the course out. */
export function isLaidOut(course: ObstacleCourse): boolean {
  return course.origin !== null
}

/**
 * Lays the course out from X0 = `x` (the game uses max(playerX, elfX) when the elf says
 * "Let's go"): cuts the gaps into the terrain, adds the islands, scatters the clouds.
 * Returns where the course ends (the right edge of the last gap). Event time.
 */
export function start(course: ObstacleCourse, x: number): number {
  const rng = Rng.create(course.def.seed)
  course.origin = x
  emptyLayout(course)
  for (let i = 0; i < course.def.gaps.length; i++) layOutGap(course, i, x, rng)
  course.endX = x + CourseDef.length(course.def)
  course.fieldX = course.endX + course.def.fieldAhead
  // Swift assigns arrays, which copies them: the terrain gets its own lists (the exit's island
  // joins the terrain's platforms later and must not join the course's islands).
  course.terrain.gaps = course.gaps.map((g) => Span.create(g.left, g.right))
  course.terrain.platforms = course.islands.slice()
  return course.endX
}

/** One gap of the definition laid out from X0: the gap, its island, its far and near clouds. */
function layOutGap(course: ObstacleCourse, i: number, x0: number, rng: Rng.Rng): void {
  const g = course.def.gaps[i]!
  const gap = Span.create(x0 + g.left, x0 + g.right)
  course.gaps.push(gap)
  if (g.island) course.islands.push(FloatingIsland.create(gap, i, Rng.range(rng, 0, FloatingIsland.Tuning.maxPhase)))
  // Far clouds down the gap.
  let cx = gap.left - 40
  while (cx <= gap.right + 40) {
    // Swift evaluates the memberwise init's arguments in order: y, size, phase.
    const y = Rng.range(rng, 215, 245)
    const size = Rng.range(rng, 150, 210)
    const phase = Rng.range(rng, 0, TAU)
    course.farClouds.push({ x: cx, y, size, phase, gap: i })
    cx += Rng.range(rng, 60, 90)
  }
  // Near clouds she sinks into if she falls.
  const n = Math.min(200, Span.width(gap) * 0.8)
  let nx = gap.left + 0.45 * n
  while (nx <= gap.right - 0.45 * n + 0.001) {
    const y = Rng.range(rng, 300, 320)
    const phase = Rng.range(rng, 0, TAU)
    course.nearClouds.push({ x: nx, y, size: n, phase, gap: i })
    nx += 0.6 * n
  }
}

/** Forgets the gaps, the islands and the clouds (keeping the arrays). */
function emptyLayout(course: ObstacleCourse): void {
  course.gaps.length = 0
  course.islands.length = 0
  course.farClouds.length = 0
  course.nearClouds.length = 0
}

/** Takes the course away again (gaps filled, islands gone). */
export function clear(course: ObstacleCourse): void {
  course.origin = null
  emptyLayout(course)
  course.terrain.gaps = []
  course.terrain.platforms = []
}

/** One step: the islands glide. Call before the player steps. */
export function update(course: ObstacleCourse, dt: number): void {
  course.time += dt
  for (let i = 0; i < course.islands.length; i++) FloatingIsland.update(course.islands[i]!, dt)
}

/** The fall rescue (spec 2.6). Call once per step after the player has moved. */
export function rescue(course: ObstacleCourse, player: Player.Player, dt: number): void {
  const terrain = course.terrain
  if (player.grounded && player.supportPlatform === null
    && Math.abs(player.y - terrain.groundY) < Terrain.Tuning.standEpsilon) {
    course.lastGroundX = player.x
  }
  if (course.rescuing) {
    carryBack(course, player, dt)
    return
  }
  if (player.y > Tuning.catchBelow && !player.levitating) catchHer(course, player)
}

/** While magic carries her back up: a trail, and letting go once she's there (or it took too long). */
function carryBack(course: ObstacleCourse, player: Player.Player, dt: number): void {
  // Someone else (a cutscene) took over or let go.
  if (!player.levitating) {
    course.rescuing = false
    return
  }
  course.rescueTime = f32Add(course.rescueTime, dt)
  const t = course.time
  course.events?.courseRescueTrail(player.x + Math.sin(9 * t) * 50, player.y - 130 + Math.cos(7 * t) * 60)
  const there = Math.abs(player.x - course.rescueX) < Tuning.catchNearX
    && Math.abs(player.y - Tuning.catchLiftY) < Tuning.catchNearY
  if (course.rescueTime >= f32(Tuning.catchMaxTime) || there) {
    Player.release(player)
    course.rescuing = false
  }
}

/** She fell into a gap: magic lifts her back to the side she came from. */
function catchHer(course: ObstacleCourse, player: Player.Player): void {
  const terrain = course.terrain
  const g = Terrain.gapAt(terrain, player.x)
  if (g !== null) {
    const gap = terrain.gaps[g]!
    course.rescueX = course.lastGroundX <= gap.left ? gap.left - Tuning.catchSide : gap.right + Tuning.catchSide
  } else {
    course.rescueX = course.lastGroundX
  }
  Player.levitate(player, Tuning.catchLiftY, course.rescueX)
  course.rescuing = true
  course.rescueTime = 0
  course.events?.courseCaught(player.x, player.y)
}

/** True if any gap lies strictly between a and b (or either is inside one). */
export function gapBetween(course: ObstacleCourse, a: number, b: number): boolean {
  const lo = Math.min(a, b)
  const hi = Math.max(a, b)
  for (let i = 0; i < course.gaps.length; i++) {
    const g = course.gaps[i]!
    if (g.right > lo && g.left < hi) return true
  }
  return false
}

// Drawing

/**
 * What's seen down the gaps (sky fade, far clouds). Call inside `ParallaxBackground.draw`'s
 * beneath callback (the plain camera view).
 */
function visible(gap: Span.Span, view: Camera.CameraView): boolean {
  return gap.right > Camera.left(view) - Tuning.viewMargin && gap.left < Camera.right(view) + Tuning.viewMargin
}

export function drawBeneath(course: ObstacleCourse, r: Quads.Quads, view: Camera.CameraView): void {
  if (!isLaidOut(course)) return
  for (let i = 0; i < course.gaps.length; i++) {
    const gap = course.gaps[i]!
    if (!visible(gap, view)) continue
    Quads.shape(r, Shape.fade, Span.middle(gap), 460, Span.width(gap) + 80, 1000, Tuning.skyFade, 1, Blend.alpha, 0.1)
  }
  drawPuffs(course, r, course.farClouds, view, Tuning.farCloud)
}

/** The floating islands. Call right after the ground, before the characters. */
export function drawBehind(course: ObstacleCourse, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  const w = FloatingIsland.Tuning.width
  for (let i = 0; i < course.islands.length; i++) {
    const island = course.islands[i]!
    const x = FloatingIsland.drawX(island, alpha)
    if (!(x + w > Camera.left(view) && x - w < Camera.right(view))) continue
    drawIsland(course, r, island, x)
  }
}

/** One gliding island at x: its light, the magic holding it up, the island, its sparkles. */
function drawIsland(course: ObstacleCourse, r: Quads.Quads, island: FloatingIsland.FloatingIsland, x: number): void {
  const y = FloatingIsland.Tuning.surfaceY
  const w = FloatingIsland.Tuning.width
  const h = FloatingIsland.Tuning.height
  const seed = island.seed
  const time = course.time
  // A soft light behind it, then the magic holding it up.
  Quads.shape(r, Shape.glow, x, y + 60, 1.6 * w, 1.5 * h, ISLAND_LIGHT, 0.4, Blend.alpha, 0.2)
  Quads.shape(r, Shape.glow, x, y + 130, 340, 210, ISLAND_MAGIC, 0.55, Blend.additive, 0.4)
  const art = course.art
  if (art !== null) {
    CloudsArt.atlasPart(r, art.texture, MeadowArt.island(art, island.seed), x, y, w * paintedIslandWidth)
  } else {
    Quads.shape(r, Shape.island, x, y + FloatingIsland.Tuning.centreBelowSurface, w, h, Color.WHITE, 1, Blend.alpha, seed)
  }
  // Four sparkles drifting down off its point.
  for (let i = 0; i < 4; i++) {
    const u = fract(time * 0.45 + i / 4 + seed * 0.37)
    const size = 36 * Math.sin(u * Math.PI)
    Quads.shape(r, Shape.sparkle, x + Math.sin(2.4 * i + seed) * 60, y + 150 + 110 * u, size, size, ISLAND_SPARKLE, 0.85,
      Blend.additive, 0, 2 * time + i)
  }
}

/** Near clouds in the gaps (she sinks into them). Call after the characters. */
export function drawFront(course: ObstacleCourse, r: Quads.Quads, view: Camera.CameraView): void {
  if (!isLaidOut(course)) return
  drawPuffs(course, r, course.nearClouds, view, Tuning.nearCloud)
}

function drawPuffs(
  course: ObstacleCourse, r: Quads.Quads, puffs: readonly Puff[], view: Camera.CameraView, color: Color.Color,
): void {
  const time = course.time
  const clouds = course.cloudArt
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i]!
    if (!visible(course.gaps[p.gap]!, view)) continue
    const x = p.x + Math.sin(0.3 * time + p.phase) * 10
    const y = p.y + Math.sin(0.7 * time + p.phase) * 7
    if (clouds !== null && clouds.frames.length > 0) {
      // A painted puff picked by its phase, as wide as the shader's.
      const f = clouds.frames[Math.trunc(p.phase * 100) % clouds.frames.length]!
      CloudsArt.atlasPart(r, clouds.texture, f, x, y, 1.4 * p.size, null, 0, color)
    } else {
      Quads.shape(r, Shape.cloud, x, y, 1.3 * p.size, p.size, color, 1, Blend.alpha, 0.55)
    }
  }
}
