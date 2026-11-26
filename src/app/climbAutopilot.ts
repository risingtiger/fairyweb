// Port of FairyWings/App/ClimbAutopilot.swift
import { clamp, f32, f32Add, f32Sub } from '../engine/core/math'
import * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import type * as Camera from '../engine/render/camera'
import * as ClimbCourse from '../game/climb/climbCourse'
import * as ClimbPilot from '../game/climb/climbPilot'
import * as Fallback from '../game/climb/fallback'
import * as Perch from '../game/climb/perch'
import * as PilotTarget from '../game/climb/pilotTarget'
import * as PipWings from '../game/climb/pipWings'
import * as ClimbReading from '../game/climbReading/climbReading'
import * as Controls from '../game/config/controls'
import * as Game from '../game/game'
import * as ClimbStory from '../game/quest/climbStory'
import * as Story from '../game/quest/story'
import * as SentenceSign from '../game/reading/sentenceSign'
import * as LevelExit from '../game/world/levelExit'
import * as AutoFiller from './autoFiller'
import * as AutoReader from './autoReader'
import type * as StoryAutopilot from './storyAutopilot'

/** Tunables. */
export const Tuning = {
  /** How long the game holds still at a beat with `beatPause`, seconds. */
  beatHold: 1.4,
  /** Stops it reads by hand (from the first); the grown-up skips the rest's reading. */
  readStops: 1,
  /** At a skipped stop the grown-up skips this long after the sentence starts going up, seconds. */
  skipAfter: 0.9,
  /** The fork (stop number, 1…4) where it lands on a wrong candidate once. */
  wrongPickStop: 1,
  /** Close enough to Pip's wings or the door to catch, sideways, world units. */
  catchNear: 60,
  /** The catch is tapped on and off this often, seconds. */
  catchEvery: 0.2,
  /** A beat for mid-climb once she stands on this placement (of section 1's path). */
  midClimbPerch: 3,
} as const

/**
 * Plays the whole tall tree by itself (launch with `?level=tree&autopilot`), with synthetic input
 * through the real controls, so it can be watched, screenshotted and measured:
 *
 * Pip's intro (or `skipTalk`) → hop up the tree with `ClimbPilot` (walking-fly speed, as a child who
 * doesn't hold "run") → at the first reading stop read the sentence by hand (tap each letter, "ok",
 * swipe each word, "ok"; `AutoReader`, or `AutoFiller` when the reading isn't the whole-sentence
 * way), at the others let the grown-up skip the reading → fly to the right candidate (once, at the
 * first fork, deliberately to a wrong one first: it crumbles and the fall-back floats her down) →
 * onto the golden flower, catch Pip's wings → the ceremony → onto the door's leaf, catch to open →
 * through, into the space between worlds.
 *
 * It logs a `[beat] <name>` line at each story beat; with `beatPause` the game holds still a moment
 * there so a screenshot catches it.
 */
export type ClimbAutopilot = {
  // Private.
  readonly beatPause: boolean
  pauseLeft: number
  readonly beats: Set<string>
  time: number
  readonly pilot: ClimbPilot.ClimbPilot
  readonly reader: AutoReader.AutoReader
  readonly filler: AutoFiller.AutoFiller
  /** The perch it's hopping to (kept while she's in the air), or null. */
  goal: Perch.Perch | null
  /** Stops whose reading the grown-up has skipped. */
  readonly skipped: Set<number>
  catchClock: number
  catchHeld: boolean
  /** Scratch: this step's hold, the pilot's target, the view. */
  readonly hold: ClimbPilot.PilotHold
  readonly target: PilotTarget.PilotTarget
  readonly view: Camera.CameraView
  /** The callbacks the reader and the filler call (made once). */
  readonly ok: () => void
  readonly beat: (name: string) => void
  /** The game being driven (for `ok` and `beat`). */
  game: Game.Game | null
  story: ClimbStory.ClimbStory | null
  record: StoryAutopilot.LevelAutopilot | null
}

/** The beat for landing on each reading stop (made once; stop 1's is "sentenceTossed"). */
const stopBeats = ['stop1', 'stop2', 'stop3', 'stop4', 'stop5']

/** Logs `[autopilot] on (the tall tree)` (with ` (pausing at beats)` when `beatPause`). Load time. */
export function create(beatPause: boolean): ClimbAutopilot {
  console.log(`[autopilot] on (the tall tree)${beatPause ? ' (pausing at beats)' : ''}`)
  const pilot: ClimbAutopilot = {
    beatPause, pauseLeft: 0, beats: new Set(), time: 0, pilot: ClimbPilot.create(), reader: AutoReader.create(),
    filler: AutoFiller.create(), goal: null, skipped: new Set(), catchClock: 0, catchHeld: false,
    hold: ClimbPilot.createPilotHold(), target: PilotTarget.create(0, 0, 0), view: { x: 0, y: 0, width: 0, height: 0 },
    ok: () => {
      if (pilot.story !== null) ClimbStory.grownUpOk(pilot.story)
    },
    beat: (name) => {
      if (pilot.game !== null) beat(pilot, name, pilot.game)
    },
    game: null, story: null, record: null,
  }
  return pilot
}

/** This autopilot as a `LevelAutopilot` (Swift's protocol conformance). Load time: it makes closures. */
export function levelAutopilot(autopilot: ClimbAutopilot): StoryAutopilot.LevelAutopilot {
  if (autopilot.record !== null) return autopilot.record
  autopilot.record = {
    holding: (dt) => holding(autopilot, dt),
    drive: (game, input, dt, now, out) => drive(autopilot, game, input, dt, now, out),
    beatsSeen: () => beatsSeen(autopilot),
    finished: () => finished(autopilot),
  }
  return autopilot.record
}

/** The beats seen so far. Read only (the autopilot's own set). */
export function beatsSeen(autopilot: ClimbAutopilot): ReadonlySet<string> {
  return autopilot.beats
}

/** The script has played to its end (the `done` beat). */
export function finished(autopilot: ClimbAutopilot): boolean {
  return autopilot.beats.has('done')
}

/** True (and counts down) while the game should hold still at a beat. (Swift `holding(dt:)`.) */
export function holding(autopilot: ClimbAutopilot, dt: number): boolean {
  if (!(autopilot.pauseLeft > 0)) return false
  autopilot.pauseLeft = f32Sub(autopilot.pauseLeft, dt)
  return true
}

/** Logs a beat the first time it's seen (event time) and, with `beatPause`, holds the game. */
function beat(autopilot: ClimbAutopilot, name: string, game: Game.Game): void {
  if (autopilot.beats.has(name)) return
  autopilot.beats.add(name)
  console.log(`[beat] ${name} t=${game.time.toFixed(2)} phase=${Story.phaseName(game.story)} `
    + `x=${game.player.x.toFixed(0)} y=${game.player.y.toFixed(0)}`)
  if (autopilot.beatPause) autopilot.pauseLeft = f32(Tuning.beatHold)
}

// MARK: Driving

/**
 * One step of driving: notes the beats, then holds the controls for this step through `input`
 * (scripted presses at `now`). Returns true and fills `out` when the reading finger points (reading
 * by hand), false when nothing points (Swift returns `PointerAim?`). Frame path.
 */
export function drive(
  autopilot: ClimbAutopilot,
  game: Game.Game,
  input: InputState.InputState,
  dt: number,
  now: number,
  out: Pointer.PointerAim,
): boolean {
  autopilot.time = f32Add(autopilot.time, dt)
  const story = ClimbStory.fromStory(game.story)
  if (story === null) {
    release(autopilot, input, now)
    return false
  }
  autopilot.game = game
  autopilot.story = story
  noteBeats(autopilot, game, story)
  let aimed = false
  let capture = false
  const hold = ClimbPilot.resetPilotHold(autopilot.hold)

  const p = game.player
  const course = story.course
  const reading = story.reading
  const stop = reading.activeStop
  const wings = course.wingsPerch
  if (stop !== null && ClimbReading.holding(reading)) {
    aimed = readOrSkip(autopilot, story, stop, dt, now, out)
  } else if (LevelExit.isShown(game.exit)) {
    capture = toDoor(autopilot, game, story, dt, hold)
  } else if (story.wingsCaught) {
    // The ceremony: hands off.
  } else if (wings !== null && Perch.arrived(wings) && course.standingOn === wings && p.grounded) {
    capture = catchWings(autopilot, story, dt, hold)
  } else if (Fallback.running(course.fallback)) {
    autopilot.goal = null // where she was going no longer counts
  } else if (!p.still && !p.levitating && !p.ignoresControls) {
    const target = nextGoal(autopilot, story)
    if (target !== null) {
      if (target !== autopilot.goal) ClimbPilot.reset(autopilot.pilot)
      autopilot.goal = target
    }
    const goal = autopilot.goal
    if (goal !== null && !Perch.gone(goal)) {
      ClimbPilot.hold(autopilot.pilot, p, PilotTarget.setPerch(autopilot.target, goal), game.terrain, hold)
    }
  }
  ClimbPilot.apply(autopilot.pilot, hold, input, now)
  if (capture !== autopilot.catchHeld) {
    InputState.set(input, Controls.Action.capture, capture, InputState.InputSource.script, 1, now)
    autopilot.catchHeld = capture
  }
  return aimed
}

/** Reading: by hand at the first stop(s), else the grown-up skips. True when the finger points. */
function readOrSkip(
  autopilot: ClimbAutopilot, story: ClimbStory.ClimbStory, stop: number, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  const reading = story.reading
  if (stop < Tuning.readStops) {
    if (ClimbReading.phase(reading) !== 'read') return false
    if (reading.turn.mode !== 'wholeSentence') {
      return AutoFiller.fill(autopilot.filler, reading.turn, dt, now, autopilot.ok, autopilot.beat, out)
    }
    return AutoReader.read(autopilot.reader, reading.reader, reading.sign, reading.stream, dt, now, autopilot.ok, autopilot.beat,
      out)
  }
  if (!autopilot.skipped.has(stop) && ClimbStory.canSkipReading(story) && story.phaseTime >= f32(Tuning.skipAfter)) {
    autopilot.skipped.add(stop)
    ClimbStory.skipReading(story)
    if (autopilot.game !== null) beat(autopilot, 'readingSkipped', autopilot.game)
  }
  return false
}

/** Lets go of everything. */
function release(autopilot: ClimbAutopilot, input: InputState.InputState, now: number): void {
  ClimbPilot.apply(autopilot.pilot, ClimbPilot.resetPilotHold(autopilot.hold), input, now)
  if (!autopilot.catchHeld) return
  InputState.set(input, Controls.Action.capture, false, InputState.InputSource.script, 1, now)
  autopilot.catchHeld = false
}

/** The next perch to hop to from where she stands (null: stay, e.g. waiting for the orb). */
function nextGoal(autopilot: ClimbAutopilot, story: ClimbStory.ClimbStory): Perch.Perch | null {
  const course = story.course
  const layout = story.layout
  const p = story.player
  if (!p.grounded) return autopilot.goal
  const wings = course.wingsPerch
  if (wings !== null && Perch.arrived(wings)) return wings
  const on = course.standingOn
  if (on === null) return ClimbCourse.perch(course, 0) // on the ground: the first perch
  const role = on.role
  switch (role.kind) {
    case 'path':
      return next(on, story)
    case 'stop':
      return atStop(story, on, role.stop)
    case 'candidate': {
      // A wrong one is about to crumble: stay (the fall-back takes her down).
      const n = role.stop
      if (!(n - 1 < layout.stops.length) || course.targets[n - 1] !== role.slot) return null
      const after = layout.stops[n - 1].perch + 1
      return after < layout.placements.length ? ClimbCourse.perch(course, after) : null
    }
    case 'wings':
    case 'exit':
      return null
  }
}

/** On reading stop `n`'s perch: once the candidates are in, the right one (a wrong one first, once). */
function atStop(story: ClimbStory.ClimbStory, on: Perch.Perch, n: number): Perch.Perch | null {
  if (n > 4) return null // the last stop: wait for the wings perch
  const course = story.course
  const candidates = course.candidates[n - 1]
  const target = course.targets[n - 1]
  if (candidates.length === 0 || target === null) return null
  // Wait for every candidate to come in, as a child would.
  if (story.reading.activeStop === n - 1 && ClimbReading.phase(story.reading) !== 'choose') return null
  if (n === Tuning.wrongPickStop && story.wrongPicks === 0) {
    // Once: the nearest wrong one (the middle slot sits right above the stop).
    const pick = nearestWrong(candidates, target, Perch.surfaceX(on))
    if (pick !== null) return pick
  }
  return candidates[target]
}

/** The candidate nearest `x` that isn't slot `target` and is still there. */
function nearestWrong(candidates: readonly Perch.Perch[], target: number, x: number): Perch.Perch | null {
  let pick: Perch.Perch | null = null
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i]
    if (i === target || Perch.gone(c)) continue
    if (pick === null || Math.abs(Perch.surfaceX(c) - x) < Math.abs(Perch.surfaceX(pick) - x)) pick = c
  }
  return pick
}

/** The single-path perch after `perch` (the next placement up). */
function next(perch: Perch.Perch, story: ClimbStory.ClimbStory): Perch.Perch | null {
  const course = story.course
  const count = story.layout.placements.length
  for (let k = 0; k < count; k++) {
    if (ClimbCourse.perch(course, k) === perch) return k + 1 < count ? ClimbCourse.perch(course, k + 1) : null
  }
  return null
}

/** On the golden flower: walk under Pip's wings and tap the catch. */
function catchWings(autopilot: ClimbAutopilot, story: ClimbStory.ClimbStory, dt: number, hold: ClimbPilot.PilotHold): boolean {
  const dx = story.pipWings.x - story.player.x
  if (Math.abs(dx) > Tuning.catchNear) {
    hold.axis = clamp(dx / 60, -1, 1)
    return false
  }
  return tapCatch(autopilot, dt)
}

/** The catch, tapped on and off every `catchEvery`. */
function tapCatch(autopilot: ClimbAutopilot, dt: number): boolean {
  autopilot.catchClock = f32Add(autopilot.catchClock, dt)
  return Math.trunc(f32(autopilot.catchClock / f32(Tuning.catchEvery))) % 2 === 0
}

/**
 * NOTE: departs from the Swift on purpose. iOS's `toDoor` only taps Catch once she stands on the
 * leaf; but off the leaf the pilot toggles jump every step to take off and drop, and the press
 * buffered just before touchdown makes her jump again as she lands, so she stands on the leaf for a
 * single step and hovers round the door for minutes (docs/reference/ios/README.md, "Build notes",
 * patch 1: the reference screenshots were captured with the fix). As there, Catch is tapped
 * whenever she is within this far of the door, sideways and up or down, in the air or not
 * (`LevelExit.tryOpen` takes a catch up to 140 above the leaf).
 */
const DOOR_NEAR_X = 200
const DOOR_NEAR_Y = 130

/** The door out: wait for its leaf to drift in, hop onto it, walk to the door and catch. */
function toDoor(
  autopilot: ClimbAutopilot, game: Game.Game, story: ClimbStory.ClimbStory, dt: number, hold: ClimbPilot.PilotHold,
): boolean {
  const exit = game.exit
  const p = game.player
  if (exit.state !== LevelExit.State.waiting) return false
  const atDoor = steerToDoor(autopilot, game, story, hold)
  const nearDoor = Math.abs(LevelExit.doorX(exit) - p.x) <= DOOR_NEAR_X && Math.abs(p.y - exit.island.surfaceY) <= DOOR_NEAR_Y
  return atDoor || nearDoor ? tapCatch(autopilot, dt) : false
}

/** Fills `hold` to get her onto the leaf and to the door; true once she stands at the door (Swift: catch). */
function steerToDoor(autopilot: ClimbAutopilot, game: Game.Game, story: ClimbStory.ClimbStory, hold: ClimbPilot.PilotHold): boolean {
  const exit = game.exit
  const p = game.player
  const island = exit.island
  if (LevelExit.standsOn(exit, p)) {
    const dx = island.x - p.x
    if (Math.abs(dx) > 40) {
      hold.axis = clamp(dx / 60, -1, 1)
      return false
    }
    return true
  }
  if (Fallback.running(story.course.fallback) || p.levitating || p.still) return false
  PilotTarget.set(autopilot.target, island.left, island.right, island.surfaceY)
  ClimbPilot.hold(autopilot.pilot, p, autopilot.target, game.terrain, hold)
  return false
}

// MARK: Beats

function noteBeats(autopilot: ClimbAutopilot, game: Game.Game, story: ClimbStory.ClimbStory): void {
  const course = story.course
  const p = game.player
  if (autopilot.time > f32(0.3)) beat(autopilot, 'start', game)
  if (story.phase === 'intro' && ClimbStory.pipSpeaking(story) && story.phaseTime > f32(1.2)) beat(autopilot, 'pipTalks', game)
  if (story.introDone && !p.grounded) beat(autopilot, 'setOff', game)
  const on = course.standingOn
  if (on !== null && p.grounded) {
    if (on === ClimbCourse.perch(course, Math.min(Tuning.midClimbPerch, story.layout.placements.length - 1))) {
      beat(autopilot, 'midClimb', game)
    }
    const role = on.role
    if (role.kind === 'stop' && role.stop > 1 && role.stop <= stopBeats.length) beat(autopilot, stopBeats[role.stop - 1], game)
    if (role.kind === 'wings') beat(autopilot, 'onWingsPerch', game)
  }
  noteReadingBeats(autopilot, game, story)
  if (story.wrongPicks > 0) beat(autopilot, 'wrongPick', game)
  const fallback = course.fallback
  if (fallback.phase === 'float' && fallback.phaseTime > f32(0.5)) {
    beat(autopilot, fallback.misses + fallback.breaks > 1 ? 'fallBackAgain' : 'fallBack', game)
  }
  if (story.phase === 'wings' && story.phaseTime > f32(0.6)) beat(autopilot, 'wingsPerch', game)
  if (story.wingsCaught) beat(autopilot, 'wingsCaught', game)
  const c = game.ceremony
  if (c.phase === 'awaken' && c.phaseTime > f32(1.6)) beat(autopilot, 'ceremonyAwaken', game)
  if (c.phase === 'lift' && c.phaseTime > f32(1.6)) beat(autopilot, 'ceremonyLift', game)
  if (story.pipWings.state === PipWings.State.keepsake) beat(autopilot, 'keepsake', game)
  noteDoorBeats(autopilot, game)
}

function noteReadingBeats(autopilot: ClimbAutopilot, game: Game.Game, story: ClimbStory.ClimbStory): void {
  const reading = story.reading
  const stop = reading.activeStop
  const phase = ClimbReading.phase(reading)
  if (stop === null || phase === null) return
  switch (phase) {
    case 'toss':
      if (stop === 0 && story.phaseTime > f32(0.55)) beat(autopilot, 'sentenceTossed', game)
      return
    case 'read':
      if (stop === 0 && SentenceSign.settled(reading.sign)) beat(autopilot, 'sentenceUp', game)
      return
    case 'choose':
      if (stop === 0) beat(autopilot, 'candidatesIn', game)
      return
    case 'resolve':
      beat(autopilot, 'rightPick', game)
      if (stop === 0 && reading.orb.mode === 'beckoning') beat(autopilot, 'colorOrb', game)
      return
    default:
      return
  }
}

function noteDoorBeats(autopilot: ClimbAutopilot, game: Game.Game): void {
  const exit = game.exit
  const view = Game.view(game, autopilot.view)
  if (exit.state === LevelExit.State.waiting && Math.abs(LevelExit.doorX(exit) - view.x) < 0.45 * view.width) {
    beat(autopilot, 'doorSeen', game)
  }
  if (LevelExit.isShown(exit) && LevelExit.standsOn(exit, game.player)) beat(autopilot, 'onDoorLeaf', game)
  if (exit.state === LevelExit.State.opening) beat(autopilot, 'doorOpening', game)
  if (exit.state === LevelExit.State.entering) beat(autopilot, 'walkingIn', game)
  if (exit.state === LevelExit.State.flash) beat(autopilot, 'flash', game)
  if (LevelExit.inBetween(exit)) {
    if (exit.stateTime > f32(2)) beat(autopilot, 'betweenWorlds', game)
    if (exit.stateTime > f32(4)) beat(autopilot, 'done', game)
  }
}
