// Port of FairyWings/App/CloudsAutopilot.swift
import { f32, f32Add, f32Sub, lerp, sat, smooth, type Vec2 } from '../engine/core/math'
import * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import * as CloudsStory from '../game/clouds/cloudsStory'
import * as CloudCourse from '../game/clouds/cloudCourse'
import * as Dragon from '../game/clouds/dragon'
import * as Controls from '../game/config/controls'
import type * as Game from '../game/game'
import * as Story from '../game/quest/story'
import * as GapSentence from '../game/reading/gapSentence'
import * as PhonicsChallenge from '../game/reading/phonicsChallenge'
import * as AutoReader from './autoReader'
import type * as StoryAutopilot from './storyAutopilot'

/** Tunables. */
export const Tuning = {
  beatHold: 1.4,
  /** It waits this long on each cloud before jumping for the next, seconds. */
  waitOnCloud: 0.35,
  /** The grown-up confirms this long after a sound is picked, seconds. */
  okAfter: 0.7,
  /** A piece is dragged from the tray to its gap over this long, then let go this long later, seconds. */
  dragFor: 0.7,
  releaseAfter: 0.15,
  /** The cloud (path index) it pushes the wrong way from on purpose, once. */
  missOn: 2,
  /** Challenges read by hand (the rest the grown-up skips). */
  readByHand: 1,
} as const

/**
 * Plays the clouds by itself (`?level=clouds&autopilot`), and Twinkle's castle after them
 * (`?level=castle`), with synthetic input through the real controls, so it can be watched,
 * screenshotted and measured:
 *
 * they fly in → she and Pip say their lines → hop from stepping cloud to stepping cloud (the stick
 * pushed the way the next one lies — up, up-left or up-right — and jump) → once, deliberately push
 * the wrong way (she misses, and the dandelion carries her back) → at the first reading challenge
 * tap each piece as it comes and the grown-up says "ok" (letting every third go by, so it comes
 * round again), then fill the sentence in (dragging one wrong piece to the gap first, then the
 * right ones), the grown-up says "ok" to the whole sentence, and of the three clouds that drop in
 * fly first to a wrong one (it dissipates and the dandelion brings her back), then to the right
 * one; at the rest the grown-up skips the reading and it flies straight to the right one → the
 * wings fill, drift down and are given → the stick up sends them away to the castle and it all
 * fades out to white → done. At the castle (it leaves her where she starts): meet Twinkle, land on
 * her balcony, the dragon comes, they fly at it → done.
 *
 * It logs a `[beat] <name>` line at each story beat; with `beatPause` the game holds still a
 * moment there so a screenshot catches it.
 */
export type CloudsAutopilot = {
  beatPause: boolean
  /** Swift `Float` clocks: the beat pause, the script's, on the cloud, a sound picked, a gap's wait. */
  pauseLeft: number
  beats: Set<string>
  time: number
  jumpHeld: boolean
  groundTime: number
  pickedFor: number
  tapCount: number
  pressAt: number
  missed: boolean
  skippedRound: number
  skippedFill: number
  triedWrong: boolean
  fillTapFor: number
  /** Dragging a piece: from, to, for how long so far (valid while `dragging`; Swift's optional tuple). */
  dragging: boolean
  dragFrom: Vec2
  dragTo: Vec2
  dragTime: number
  reader: AutoReader.AutoReader
  /** The game and story this step (for the reader's `ok` and `beat`, made once). */
  game: Game.Game | null
  story: CloudsStory.CloudsStory | null
  ok: () => void
  beatFn: (name: string) => void
  record: StoryAutopilot.LevelAutopilot | null
}

/** Logs `[autopilot] on (the clouds)`. Load time. */
export function create(beatPause: boolean): CloudsAutopilot {
  const ap: CloudsAutopilot = {
    beatPause, pauseLeft: 0, beats: new Set(), time: 0, jumpHeld: false, groundTime: 0, pickedFor: 0, tapCount: 0, pressAt: 0,
    missed: false, skippedRound: -1, skippedFill: -1, triedWrong: false, fillTapFor: 0, dragging: false,
    dragFrom: { x: 0, y: 0 }, dragTo: { x: 0, y: 0 }, dragTime: 0, reader: AutoReader.create(), game: null, story: null,
    ok: () => {
      if (ap.story !== null) CloudsStory.grownUpOk(ap.story)
    },
    beatFn: (name) => {
      if (ap.game !== null) beat(ap, name, ap.game)
    },
    record: null,
  }
  console.log(`[autopilot] on (the clouds)${beatPause ? ' (pausing at beats)' : ''}`)
  return ap
}

/** The beats seen so far (each logged once as `[beat] <name>`). */
export function beatsSeen(ap: CloudsAutopilot): ReadonlySet<string> {
  return ap.beats
}

/** The script has played to its end (`done` seen). */
export function finished(ap: CloudsAutopilot): boolean {
  return ap.beats.has('done')
}

/** True while the game should hold still (a beat pause); counts it down. */
export function holding(ap: CloudsAutopilot, dt: number): boolean {
  if (!(ap.pauseLeft > 0)) return false
  ap.pauseLeft = f32Sub(ap.pauseLeft, dt)
  return true
}

function beat(ap: CloudsAutopilot, name: string, game: Game.Game): void {
  if (ap.beats.has(name)) return
  ap.beats.add(name)
  console.log(`[beat] ${name} t=${game.time.toFixed(2)} phase=${Story.phaseName(game.story)} x=${game.player.x.toFixed(0)} ` +
    `y=${game.player.y.toFixed(0)}`)
  if (ap.beatPause) ap.pauseLeft = f32(Tuning.beatHold)
}

/** This step's stick and buttons (written by the phase's script, held on the input at the end). */
type Keys = { axis: number; jump: boolean; forward: boolean; aimed: boolean }
const keys: Keys = { axis: 0, jump: false, forward: false, aimed: false }
const spot = { x: 0, y: 0 }
const spot2 = { x: 0, y: 0 }

/** Every 5 s of the script, a line of where things are. */
function logStatus(ap: CloudsAutopilot, game: Game.Game, story: CloudsStory.CloudsStory): void {
  const p = game.player
  console.log(`[clouds] t=${ap.time.toFixed(0)} phase=${Story.phaseName(game.story)} row=${story.row} cloud=${story.lastCloud} ` +
    `flight=${story.flight} rescue=${story.rescue} grounded=${p.grounded ? 1 : 0} lev=${p.levitating ? 1 : 0} ` +
    `x=${p.x.toFixed(0)} y=${p.y.toFixed(0)} depth=${story.depth.toFixed(2)} cam=${story.camera.depth.toFixed(2)} ` +
    `pip=${story.pip.at}/${story.pip.depth.toFixed(2)}`)
}

/**
 * One step: holds this step's actions on `input` (source `script`) and fills `out` with the
 * reading aim, returning true (false: the finger is up). Swift's `drive(…) -> PointerAim?`. Frame path.
 */
export function drive(
  ap: CloudsAutopilot, game: Game.Game, input: InputState.InputState, dt: number, now: number,
  out: Pointer.PointerAim,
): boolean {
  const before = ap.time
  ap.time = f32Add(ap.time, dt)
  const story = CloudsStory.fromStory(game.story)
  if (story === null) {
    beat(ap, 'done', game)
    return false
  }
  ap.game = game
  ap.story = story
  if (Math.trunc(ap.time / 5) !== Math.trunc(before / 5)) logStatus(ap, game, story)
  keys.axis = 0
  keys.jump = false
  keys.forward = false
  keys.aimed = false
  if (!script(ap, game, story, dt, now, out)) return false
  if (keys.jump !== ap.jumpHeld) ap.jumpHeld = keys.jump
  const S = InputState.InputSource.script
  InputState.set(input, Controls.Action.right, keys.axis > 0, S, 1, now)
  InputState.set(input, Controls.Action.left, keys.axis < 0, S, 1, now)
  InputState.set(input, Controls.Action.jump, keys.jump, S, 1, now)
  InputState.set(input, Controls.Action.forward, keys.forward || story.flight !== 'none', S, 1, now)
  return keys.aimed
}

/** Fills `out` with a press at (x, y) begun at (pressX, pressY) at `pressedAt`. */
function aimAt(out: Pointer.PointerAim, x: number, y: number, pressX: number, pressY: number, pressedAt: number): void {
  out.x = x
  out.y = y
  out.pressX = pressX
  out.pressY = pressY
  out.pressed = true
  out.pressedAt = pressedAt
  keys.aimed = true
}

/** The phase's script; false when the step ends at once (Swift's early `return nil`, holding nothing). */
function script(
  ap: CloudsAutopilot, game: Game.Game, story: CloudsStory.CloudsStory, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  switch (story.phase) {
    case 'arrive': beat(ap, 'arrive', game); return true
    case 'intro': beat(ap, 'intro', game); return true
    case 'play': play(ap, game, story, dt); return true
    case 'ready': beat(ap, 'ready', game); return true
    case 'read':
      if (story.turn.mode === 'wholeSentence') {
        readWhole(ap, game, story, dt, now, out)
        return true
      }
      return readPieces(ap, game, story, dt, now, out)
    case 'fill': fill(ap, game, story, dt, now, out); return true
    case 'choose': choose(ap, game, story, dt); return true
    case 'deliver': beat(ap, 'deliver', game); return true
    case 'gift': beat(ap, 'gift', game); return true
    case 'wings': beat(ap, 'wings', game); return true
    case 'celebrate':
      beat(ap, 'celebrate', game)
      // The party, then the stick up: off to the castle.
      keys.forward = story.phaseTime > f32(CloudsStory.Tuning.celebrateFor + 1)
      return true
    case 'away':
      beat(ap, 'away', game)
      if (CloudsStory.whiteout(story) > 0.5) beat(ap, 'whiteout', game)
      return true
    case 'over':
      beat(ap, 'over', game)
      if (story.phaseTime > f32(0.5)) beat(ap, 'done', game)
      return true
    default:
      castle(ap, game, story)
      return true
  }
}

function castle(ap: CloudsAutopilot, game: Game.Game, story: CloudsStory.CloudsStory): void {
  switch (story.phase) {
    case 'castle':
      beat(ap, 'castle', game)
      if (story.castle.whiteout < 0.05) beat(ap, 'castleClear', game)
      return
    case 'meet': beat(ap, 'meet', game); return
    case 'talk': beat(ap, 'talk', game); return
    case 'land':
      beat(ap, 'land', game)
      if (game.player.grounded) beat(ap, 'landed', game)
      return
    case 'dragon':
      beat(ap, 'dragon', game)
      if (Dragon.arrived(story.castle.dragon)) beat(ap, 'dragonHovers', game)
      if (Dragon.roaring(story.castle.dragon)) beat(ap, 'roar', game)
      return
    case 'charge':
      beat(ap, 'charge', game)
      if (CloudsStory.whiteout(story) > 0.5) beat(ap, 'fading', game)
      return
    case 'end':
      beat(ap, 'end', game)
      if (story.phaseTime > 1) beat(ap, 'done', game)
      return
    default:
      return
  }
}

/** Hop from cloud to cloud: on a cloud a moment's pause, then the stick the way the next one lies (once, the wrong way) and a fresh jump. */
function play(ap: CloudsAutopilot, game: Game.Game, story: CloudsStory.CloudsStory, dt: number): void {
  beat(ap, 'play', game)
  if (story.row >= 1) beat(ap, 'row1', game)
  if (story.rescue !== 'none') beat(ap, 'rescued', game)
  if (story.rescue === 'tumbling' || story.rescue === 'carried') {
    ap.missed = true
    return
  }
  const next = CloudCourse.next(story.course, story.lastCloud)
  if (story.flight !== 'none' || !game.player.grounded || next === null) {
    ap.groundTime = 0
    return
  }
  ap.groundTime = f32Add(ap.groundTime, dt)
  let lean = next.lean
  if (!ap.missed && story.lastCloud === Tuning.missOn) lean = lean === 0 ? 1 : 0
  if (ap.groundTime > f32(Tuning.waitOnCloud)) {
    keys.forward = true
    keys.axis = lean
    keys.jump = fract32(f32(ap.groundTime * 2)) < 0.5
  }
}

/** Swift's `fract` of a `Float`. */
function fract32(x: number): number {
  return f32(x - Math.floor(x))
}

/** The grown-up picked the whole sentence: read it as the meadow's autopilot does. */
function readWhole(
  ap: CloudsAutopilot, game: Game.Game, story: CloudsStory.CloudsStory, dt: number, now: number, out: Pointer.PointerAim,
): void {
  beat(ap, 'read', game)
  const turn = story.turn
  if (turn.phase !== 'read') return
  if (AutoReader.read(ap.reader, turn.reader, turn.sign, turn.stream, dt, now, ap.ok, ap.beatFn, out)) keys.aimed = true
}

/** The pieces fly at her: tap each (letting every third go by), the grown-up's ok; the rounds after the first are skipped. */
function readPieces(
  ap: CloudsAutopilot, game: Game.Game, story: CloudsStory.CloudsStory, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  beat(ap, 'read', game)
  const ch = CloudsStory.challenge(story)
  if (ap.tapCount === 0) beat(ap, 'firstSound', game)
  if (ap.skippedRound !== story.roundsDone && story.roundsDone >= Tuning.readByHand && PhonicsChallenge.running(ch)) {
    ap.skippedRound = story.roundsDone
    CloudsStory.skipReading(story)
    beat(ap, 'skipped', game)
  }
  if (PhonicsChallenge.hasPicked(ch)) {
    if (ap.pickedFor > f32(0.3)) beat(ap, 'picked', game)
    ap.pickedFor = f32Add(ap.pickedFor, dt)
    if (ap.pickedFor >= f32(Tuning.okAfter)) {
      CloudsStory.grownUpOk(story)
      ap.pickedFor = 0
      beat(ap, 'collected', game)
    }
    return true
  }
  if (!PhonicsChallenge.tapCandidate(ch, spot)) return true
  if (ap.tapCount === 2 && !ap.beats.has('sound')) {
    beat(ap, 'sound', game)
    return false
  }
  ap.pickedFor = 0
  ap.tapCount += 1
  if (ap.tapCount % 3 !== 0) {
    ap.pressAt = now
    aimAt(out, spot.x, spot.y, spot.x, spot.y, now)
  }
  return true
}

/** The sentence with its gaps: one wrong piece dragged first, then the right ones; then the ok for the whole sentence. */
function fill(
  ap: CloudsAutopilot, game: Game.Game, story: CloudsStory.CloudsStory, dt: number, now: number, out: Pointer.PointerAim,
): void {
  beat(ap, 'fill', game)
  const gaps = CloudsStory.gaps(story)
  if (gaps.phase === 'filling') beat(ap, 'sentenceUp', game)
  if (gaps.phase === 'cheering') beat(ap, 'sentenceWhole', game)
  if (ap.skippedFill !== story.roundsDone && story.roundsDone >= Tuning.readByHand && CloudsStory.canSkipReading(story)) {
    ap.skippedFill = story.roundsDone
    CloudsStory.skipReading(story)
    return
  }
  if (gaps.phase === 'reading') {
    beat(ap, 'sentenceFilled', game)
    ap.fillTapFor = f32Add(ap.fillTapFor, dt)
    if (ap.fillTapFor >= f32(Tuning.okAfter)) {
      CloudsStory.grownUpOk(story)
      ap.fillTapFor = 0
      beat(ap, 'sentenceRead', game)
    }
    return
  }
  if (gaps.phase !== 'filling') return
  if (ap.dragging) {
    // Dragging: the finger glides up to the gap, waits a moment and lets go.
    ap.dragTime = f32Add(ap.dragTime, dt)
    const t = ap.dragTime
    if (t < f32(f32(Tuning.dragFor) + f32(Tuning.releaseAfter))) {
      const k = smooth(sat(t / Tuning.dragFor))
      aimAt(out, lerp(ap.dragFrom.x, ap.dragTo.x, k), lerp(ap.dragFrom.y, ap.dragTo.y, k), ap.dragFrom.x, ap.dragFrom.y, ap.pressAt)
    } else {
      ap.dragging = false
      ap.fillTapFor = 0
      beat(ap, ap.triedWrong && gaps.filled === 0 ? 'wrongPiece' : 'gapFilled', game)
    }
    return
  }
  ap.fillTapFor = f32Add(ap.fillTapFor, dt)
  if (!(ap.fillTapFor > f32(0.6) && GapSentence.trayReady(gaps) && GapSentence.dropPoint(gaps, spot2))) return
  // Once, a piece that doesn't go there (it shakes and flies back); then the right one.
  const wrong = !ap.triedWrong && GapSentence.wrongTile(gaps, spot)
  if (!wrong && !GapSentence.rightTile(gaps, spot)) return
  if (wrong) ap.triedWrong = true
  ap.pressAt = now
  ap.dragging = true
  ap.dragFrom.x = spot.x
  ap.dragFrom.y = spot.y
  ap.dragTo.x = spot2.x
  ap.dragTo.y = spot2.y
  ap.dragTime = 0
  aimAt(out, spot.x, spot.y, spot.x, spot.y, now)
}

/** The three clouds: once (at the first challenge) a wrong one, then the right one. */
function choose(ap: CloudsAutopilot, game: Game.Game, story: CloudsStory.CloudsStory, dt: number): void {
  beat(ap, 'choose', game)
  if (CloudsStory.canChoose(story)) beat(ap, 'cloudsDown', game)
  if (story.rescue !== 'none') beat(ap, 'wrongCloud', game)
  if (!CloudsStory.canChoose(story) || story.flight !== 'none' || !(story.rescue === 'none' || story.rescue === 'floatingOff') ||
    !game.player.grounded) {
    ap.groundTime = 0
    return
  }
  ap.groundTime = f32Add(ap.groundTime, dt)
  let slot = CloudsStory.rightSlot(story)
  if (story.wrongChoices === 0 && story.roundsDone < Tuning.readByHand) slot = (slot + 1) % 3
  if (ap.groundTime > f32(f32(Tuning.waitOnCloud) + f32(0.4))) {
    keys.forward = true
    keys.axis = slot - 1
    keys.jump = fract32(f32(ap.groundTime * 2)) < 0.5
  }
}

/** The autopilot as the app's `LevelAutopilot` record. Load time. */
export function levelAutopilot(ap: CloudsAutopilot): StoryAutopilot.LevelAutopilot {
  if (ap.record !== null) return ap.record
  ap.record = {
    holding: (dt) => holding(ap, dt),
    drive: (game, input, dt, now, out) => drive(ap, game, input, dt, now, out),
    beatsSeen: () => beatsSeen(ap),
    finished: () => finished(ap),
  }
  return ap.record
}
