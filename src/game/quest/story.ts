// Port of FairyWings/Game/Quest/Story.swift
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Player from '../actors/player'
import type * as Npc from '../actors/npc'
import type * as Sidekick from '../actors/sidekick'
import type * as Assets from '../assets'
import type * as PhonicsSettings from '../config/phonicsSettings'
import type * as Effects from '../fx/effects'
import type * as Party from '../fx/party'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as StarOrbs from '../fx/starOrbs'
import type * as Game from '../game'
import type * as WingCharm from '../prizes/wingCharm'
import type * as Wings from '../prizes/wings'
import type * as ReadingTurn from '../reading/readingTurn'
import type * as LeftWall from '../world/leftWall'
import type * as Level from '../world/level'
import type * as LevelExit from '../world/levelExit'
import type * as ObstacleCourse from '../world/obstacleCourse'
import type * as VoiceCues from './voiceCues'
import type * as PhraseChoice from '../pool/phraseChoice'

/**
 * How a level ended, for the app to move on (ARCHITECTURE "Levels and the story"): once she has
 * floated between worlds a moment, the app loads the next level in `LevelRegistry`, if any.
 * - completed: she went through the door at the end and is floating between worlds.
 */
export type LevelOutcome = 'completed'

/**
 * What a story sees of the world each step: the camera centre and the size of the view, world
 * units (the screen is 1080 tall; its width follows the aspect).
 */
export type QuestView = {
  /** Camera centre, world units. */
  x: number
  y: number
  /** View size, world units. */
  width: number
  height: number
}

/** Swift `QuestView(x:y:width:height:)`. Load or event time. */
export function createQuestView(x: number, y: number, width: number, height = 1080): QuestView {
  return { x, y, width, height }
}

/** Swift `QuestView(_ view: CameraView)`: a new record. Load or event time. */
export function createQuestViewCamera(view: Camera.CameraView): QuestView {
  return { x: view.x, y: view.y, width: view.width, height: view.height }
}

/**
 * Swift `QuestView(x:y:width:height:)` on the frame path: writes into `out` (a record the caller
 * keeps) and returns it. The clouds' and the fights' `update` make one every step.
 */
export function setQuestView(out: QuestView, x: number, y: number, width: number, height = 1080): QuestView {
  out.x = x
  out.y = y
  out.width = width
  out.height = height
  return out
}

/**
 * Swift `QuestView(_ view: CameraView)` on the frame path: copies `view` into `out` (a record the
 * caller keeps) and returns it. `Game.step` makes one of these every step.
 */
export function setQuestViewCamera(out: QuestView, view: Camera.CameraView): QuestView {
  return setQuestView(out, view.x, view.y, view.width, view.height)
}

/**
 * What a story tells the game it runs in (the game owns the HUD, the wardrobe and the
 * ceremony's hand-over; the story owns the plot). A record of functions: `Game.storyEvents(game)`
 * makes the game's.
 */
export type StoryEvents = {
  /** The stars earned so far changed (`count` of `goal`), for the HUD's star row. */
  storyStars: (count: number, goal: number) => void
  /** The sentence went up (the grown-ups' picker locks) or a new one was chosen before that. */
  storySentence: (id: string, locked: boolean) => void
  /**
   * The right thing burst open at (x, y): the wings emerge there and the wing ceremony runs.
   * `done` is called when she's back on the grass wearing them.
   */
  storyWingsFound: (x: number, y: number, done: () => void) => void
  /**
   * The story is told: the way out (the floating island and its door) appears ahead of her
   * (`ExitPlacement` ahead). The level ends when she goes through it.
   */
  storyShowExit: () => void
  /**
   * The story is told: the way out appears with the middle of its walking surface at (x, y),
   * world units (`ExitPlacement` story), drifting down into place. The level ends when she goes
   * through it. Swift `storyShowExit(at:)`.
   */
  storyShowExitAt: (x: number, y: number) => void
  /**
   * The story is over without a door (it faded the scene out with `Story.ending`): the next
   * level loads and takes over once the fade has finished.
   */
  storyEnded: () => void
}

/**
 * A level's plot (ARCHITECTURE "Levels and the story"; docs/level2/SEAM.md): a record of
 * functions the game makes from `Level.makeStory` and runs every step. The meadow's is
 * `ReadingQuest`; Level 2's is the climb. Every hook is a required field (build one with
 * `withDefaults`, which fills in what a story leaves out with the Swift extension's defaults),
 * so the game calls `story.drawWorld(r, view, alpha)` with no checks. Protocol properties are
 * functions of no arguments (`story.talking()`): each story computes them from its own state.
 *
 * **Per step** (`Game.step`), in this order:
 * 1. `beforePlayer(dt)` — the story's own world moves first (perches drifting, so a platform
 *    reports how far it `moved` before the player rides it);
 * 2. the course and the exit island, then the player steps (with the level's flight);
 * 3. `afterPlayer(dt)` — right after her move and the course's gap rescue, before the walls
 *    clamp her (landings, breaking perches, the fall-back rescue);
 * 4. the walls, the wings, Twinkle, the charms;
 * 5. `update(dt, now, view, aim, input)` — the plot (it directs the elf);
 * 6. the exit walks her in, the elf, the effects;
 * 7. the camera follows `cameraTarget(base, out)` (the game's target, adjusted by the story);
 * 8. motes, the ceremony, the party.
 *
 * **Per frame** (`Game.render`), back to front: `drawBackdrop` (instead of the parallax layers
 * when it returns true) → the course's islands → the exit (its platform drawn by the story if it
 * set `LevelExit.platformDrawer`) → party-behind → charms → `drawWorld(r, view, alpha)` (behind the
 * cast) → elf → ceremony-behind → her shadow → stars (back) → Twinkle → wings → her →
 * near clouds → `drawFront` (in front of her) → stars (front) → walls → effects → ceremony-front
 * → party-front → exit flash → screen view: `drawScreen`. Between worlds the level isn't drawn,
 * so neither are the story's slots.
 */
export type Story = {
  /**
   * Wires the story into the game and puts everyone in their opening places (the game is
   * fully made by now: its camera, ceremony, exit and HUD can be used).
   */
  start: (game: Game.Game) => void
  /**
   * One step. `now` is the simulated clock, seconds. `aim` is the reading finger in screen space
   * (null when nothing points); `input` is for the grown-up's typed "ok".
   */
  update: (
    dt: number, now: number, view: QuestView, aim: Pointer.PointerAim | null, input: InputState.InputState | null,
  ) => void

  // Made once

  /**
   * The camera this level uses, asked once while the game is made (null: the meadow's
   * side-scrolling `Camera`, with the level's `cameraTopLimit`). Default: null.
   */
  makeCamera: (level: Level.Level) => Camera.LevelCamera | null
  /**
   * The earned stars swirling round Twinkle, or null: the game draws them, the wing ceremony
   * flings them and they come along between worlds. Default: null.
   */
  starSwirl: () => StarOrbs.StarOrbs | null

  // Step hooks

  /** Before the player steps: move the story's own platforms (so the carry is right). Default: nothing. */
  beforePlayer: (dt: number) => void
  /** Right after the player steps: landings, breaking things, rescues. Default: nothing. */
  afterPlayer: (dt: number) => void
  /**
   * What the camera follows this step: `base` is the game's target (her feet, speed, facing,
   * reading freeze, flight, the ceremony's framing); fill `out` with it, changed to frame something
   * else, and return `out` (never keep either record). Default: `base` copied into `out`. Frame path.
   */
  cameraTarget: (base: Camera.CameraTarget, out: Camera.CameraTarget) => Camera.CameraTarget

  // Draw slots

  /**
   * Draws the level's backdrop in place of its parallax layers and returns true; return false
   * (the default) to keep the parallax layers. The renderer is left on the world view after.
   */
  drawBackdrop: (r: Quads.Quads, view: Camera.CameraView, alpha: number) => boolean
  /**
   * The story's things in the world, behind the cast (the clue things' slot). The default
   * calls `drawWorldAlpha`, so a story implements one or the other.
   */
  drawWorld: (r: Quads.Quads, view: Camera.CameraView, alpha: number) => void
  /**
   * The story's things in the world, behind the cast (the meadow's form, without the view).
   * Swift `drawWorld(_:alpha:)`. Default: nothing.
   */
  drawWorldAlpha: (r: Quads.Quads, alpha: number) => void
  /**
   * The story's things in the world in front of her (after her and the near clouds, before the
   * front stars, the walls and the effects). Default: nothing.
   */
  drawFront: (r: Quads.Quads, view: Camera.CameraView, alpha: number) => void
  /** The story's things pinned to the screen (screen view). Default: nothing. */
  drawScreen: (r: Quads.Quads, alpha: number) => void

  // Where it is (stats, logs, the autopilot)

  /** Every phase's name, in order (made once: the stats are gathered per phase). Default: `StoryDefaults.phaseNames`. */
  phaseNames: () => readonly string[]
  /** The phase it's in now: an index into `phaseNames`. Default: 0. */
  phaseIndex: () => number
  /** Seconds in the current phase. Default: 0. */
  phaseTime: () => number

  // Talking and the grown-ups

  /** True while someone is talking (the HUD's "Skip talking" button shows). Default: false. */
  talking: () => boolean
  /** A grown-up skipped the talking (Enter, or the button). Default: nothing. */
  skipTalk: () => void
  /** A grown-up confirmed what she read (the HUD ✓); typed "ok" comes through `update`. Default: nothing. */
  grownUpOk: () => void
  /** A grown-up said it's not right (the HUD ✗, shown beside the ✓ only while the story wants it). Default: nothing. */
  grownUpNo: () => void
  /** The grown-up may skip the reading now (the grown-ups panel's button is enabled). Default: false. */
  canSkipReading: () => boolean
  /** The grown-up skipped the reading: as if she had read every word. Default: nothing. */
  skipReading: () => void
  /**
   * A grown-up confirmed the letters she's on, her word or the whole sentence
   * (`ReadingTurn.confirm`); dropped when she isn't reading. (On iOS the companion app sent these;
   * it is not ported, the hook stays.) Default: nothing.
   */
  confirmReading: (what: ReadingTurn.ReadingConfirm) => void
  /**
   * The level's own way of reading its challenges, until the grown-up picks one
   * (`PhonicsSettings.mode`). Default: 'wholeSentence'.
   */
  readingMode: () => PhonicsSettings.ReadingMode

  // The controls

  /** Show the touch controls even though she's `still`: the story itself moves her, by the stick. Default: false. */
  wantsPad: () => boolean

  // The music

  /**
   * The tracks to play now instead of the level's own (a `set` in `music/tracks.json`; null: the
   * level's own, `Level.musicSet`). Default: null.
   */
  musicSet: () => string | null
  /** The music falls away to almost nothing (a pause hanging in the air). Default: false. */
  musicHushed: () => boolean

  // The end

  /**
   * How far the game's ending has faded and blurred the scene out: 0 while playing … 1 at the
   * very end (the finale's last moments). The HUD draws it over everything. Default: 0.
   */
  ending: () => number
  /**
   * How far the scene has faded and blurred out to white: 0 … 1 (Level 3's way between its
   * scenes, and its end). Over the game only, not the HUD. A story that ends this way calls
   * `storyEnded` once it's 1. Default: 0.
   */
  whiteout: () => number

  // Her moves

  /** She waved her wand (the attack fired) facing ±1. Default: nothing. */
  attacked: (facing: number) => void
  /**
   * She tried to catch something (the capture fired) facing ±1; the exit door had the first
   * chance at it. Default: nothing.
   */
  captured: (facing: number) => void
}

/** What `withDefaults` takes: `start` and `update` are required, every other hook optional. Load time. */
export type StoryParts = Partial<Story> & Pick<Story, 'start' | 'update'>

/** Shared values behind the `Story` defaults (made once). */
export const StoryDefaults = {
  /** A story that doesn't name its phases has one: "play". */
  phaseNames: ['play'] as readonly string[],
} as const

/**
 * Makes a `Story`, filling every hook `parts` leaves out with the Swift protocol extension's
 * default (listed on each field of `Story`). The default `drawWorld` calls the made story's
 * `drawWorldAlpha`. Load time.
 */
export function withDefaults(parts: StoryParts): Story {
  const story: Story = {
    start: parts.start,
    update: parts.update,
    makeCamera: parts.makeCamera ?? noCamera,
    starSwirl: parts.starSwirl ?? noStarSwirl,
    beforePlayer: parts.beforePlayer ?? nothingDt,
    afterPlayer: parts.afterPlayer ?? nothingDt,
    cameraTarget: parts.cameraTarget ?? baseTarget,
    drawBackdrop: parts.drawBackdrop ?? keepParallax,
    // The default draws the meadow's form, without the view (made once, so no closure per frame).
    drawWorld: parts.drawWorld ?? ((r, _view, alpha) => story.drawWorldAlpha(r, alpha)),
    drawWorldAlpha: parts.drawWorldAlpha ?? nothingDrawn,
    drawFront: parts.drawFront ?? nothingInFront,
    drawScreen: parts.drawScreen ?? nothingDrawn,
    phaseNames: parts.phaseNames ?? defaultPhaseNames,
    phaseIndex: parts.phaseIndex ?? zero,
    phaseTime: parts.phaseTime ?? zero,
    talking: parts.talking ?? no,
    skipTalk: parts.skipTalk ?? nothing,
    grownUpOk: parts.grownUpOk ?? nothing,
    grownUpNo: parts.grownUpNo ?? nothing,
    canSkipReading: parts.canSkipReading ?? no,
    skipReading: parts.skipReading ?? nothing,
    confirmReading: parts.confirmReading ?? nothingConfirmed,
    readingMode: parts.readingMode ?? wholeSentence,
    wantsPad: parts.wantsPad ?? no,
    musicSet: parts.musicSet ?? levelMusic,
    musicHushed: parts.musicHushed ?? no,
    ending: parts.ending ?? zero,
    whiteout: parts.whiteout ?? zero,
    attacked: parts.attacked ?? nothingFacing,
    captured: parts.captured ?? nothingFacing,
  }
  return story
}

// The Swift protocol extension's defaults.

/** The meadow's side-scrolling camera. */
function noCamera(_level: Level.Level): Camera.LevelCamera | null {
  return null
}

/** No stars to swirl. */
function noStarSwirl(): StarOrbs.StarOrbs | null {
  return null
}

function nothingDt(_dt: number): void {}

/** The game's own target, unchanged (copied into `out`, field by field). */
function baseTarget(base: Camera.CameraTarget, out: Camera.CameraTarget): Camera.CameraTarget {
  out.x = base.x
  out.y = base.y
  out.vx = base.vx
  out.facing = base.facing
  out.frozen = base.frozen
  out.flying = base.flying
  out.ceremonyY = base.ceremonyY
  return out
}

/** Keeps the level's parallax layers. */
function keepParallax(_r: Quads.Quads, _view: Camera.CameraView, _alpha: number): boolean {
  return false
}

function nothingDrawn(_r: Quads.Quads, _alpha: number): void {}

function nothingInFront(_r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {}

/** One phase, "play". */
function defaultPhaseNames(): readonly string[] {
  return StoryDefaults.phaseNames
}

function zero(): number {
  return 0
}

function no(): boolean {
  return false
}

function nothing(): void {}

function nothingConfirmed(_what: ReadingTurn.ReadingConfirm): void {}

/** The whole sentence, word by word. */
function wholeSentence(): PhonicsSettings.ReadingMode {
  return 'wholeSentence'
}

/** The level's own music, at its usual level. */
function levelMusic(): string | null {
  return null
}

function nothingFacing(_facing: number): void {}

/**
 * The current phase's name (for logs and the autopilot's beats): `phaseNames()[phaseIndex()]`, or
 * "" when out of range. Allocates nothing. (A Swift extension member, not a requirement.)
 */
export function phaseName(story: Story): string {
  const names = story.phaseNames()
  const i = story.phaseIndex()
  return i >= 0 && i < names.length ? names[i]! : ''
}

/**
 * Everything a story may use while it's made: the level and its loaded files, and the game's
 * cast and systems (the game builds these first, then the story, then the camera and the
 * ceremony around it). The story keeps what it needs; `start` hands it the finished game.
 */
export type StorySetup = {
  readonly level: Level.Level
  /**
   * The level's art and sound, with its extra textures, sheets, atlases and data files
   * (`Assets.texture` and friends; empty when headless).
   */
  readonly assets: Assets.Assets
  readonly player: Player.Player
  /** The elf (present but idle and unseen when the level has none). */
  readonly elf: Npc.Npc
  /** Twinkle. */
  readonly star: Sidekick.Sidekick
  /** Her wardrobe (the level's `startWings` are already in it). */
  readonly wings: Wings.Wings
  readonly terrain: Terrain.Terrain
  /** The obstacle course (laid out only if the story calls `start`; inert in a level without one). */
  readonly course: ObstacleCourse.ObstacleCourse
  /** The meadow's left wall (inert in a level with a `playfield`). */
  readonly wall: LeftWall.LeftWall
  readonly charms: readonly WingCharm.WingCharm[]
  /** The door out (the story says when it appears; it may set `platformDrawer`). */
  readonly exit: LevelExit.LevelExit
  readonly effects: Effects.Effects
  readonly party: Party.Party
  /** Sound effects by name (null: silent) and the voice (null: silent). */
  readonly sound: SpectacleProtocols.SoundPlayer | null
  readonly voice: VoiceCues.VoicePlayer | null
  /** The meadow's phrase when it's given (tests, `?sentence=`); null: the reading pool picks. */
  readonly phrase: PhraseChoice.PhraseChoice | null
}

// NOTE: Swift's `StoryFactory.make(setup)` (a switch on `Level.story`) is not a module here: each
// level carries its story factory as `Level.makeStory(setup)` (world/level.ts), and every level
// file builds its own story there, so an unknown story id cannot happen.
