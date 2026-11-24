// Port of FairyWings/Game/World/Level.swift
import type * as ClosedRange from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as ParallaxBackground from '../../engine/render/parallaxBackground'
import * as ParallaxLayer from '../../engine/render/parallaxLayer'
import * as Texture from '../../engine/render/texture'
import * as Player from '../actors/player'
import type * as FlightAbility from '../prizes/flightAbility'
import type * as Story from '../quest/story'
import type * as AssetRef from './assetRef'
import * as CourseDef from './courseDef'
import * as SkyIsland from './skyIsland'

/**
 * One parallax layer as data (spec 2.3): which image, how big, where, how it scrolls and how it's
 * tinted. `loadBackground` turns a level's layers into the engine's `ParallaxBackground`.
 */
export type LayerDef = {
  /** Image name without extension, inside `subdirectory` of the bundle. */
  image: string
  subdirectory: string
  /** World units per texel. */
  scale: number
  /** World y of the image's top edge when the camera is at its rest height. */
  top: number
  /** How much of the camera's motion the layer follows (1 = moves with the world). */
  factorX: number
  factorY: number
  /** 1 = full colour, lower = toward grey. Default 1. */
  saturation: number
  /** Haze colour and how much of it (0 = none). Defaults white, 0. */
  fog: Color.Color
  fogAmount: number
  /** Soft fade from transparent at the image's top to opaque this many texels down (0 = none). Default 0. */
  fadeTop: number
  /** The ground layer: the course's gaps are cut out of it. Default false. */
  isGround: boolean
}

/** What `createLayerDef` takes: the Swift memberwise init's arguments (the defaulted ones optional). */
export type LayerDefFields = Pick<LayerDef, 'image' | 'subdirectory' | 'scale' | 'top' | 'factorX' | 'factorY'>
  & Partial<Pick<LayerDef, 'saturation' | 'fog' | 'fogAmount' | 'fadeTop' | 'isGround'>>

/** Swift `LayerDef(image:subdirectory:…)` with its defaults. Load time. (Ported: the level constants need it.) */
export function createLayerDef(fields: LayerDefFields): LayerDef {
  return { saturation: 1, fog: Color.WHITE, fogAmount: 0, fadeTop: 0, isGround: false, ...fields }
}

/** One gap of an obstacle course, relative to where the course is laid out (spec 2.5). */
export type CourseGap = {
  /** Edges relative to the course's origin X0, world units. */
  left: number
  right: number
  /** Too wide to jump: a floating island glides across it. */
  island: boolean
}

/** Swift `CourseGap(left:right:island:)`. Load time. */
export function createCourseGap(left: number, right: number, island: boolean): CourseGap {
  return { left, right, island }
}

/** Where a wing charm floats at the start (spec 2.7). */
export type CharmStart = {
  /** `WingStyle.id`. */
  style: string
  x: number
  y: number
}

/**
 * Where the way out appears when the story is told.
 * - ahead: `ExitDef.ahead` to her right, at `ExitDef.surfaceY`: the story calls `storyShowExit()`
 *   (the meadow: she has to go and find it).
 * - story: exactly where the story says: it calls `storyShowExitAt(x, y)` with the middle of the
 *   walking surface (Level 2: beside the wings perch, worked out from the layout). It drifts down
 *   into place from `ExitDef.arriveDrop` above.
 */
export type ExitPlacement = 'ahead' | 'story'

/**
 * The way out of a level, the same at the end of every level: a floating island up at flying
 * height, gliding to and fro, with a door of glowing orbs on it. She opens it with a catch and
 * walks through into the space between worlds.
 */
export type ExitDef = {
  /**
   * The island's middle is this far right of her when it appears, world units (a couple of
   * screens: she has to go and find it). Placement 'ahead' only. Default 0.
   */
  ahead: number
  /**
   * Its walking surface, world y (out of reach of a jump: she flies up to it). Placement
   * 'ahead' only; with 'story' the story gives the height. Default 0.
   */
  surfaceY: number
  /** It glides this far either side of its middle (half a screen end to end), world units… */
  swing: number
  /** …once every this many seconds there and back. */
  period: number
  /** Who decides where it appears. Default 'ahead'. */
  placement: ExitPlacement
  /**
   * Placement 'story': it drifts down into place from this far above, world units (0 =
   * it's simply there)… Default 0.
   */
  arriveDrop: number
  /** …over this long, seconds. She can stand on it (and open the door) once it has arrived. Default 2. */
  arriveTime: number
  /**
   * How far either side of its middle she can stand, world units (the meadow's island; a
   * bigger platform drawn by the story can be wider). Default `SkyIsland.Tuning.reach`.
   */
  reach: number
}

/** What `createExitDef` takes: `swing` and `period` required, the rest defaulted. */
export type ExitDefFields = Pick<ExitDef, 'swing' | 'period'> & Partial<ExitDef>

/** Swift `ExitDef(…)` with its defaults. Load time. (Ported: the level constants need it.) */
export function createExitDef(fields: ExitDefFields): ExitDef {
  return {
    ahead: 0, surfaceY: 0, placement: 'ahead', arriveDrop: 0, arriveTime: 2, reach: SkyIsland.Tuning.reach, ...fields,
  }
}

/**
 * A level is pure data (ARCHITECTURE "Levels and the story"): the sky, the camera's rest height,
 * the parallax layers, the obstacle course, where everyone starts, which story runs there and
 * where the door out floats. Everything after `exit` has a default that keeps the meadow as it
 * is, so a new level only says what it does differently (docs/level2/SEAM.md).
 */
export type Level = {
  /** Its id and the world it belongs to (the meadow is both "meadow"). */
  id: string
  world: string
  /** The screen is cleared to this every frame. */
  skyColor: Color.Color
  /** Camera centre y at rest, world units (puts the ground 81 % down the screen). */
  restY: number
  /** Back to front. */
  layers: readonly LayerDef[]
  /**
   * The obstacle course the story lays out (`CourseDef.none`: the ground is solid all the way,
   * and there's no course to step, draw or catch her over its gaps).
   */
  course: CourseDef.CourseDef
  /** The player's start (feet) and facing (±1). */
  playerStart: Readonly<Vec2>
  playerFacing: number
  /** The elf's start (feet) and facing (only used when `hasElf`). Defaults (0, 0), −1. */
  elfStart: Readonly<Vec2>
  elfFacing: number
  /** The wing charms floating over the start (none: no charms). */
  charms: readonly CharmStart[]
  /**
   * Which story runs here, by id (the meadow's is "reading"): the autopilots and the app pick by
   * it; `makeStory` makes it.
   */
  story: string
  /**
   * Makes this level's story (Swift `StoryFactory.make`, one case per level, moved onto the level
   * so a new story is one field). Load time.
   */
  makeStory: (setup: Story.StorySetup) => Story.Story
  /** The door out at the end. */
  exit: ExitDef
  /**
   * The wings she owns and wears from the start, `WingStyle.id`s in the order she earns them
   * (the best tier ends up worn). The meadow: none, she earns them there.
   */
  startWings: readonly string[]
  /**
   * While she wears wings, this replaces what they let her do (Level 2: short hops with a
   * climb limit); null keeps each pair's own flight.
   */
  flight: FlightAbility.FlightAbility | null
  /**
   * Her feet can't go above this, world y (the meadow: `Player.Tuning.worldCeiling`, −2160);
   * `Game` hands it to `Player.ceilingY`.
   */
  worldCeiling: number
  /**
   * The highest the side-scrolling camera's centre goes, world y (a level with its own
   * camera ignores it). Default `Camera.Tuning.topLimit`.
   */
  cameraTopLimit: number
  /**
   * Soft walls at both edges of the playfield, world x (Level 2's tree: two screens wide).
   * Null keeps the meadow's left wall that follows her.
   */
  playfield: ClosedRange.ClosedRange | null
  /**
   * Its own music: the `set` of tracks in `music/tracks.json` played while it's on (null: the
   * everyday playlist).
   */
  musicSet: string | null
  /**
   * The elf is in this level (stepped and drawn). Without him the `Npc` still exists, idle and
   * unseen, so code that names him keeps working. Default true.
   */
  hasElf: boolean
  /** Plain textures the story draws with (Level 2: the tree's backdrop segments). */
  textures: readonly AssetRef.AssetRef[]
  /** Sprite sheets in the engine's sheet format (`<name>.json` naming its image), e.g. Pip's wings. */
  sheets: readonly AssetRef.AssetRef[]
  /**
   * Atlases: a JSON (`<name>.json`, with an `"image"` key naming its image) the story decodes
   * itself, plus that image (Level 2: the perches and their extras).
   */
  atlases: readonly AssetRef.AssetRef[]
  /** JSON data files the story reads at load time (`<name>.json`; Level 2: the backdrop manifest). */
  dataFiles: readonly AssetRef.AssetRef[]
}

/**
 * What `create` takes: the Swift memberwise init's arguments. Everything after `exit` (and
 * `course`, `elfStart`, `elfFacing`, `charms`) is optional and defaults as documented on `Level`.
 */
export type LevelFields = Pick<
  Level,
  'id' | 'world' | 'skyColor' | 'restY' | 'layers' | 'playerStart' | 'playerFacing' | 'story' | 'makeStory' | 'exit'
> & Partial<Level>

/** Swift `Level(…)` with its defaults. Load time (the level constants are made with it). (Ported.) */
export function create(fields: LevelFields): Level {
  return {
    course: CourseDef.none, elfStart: { x: 0, y: 0 }, elfFacing: -1, charms: [], startWings: [], flight: null,
    worldCeiling: Player.Tuning.worldCeiling, cameraTopLimit: Camera.Tuning.topLimit, playfield: null, musicSet: null,
    hasElf: true, textures: [], sheets: [], atlases: [], dataFiles: [], ...fields,
  }
}

/**
 * True if the level has an obstacle course (the game steps it, draws it and lets its magic
 * catch her over its gaps).
 */
export function hasCourse(level: Level): boolean {
  return level.course.gaps.length > 0
}

/**
 * Builds the engine's parallax background from a level's layers, loading each image once
 * (asynchronously on the web: every layer's texture through `loader`, repeating in U). If one
 * layer fails the others it made are freed and the error is passed on. Load time. (`Assets.load`
 * loads the layers itself, a file at a time, and builds the background with `makeBackground`.)
 */
export async function loadBackground(
  level: Level, loader: Texture.Loader,
): Promise<ParallaxBackground.ParallaxBackground> {
  const loads = await Promise.allSettled(level.layers.map((d) => Texture.loadRepeatingU(loader, layerStem(d))))
  const failed = loads.find((r) => r.status === 'rejected') ?? null
  if (failed !== null) {
    for (const r of loads) if (r.status === 'fulfilled') Texture.dispose(r.value)
    throw failed.reason
  }
  return makeBackground(level, loads.map((r) => (r as PromiseFulfilledResult<Texture.Texture>).value))
}

/** A layer's image, as the asset index names it ("scenes/meadow/sky"). */
export function layerStem(d: LayerDef): string {
  return `${d.subdirectory}/${d.image}`
}

/**
 * The parallax background from a level's layers and their loaded textures (one per layer, in
 * order, each loaded with `Texture.loadRepeatingU`). Load time.
 */
export function makeBackground(level: Level, textures: readonly Texture.Texture[]): ParallaxBackground.ParallaxBackground {
  return ParallaxBackground.create(level.layers.map((d, i) => layerOf(d, textures[i]!)))
}

/** One loaded layer as the engine's `ParallaxLayer`. */
function layerOf(d: LayerDef, texture: Texture.Texture): ParallaxLayer.ParallaxLayer {
  return ParallaxLayer.create(texture, d.scale, d.top, d.factorX, d.factorY, d.saturation, d.fog, d.fogAmount, d.fadeTop,
    d.isGround)
}
