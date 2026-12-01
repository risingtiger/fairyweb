// Autopilot for Level 5 (The Castle Gardens): walks/flies to carrot patches, reads each phrase
// through the real reading rules, gathers carrots, returns to Rhonoa's picnic basket, and watches
// the Unicorn Rainbow Thank-You Show finale.
import { f32, f32Sub } from '../engine/core/math'
import * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import * as Controls from '../game/config/controls'
import * as GardenCourse from '../game/garden/gardenCourse'
import * as GardenStory from '../game/garden/gardenStory'
import type * as Game from '../game/game'
import * as Story from '../game/quest/story'
import * as AutoFiller from './autoFiller'
import * as AutoReader from './autoReader'
import type * as StoryAutopilot from './storyAutopilot'

export const Tuning = {
  /** How long the game holds still at a beat with `?beatPause`, seconds. */
  beatHold: 1.4,
  /** How many carrot patches the autopilot harvests before heading back to Rhonoa. */
  targetPatches: 3,
} as const

export type GardenAutopilot = {
  readonly beatPause: boolean
  pauseLeft: number
  readonly beats: Set<string>
  readonly reader: AutoReader.AutoReader
  readonly filler: AutoFiller.AutoFiller
  done: boolean
  /** Kept callbacks so `read` / `fill` allocate nothing on the frame path. */
  currentGame: Game.Game | null
  currentStory: GardenStory.GardenStory | null
  readonly onOk: () => void
  readonly onBeat: (name: string) => void
  record: StoryAutopilot.LevelAutopilot | null
}

const SCRIPT_ACTIONS: readonly Controls.Action[] = [
  Controls.Action.left, Controls.Action.right, Controls.Action.jump, Controls.Action.attack,
]

export function create(beatPause: boolean): GardenAutopilot {
  console.log(`[autopilot] on (the castle gardens)${beatPause ? ' (pausing at beats)' : ''}`)
  const pilot: GardenAutopilot = {
    beatPause, pauseLeft: 0, beats: new Set(),
    reader: AutoReader.create(), filler: AutoFiller.create(), done: false,
    currentGame: null, currentStory: null,
    onOk: () => {
      if (pilot.currentStory !== null) GardenStory.grownUpOk(pilot.currentStory)
    },
    onBeat: (name) => {
      if (pilot.currentGame !== null) beat(pilot, name, pilot.currentGame)
    },
    record: null,
  }
  return pilot
}

export function holding(pilot: GardenAutopilot, dt: number): boolean {
  if (pilot.pauseLeft <= 0) return false
  pilot.pauseLeft = f32Sub(pilot.pauseLeft, dt)
  return true
}

function beat(pilot: GardenAutopilot, name: string, game: Game.Game): void {
  if (pilot.beats.has(name)) return
  pilot.beats.add(name)
  console.log(`[beat] ${name} t=${game.time.toFixed(2)} phase=${Story.phaseName(game.story)} ` +
    `x=${game.player.x.toFixed(0)} y=${game.player.y.toFixed(0)}`)
  if (pilot.beatPause) pilot.pauseLeft = f32(Tuning.beatHold)
}

function releaseKeys(input: InputState.InputState, now: number): void {
  for (let i = 0; i < SCRIPT_ACTIONS.length; i++) {
    InputState.set(input, SCRIPT_ACTIONS[i]!, false, InputState.InputSource.script, 1, now)
  }
}

export function drive(
  pilot: GardenAutopilot, game: Game.Game, input: InputState.InputState, dt: number, now: number,
  out: Pointer.PointerAim,
): boolean {
  const s = GardenStory.fromStory(game.story)
  if (s === null) return false
  pilot.currentGame = game
  pilot.currentStory = s
  pilot.done = s.phase === 'done'

  switch (s.phase) {
    case 'fadeIn':
      releaseKeys(input, now)
      return false
    case 'intro':
      releaseKeys(input, now)
      beat(pilot, 'intro', game)
      return false
    case 'explore':
      driveExplore(pilot, game, s, input, now)
      return false
    case 'read':
      releaseKeys(input, now)
      beat(pilot, 'reading', game)
      return driveRead(pilot, s, dt, now, out)
    case 'harvest':
      releaseKeys(input, now)
      beat(pilot, 'harvest', game)
      return false
    case 'banter':
      releaseKeys(input, now)
      beat(pilot, 'banter', game)
      return false
    case 'finale':
      releaseKeys(input, now)
      beat(pilot, `finale_${s.finale.stage}`, game)
      return false
    case 'done':
      releaseKeys(input, now)
      beat(pilot, 'done', game)
      return false
  }
}

function driveExplore(
  pilot: GardenAutopilot, game: Game.Game, s: GardenStory.GardenStory, input: InputState.InputState, now: number,
): void {
  beat(pilot, 'explore', game)
  const headingBack = GardenStory.readyForFinale(s) && s.harvestedCount >= Tuning.targetPatches
  const target = headingBack ? null : GardenCourse.nextUnharvested(s.course, game.player.x)
  const tx = target !== null ? target.x : GardenCourse.Tuning.basketX
  const ty = target !== null ? target.y : GardenCourse.Tuning.basketY

  const dx = tx - game.player.x
  const dy = ty - game.player.y
  const wantLeft = dx < -28
  const wantRight = dx > 28
  const wantJump = dy < -70
  const wantInteract = Math.abs(dx) <= 95 && Math.abs(dy) <= 130
  InputState.set(input, Controls.Action.left, wantLeft, InputState.InputSource.script, 1, now)
  InputState.set(input, Controls.Action.right, wantRight, InputState.InputSource.script, 1, now)
  InputState.set(input, Controls.Action.jump, wantJump, InputState.InputSource.script, 1, now)
  InputState.set(input, Controls.Action.attack, wantInteract, InputState.InputSource.script, 1, now)
}

function driveRead(
  pilot: GardenAutopilot, s: GardenStory.GardenStory, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  const turn = s.reading
  if (turn.mode === 'wholeSentence') {
    return AutoReader.read(pilot.reader, turn.reader, turn.sign, turn.stream, dt, now, pilot.onOk, pilot.onBeat, out)
  }
  return AutoFiller.fill(pilot.filler, turn, dt, now, pilot.onOk, pilot.onBeat, out)
}

export function finished(pilot: GardenAutopilot): boolean {
  return pilot.done
}

export function levelAutopilot(pilot: GardenAutopilot): StoryAutopilot.LevelAutopilot {
  if (pilot.record !== null) return pilot.record
  const record: StoryAutopilot.LevelAutopilot = {
    holding: (dt) => holding(pilot, dt),
    drive: (game, input, dt, now, out) => drive(pilot, game, input, dt, now, out),
    finished: () => finished(pilot),
    beatsSeen: () => pilot.beats,
  }
  pilot.record = record
  return record
}
