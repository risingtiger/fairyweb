// Port of FairyWings/App/StoryAutopilot.swift
// `Autopilots`, declared in StoryAutopilot.swift, is its own module: app/autopilots.ts.
import { f32, f32Add, f32Sub } from '../engine/core/math'
import type * as Camera from '../engine/render/camera'
import * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import * as Span from '../engine/core/span'
import * as Terrain from '../engine/physics/terrain'
import * as Controls from '../game/config/controls'
import * as Game from '../game/game'
import * as ClueThing from '../game/reading/clueThing'
import * as ReadingQuest from '../game/quest/readingQuest'
import * as Story from '../game/quest/story'
import * as FloatingIsland from '../game/world/floatingIsland'
import * as LevelExit from '../game/world/levelExit'
import * as AutoFiller from './autoFiller'
import * as AutoReader from './autoReader'

/**
 * A script that plays one level's story by itself with synthetic input (`?autopilot`): the app
 * asks it every step for the actions to hold and the reading finger. Each story can have its
 * own (`Autopilots`); a level without one is played by hand. A record of functions: each
 * autopilot module's `levelAutopilot(pilot)` makes its own.
 */
export type LevelAutopilot = {
  /** True while the game should hold still (a beat pause with `?beatPause`); counts it down. */
  holding: (dt: number) => boolean
  /**
   * One step: holds this step's actions on `input` (source script) and fills `out` with the
   * reading aim, returning true; false when the finger is up (`out` untouched). Frame path.
   */
  drive: (game: Game.Game, input: InputState.InputState, dt: number, now: number, out: Pointer.PointerAim) => boolean
  /** The beats seen so far (each logged once as `[beat] <name>`). */
  beatsSeen: () => ReadonlySet<string>
  /**
   * The script has played to its end (the app may then move on to the next level).
   */
  finished: () => boolean
}

/** Tunables. */
export const Tuning = {
  /** How long the game holds still at a beat with `?beatPause`, seconds. */
  beatHold: 1.4,
  /** She stands this far before a clue thing to catch it, world units. */
  catchFrom: 140,
  /** Jumpable gaps: she takes off this far before the edge, running. */
  jumpBefore: 110,
  /**
   * Island gaps: she waits this far before the edge, and jumps while the island is fresh
   * at its near end.
   */
  islandWait: 110,
  islandFresh: 0.6,
  /** She lets the elf lead, staying this far behind him unless he waits for her. */
  followGap: 260,
} as const

/** Actions the script holds, as bit flags (Swift `Keys: OptionSet`, raw `UInt8`). */
export const Keys = { left: 1, right: 2, down: 4, jump: 8, run: 16, capture: 32 } as const

/**
 * Plays the whole meadow story by itself (`?autopilot`) with synthetic input, so it
 * can be watched, screenshotted and measured:
 *
 * walk to the elf → wait through the hello and her reply (or `?skipTalk`) → tap each letter and
 * say "ok", swipe each word and say "ok" → the party → follow the elf, jumping the gaps and riding the
 * islands → walk past the decoys, catch a wrong thing, then the right one → the ceremony → the
 * elf's line and her answer → they walk off together as the scene blurs out. (With the meadow's
 * door on, `ReadingQuest.Tuning.usesDoor`: fly twice while the elf follows → on to the floating
 * island, fly up onto it, open the door with a catch → through it, into the space between worlds.)
 *
 * It logs a `[beat] <name>` line at each story beat; with `?beatPause` the game also holds
 * still for a moment there so a screenshot catches it.
 */
export type StoryAutopilot = {
  // Private.
  readonly beatPause: boolean
  pauseLeft: number
  readonly beats: Set<string>
  held: number
  time: number
  // Reading (tap, ok, swipe, ok: `AutoReader`).
  readonly reading: AutoReader.AutoReader
  readonly filling: AutoFiller.AutoFiller
  // The course and the field.
  jumpLeft: number
  airKeys: number
  wrongCaught: boolean
  rightCaught: boolean
  catchClock: number
  catchJump: number
  flyOffSeen: number | null
  // Free play.
  flights: number
  flyStage: number
  flyClock: number
  // The door out.
  doorStage: number
  doorClock: number
  /** The game and quest of the step being driven, for the callbacks below (made once). */
  game: Game.Game | null
  quest: ReadingQuest.ReadingQuest | null
  readonly ok: () => void
  readonly beat: (name: string) => void
  readonly view: Camera.CameraView
  record: LevelAutopilot | null
}

/** The keys the script holds and the actions they are (Swift `pairs`). */
const pairs: readonly (readonly [number, Controls.Action])[] = [
  [Keys.left, Controls.Action.left], [Keys.right, Controls.Action.right], [Keys.down, Controls.Action.down],
  [Keys.jump, Controls.Action.jump], [Keys.run, Controls.Action.run], [Keys.capture, Controls.Action.capture],
]

/** Logs "[autopilot] on" (with " (pausing at beats)"). */
export function create(beatPause: boolean): StoryAutopilot {
  const pilot: StoryAutopilot = {
    beatPause, pauseLeft: 0, beats: new Set(), held: 0, time: 0, reading: AutoReader.create(),
    filling: AutoFiller.create(), jumpLeft: 0, airKeys: Keys.right | Keys.jump, wrongCaught: false, rightCaught: false,
    catchClock: 0, catchJump: 0, flyOffSeen: null, flights: 0, flyStage: 0, flyClock: 0, doorStage: 0, doorClock: 0,
    game: null, quest: null,
    ok: () => {
      if (pilot.quest !== null) ReadingQuest.grownUpOk(pilot.quest)
    },
    beat: (name) => {
      if (pilot.game !== null) beat(pilot, name, pilot.game)
    },
    view: { x: 0, y: 0, width: 0, height: 0 },
    record: null,
  }
  console.log(`[autopilot] on${beatPause ? ' (pausing at beats)' : ''}`)
  return pilot
}

/** True while the game should hold still (a beat pause); counts it down. */
export function holding(pilot: StoryAutopilot, dt: number): boolean {
  if (pilot.pauseLeft <= 0) return false
  pilot.pauseLeft = f32Sub(pilot.pauseLeft, dt)
  return true
}

/** Logs a beat the first time it's seen (event time) and, with `?beatPause`, holds the game. */
function beat(pilot: StoryAutopilot, name: string, game: Game.Game): void {
  if (pilot.beats.has(name)) return
  pilot.beats.add(name)
  console.log(`[beat] ${name} t=${game.time.toFixed(2)} phase=${Story.phaseName(game.story)} x=${game.player.x.toFixed(0)}`)
  if (pilot.beatPause) pilot.pauseLeft = f32(Tuning.beatHold)
}

/**
 * One step: holds this step's actions and fills `out` with the reading aim (returns false when
 * the finger is up). It only knows the meadow's story (`game.readingQuest`); given any other it
 * holds nothing. Frame path.
 */
export function drive(
  pilot: StoryAutopilot, game: Game.Game, input: InputState.InputState, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  pilot.time = f32Add(pilot.time, dt)
  const q = game.readingQuest
  if (q === null) {
    hold(pilot, 0, input, now)
    return false
  }
  pilot.game = game
  pilot.quest = q
  let keys = 0
  let aimed = false

  if (pilot.flyOffSeen === null && game.charms.length > 0 && game.charms[0]!.flying) pilot.flyOffSeen = pilot.time
  if (pilot.flyOffSeen !== null && f32Sub(pilot.time, pilot.flyOffSeen) > f32(0.7)) beat(pilot, 'wingsFlyOff', game)

  switch (q.phase) {
    case 'greet':
      if (pilot.time > f32(0.3)) beat(pilot, 'start', game)
      if (pilot.time > f32(1.2) && game.player.x < game.elf.x - 190) keys = Keys.right
      break
    case 'hello':
      if (q.phaseTime > f32(0.6)) beat(pilot, 'elfHello', game)
      break
    case 'reply':
      if (q.phaseTime > f32(0.6)) beat(pilot, 'crystalReply', game)
      break
    case 'toss':
      if (q.phaseTime > f32(0.55)) beat(pilot, 'sentenceTossed', game)
      break
    case 'read':
      if (ReadingQuest.stars(q) >= 1) beat(pilot, 'starEarned', game)
      aimed = read(pilot, q, dt, now, out)
      break
    case 'wordCheer':
      break
    case 'party':
      if (q.phaseTime > f32(1.0)) beat(pilot, 'party', game)
      break
    case 'lead':
    case 'seek':
      if (q.phase === 'lead' && q.phaseTime > f32(1.2)) beat(pilot, 'elfLeading', game)
      keys = travel(pilot, game, q, dt)
      break
    case 'opening':
      if (q.phaseTime > f32(0.5)) beat(pilot, 'rightCatch', game)
      break
    case 'wings': {
      const c = game.ceremony
      if (q.phaseTime > f32(0.3)) beat(pilot, 'wingsEmerge', game)
      if (c.phase === 'awaken' && c.phaseTime > f32(1.6)) beat(pilot, 'ceremonyAwaken', game)
      if (c.phase === 'lift' && c.phaseTime > f32(1.6)) beat(pilot, 'ceremonyLift', game)
      break
    }
    case 'wingsTalk':
      if (q.phaseTime > f32(0.8)) beat(pilot, 'wingsWorn', game)
      break
    case 'wingsReply':
      if (q.phaseTime > f32(0.6)) beat(pilot, 'crystalWingsReply', game)
      break
    case 'walkOff':
      if (q.phaseTime > 1) beat(pilot, 'walkingOff', game)
      if (q.ending > 0.5) beat(pilot, 'blurring', game)
      if (q.ending >= 1) beat(pilot, 'done', game)
      break
    case 'free':
      keys = fly(pilot, game, dt)
      break
    case 'farewell':
      keys = toDoor(pilot, game, dt)
      break
  }
  hold(pilot, keys, input, now)
  return aimed
}

/** Presses and lets go of the script's actions that changed since the last step. */
function hold(pilot: StoryAutopilot, keys: number, input: InputState.InputState, now: number): void {
  for (let i = 0; i < pairs.length; i++) {
    const k = pairs[i]![0]
    const on = (keys & k) !== 0
    if (((pilot.held & k) !== 0) !== on) InputState.set(input, pairs[i]![1], on, InputState.InputSource.script, 1, now)
  }
  pilot.held = keys
}

// Reading

function read(pilot: StoryAutopilot, q: ReadingQuest.ReadingQuest, dt: number, now: number, out: Pointer.PointerAim): boolean {
  if (q.turn.mode !== 'wholeSentence') return AutoFiller.fill(pilot.filling, q.turn, dt, now, pilot.ok, pilot.beat, out)
  return AutoReader.read(pilot.reading, ReadingQuest.reader(q), ReadingQuest.sign(q), ReadingQuest.stream(q), dt, now,
    pilot.ok, pilot.beat, out)
}

// Following the elf over the course, then the field

function travel(pilot: StoryAutopilot, game: Game.Game, q: ReadingQuest.ReadingQuest, dt: number): number {
  const p = game.player
  const course = game.course
  const elf = game.elf

  // Riding an island: stay in its middle; walk off once it rests at the far end.
  const k = p.supportPlatform
  if (p.grounded && k !== null && k < course.islands.length) {
    const island = course.islands[k]!
    if (!FloatingIsland.isRestingAtStart(island) && !FloatingIsland.isRestingAtEnd(island)) beat(pilot, 'islandRide', game)
    if (FloatingIsland.isRestingAtEnd(island)) return Keys.right
    const dx = island.x - p.x
    return dx > 30 ? Keys.right : dx < -30 ? Keys.left : 0
  }
  if (pilot.jumpLeft > 0) {
    pilot.jumpLeft = f32Sub(pilot.jumpLeft, dt)
    return pilot.airKeys
  }
  if (!p.grounded) {
    const g = Terrain.gapAt(course.terrain, p.x)
    if (g !== null && Span.width(course.gaps[g]!) < 400) beat(pilot, 'gapJump', game)
    return pilot.airKeys
  }

  const gi = nextGap(course.gaps, p.x)
  if (gi < 0) return field(pilot, game, q, dt)
  const gap = course.gaps[gi]!
  // Let him lead: stay behind him unless he's waiting (or fetching) for her.
  const waiting = elf.leadState !== 'run'
  if (q.phase === 'lead' && !waiting && p.x > elf.x - Tuning.followGap && p.x < gap.left - 300) return 0
  const island = islandFor(course.islands, gi)
  if (island !== null) {
    if (p.x < gap.left - Tuning.islandWait - 40) return Keys.right
    if (FloatingIsland.isRestingAtStart(island) && FloatingIsland.phaseTime(island) < f32(Tuning.islandFresh)) {
      pilot.jumpLeft = f32(0.3)
      pilot.airKeys = Keys.right | Keys.jump
      return pilot.airKeys
    }
    return 0
  }
  if (p.x > gap.left - Tuning.jumpBefore) {
    pilot.jumpLeft = f32(0.25)
    pilot.airKeys = Keys.right | Keys.run | Keys.jump
    return pilot.airKeys
  }
  return Keys.right | Keys.run
}

/** The first gap whose right edge is ahead of x (−1: none). */
function nextGap(gaps: readonly Span.Span[], x: number): number {
  for (let i = 0; i < gaps.length; i++) if (gaps[i]!.right > x + 1) return i
  return -1
}

/** The island that ferries her over gap `gi`, if any. */
function islandFor(islands: readonly FloatingIsland.FloatingIsland[], gi: number): FloatingIsland.FloatingIsland | null {
  for (let i = 0; i < islands.length; i++) if (islands[i]!.seed === gi) return islands[i]!
  return null
}

/** The first decoy still in play ahead of x. */
function decoyAhead(things: readonly ClueThing.ClueThing[], x: number): ClueThing.ClueThing | null {
  for (let i = 0; i < things.length; i++) {
    const t = things[i]!
    if (!t.isTarget && t.isActive && t.x > x) return t
  }
  return null
}

function field(pilot: StoryAutopilot, game: Game.Game, q: ReadingQuest.ReadingQuest, dt: number): number {
  const p = game.player
  const f = q.field
  const target = f.target
  if (!f.started || target === null) return Keys.right
  if (f.things.length > 0 && p.x > f.things[0]!.x - 900) beat(pilot, 'decoys', game)
  pilot.catchClock = f32Add(pilot.catchClock, dt)
  if (pilot.catchJump > 0) {
    pilot.catchJump = f32Sub(pilot.catchJump, dt)
    return pilot.catchJump < f32(0.12) ? Keys.capture : Keys.jump
  }
  if (!pilot.wrongCaught) {
    const decoy = decoyAhead(f.things, p.x)
    if (decoy === null) {
      pilot.wrongCaught = true
      return 0
    }
    if (p.x < decoy.x - Tuning.catchFrom - 20) return p.x < decoy.x - 700 ? Keys.right | Keys.run : Keys.right
    pilot.wrongCaught = true
    pilot.catchClock = 0
    return Keys.capture
  }
  if (pilot.catchClock < f32(0.4)) {
    if (pilot.catchClock > f32(0.15)) beat(pilot, 'wrongCatch', game)
    return 0
  }
  // Let the knock and the dizzy stars pass.
  if (pilot.catchClock < f32(2.2) || !p.grounded || p.state === 'hurt') return 0
  // NOTE: as in the Swift, a right catch that misses (a "high" thing the jump and catch don't reach)
  // leaves the script holding nothing from here on: the end-to-end harness's per-level timeout
  // catches it.
  if (pilot.rightCaught) return 0
  if (p.x < target.x - Tuning.catchFrom - 20) return p.x < target.x - 700 ? Keys.right | Keys.run : Keys.right
  if (p.x > target.x - Tuning.catchFrom + 60) return Keys.left
  pilot.rightCaught = true
  const look = ClueThing.look(target)
  if (look !== null && look.high) {
    pilot.catchJump = f32(0.45)
    return Keys.jump
  }
  return Keys.capture
}

// Free play: fly

function fly(pilot: StoryAutopilot, game: Game.Game, dt: number): number {
  const p = game.player
  pilot.flyClock = f32Add(pilot.flyClock, dt)
  switch (pilot.flyStage) {
    case 0: // a moment on the grass
      if (pilot.flyClock > f32(0.6)) flyStage(pilot, 1)
      return 0
    case 1: // jump…
      if (pilot.flyClock > f32(0.2)) flyStage(pilot, 2)
      return Keys.jump
    case 2: // …let go…
      if (pilot.flyClock > f32(0.08)) flyStage(pilot, 3)
      return Keys.right
    case 3: // …and again in the air, holding it: fly, climbing
      if (p.flying && pilot.flyClock > f32(0.9)) beat(pilot, pilot.flights === 0 ? 'flying' : 'flyingAgain', game)
      if (pilot.flyClock > f32(1.6)) flyStage(pilot, 4)
      return Keys.right | Keys.jump
    case 4: // keep holding until the wings tire, then she drops and lands
      if (p.grounded) flyStage(pilot, 5)
      return p.flying ? Keys.right | Keys.jump : Keys.right
    case 5: // on the grass: the elf catches up
      if (pilot.flyClock > f32(1.4)) beat(pilot, pilot.flights === 0 ? 'elfFollowing' : 'elfFollowingAgain', game)
      if (pilot.flyClock > f32(1.8)) {
        pilot.flights += 1
        flyStage(pilot, pilot.flights < 2 ? 0 : 6)
      }
      return 0
    default:
      return toDoor(pilot, game, dt)
  }
}

function flyStage(pilot: StoryAutopilot, stage: number): void {
  pilot.flyStage = stage
  pilot.flyClock = 0
}

// The door out

/**
 * On to the floating island: wait under the middle of its sway until it comes over, jump, fly
 * up above it, drop onto it, walk to the door and catch; then watch her go through.
 */
function toDoor(pilot: StoryAutopilot, game: Game.Game, dt: number): number {
  const p = game.player
  const exit = game.exit
  const island = exit.island
  pilot.doorClock = f32Add(pilot.doorClock, dt)
  if (LevelExit.isOpen(exit)) {
    watchDoor(pilot, game)
    return 0
  }
  const view = Game.view(game, pilot.view)
  if (LevelExit.isShown(exit) && Math.abs(island.x - view.x) < 0.45 * view.width) beat(pilot, 'doorSeen', game)
  const dx = island.x - p.x
  if (LevelExit.standsOn(exit, p)) {
    beat(pilot, 'onIsland', game)
    pilot.doorStage = 0
    if (Math.abs(dx) > 40) return dx > 0 ? Keys.right : Keys.left
    return Math.trunc(f32(pilot.doorClock / f32(0.2))) % 2 === 0 ? Keys.capture : 0
  }
  const steer = dx > 30 ? Keys.right : dx < -30 ? Keys.left : 0
  switch (pilot.doorStage) {
    case 0: // on the grass: under the middle of its sway, then jump as it comes over
      if (!p.grounded) return steer
      if (Math.abs(island.middle - p.x) > 80) return island.middle > p.x ? Keys.right | Keys.run : Keys.left
      if (Math.abs(dx) < 240) {
        doorStage(pilot, 1)
        return Keys.jump
      }
      return 0
    case 1: // jump…
      if (pilot.doorClock > f32(0.2)) doorStage(pilot, 2)
      return steer | Keys.jump
    case 2: // …let go…
      if (pilot.doorClock > f32(0.08)) doorStage(pilot, 3)
      return steer
    case 3: // …and fly up above it
      if (p.grounded) {
        pilot.doorStage = 0
        return 0
      }
      if (p.y < island.surfaceY - 80) pilot.doorStage = 4
      return steer | Keys.jump
    default: // still holding jump, steer over it; then let go and drop onto it
      if (p.grounded) {
        pilot.doorStage = 0
        return 0
      }
      return Math.abs(dx) < 120 ? steer : steer | Keys.jump
  }
}

function doorStage(pilot: StoryAutopilot, stage: number): void {
  pilot.doorStage = stage
  pilot.doorClock = 0
}

/** The door is open: the beats as she goes through, into the space between worlds. */
function watchDoor(pilot: StoryAutopilot, game: Game.Game): void {
  const exit = game.exit
  if (exit.state === LevelExit.State.opening) beat(pilot, 'doorOpening', game)
  if (exit.state === LevelExit.State.entering) beat(pilot, 'walkingIn', game)
  if (exit.state === LevelExit.State.flash) beat(pilot, 'flash', game)
  if (!LevelExit.inBetween(exit)) return
  if (exit.stateTime > 2) beat(pilot, 'betweenWorlds', game)
  if (exit.stateTime > 4) beat(pilot, 'done', game)
}

/** The beats seen so far. */
export function beatsSeen(pilot: StoryAutopilot): ReadonlySet<string> {
  return pilot.beats
}

/** The script has played to its end (the "done" beat). */
export function finished(pilot: StoryAutopilot): boolean {
  return pilot.beats.has('done')
}

/** The script as a `LevelAutopilot` (the conformance). Load time. */
export function levelAutopilot(pilot: StoryAutopilot): LevelAutopilot {
  if (pilot.record !== null) return pilot.record
  pilot.record = {
    holding: (dt) => holding(pilot, dt),
    drive: (game, input, dt, now, out) => drive(pilot, game, input, dt, now, out),
    beatsSeen: () => beatsSeen(pilot),
    finished: () => finished(pilot),
  }
  return pilot.record
}
