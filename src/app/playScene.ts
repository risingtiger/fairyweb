// Port of FairyWings/App/PlayScene.swift
// SKELETON: signatures only
import type * as FrameDriver from '../engine/core/frameDriver'
import type * as GameLoop from '../engine/core/gameLoop'
import type * as InputSystem from '../engine/input/inputSystem'
import type * as Quads from '../engine/render/quads'
import type * as Game from '../game/game'
import type * as GameAudio from '../game/gameAudio'
import { notPorted } from '../game/notPorted'
import type * as HudModel from '../hud/hudModel'
import type * as LaunchOptions from './launchOptions'

/** Tunables. */
export const Tuning = {
  /** The stats overlay refreshes this often, seconds. */
  statsEvery: 0.25,
  /** With `?skipTalk`, each talking phase is skipped this far in, seconds. */
  skipTalkAfter: 1.0,
  /** With `-logStats`, a stats line this often, seconds. NOTE: kept for the record; `-logStats` is not ported. */
  logEvery: 1,
  /**
   * She floats between worlds at least this long before the next level replaces the space
   * between them, seconds (longer if it's still loading, or the autopilot isn't done).
   */
  floatBeforeNext: 3.5,
} as const

/**
 * The scene the frame driver runs: the game, its input and audio, and the HUD it keeps in step.
 *
 * Every displayed frame: input polled, keyboard toggles (M, N, `, ?, Enter; spec 6.1, 6.5), and
 * — once she has floated between worlds long enough and the next level is loaded — the swap to
 * it → steps (the reading pointer taken once per step) → the game drawn, then the touch pad →
 * the audio, the HUD (talking, flight meter, the pad's Wings button, touch vs controller) and,
 * four times a second, the stats.
 *
 * The scene outlives each level: it owns the input system the canvas surface feeds, so moving on
 * swaps only the game inside it (`queueNextLevel`). `gameScene(scene)` is what the frame driver
 * runs.
 *
 * NOTE: not ported — the `-logStats` lines and per-phase peaks (`PhaseStats`, `StatPeaks`) and
 * the companion app's buttons (`companion(_:)`, `CompanionEvent`).
 */
export type PlayScene = {
  /** The level being played (replaced when the next level takes over). Read only outside this module. */
  game: Game.Game
  readonly input: InputSystem.InputSystem
  readonly hud: HudModel.HudModel
  readonly audio: GameAudio.GameAudio | null
  readonly options: LaunchOptions.LaunchOptions
  /** The driver running it (its stats feed the overlay); set by the boot code. */
  driver: FrameDriver.FrameDriver | null
  // + private state (the autopilot, the frame's dt, the step clock, the stats clock, the pad's
  //   switches, the queued level)
}

/**
 * The scene for `game`: makes the input system (`Controls`' layout, keys and gamepad), the
 * autopilot when `options.autopilot`, keeps the pad with a controller when `options.touchPad`.
 *
 * Defaults: driver null.
 */
export function create(
  game: Game.Game, hud: HudModel.HudModel, audio: GameAudio.GameAudio | null, options: LaunchOptions.LaunchOptions,
): PlayScene {
  void [game, hud, audio, options]
  return notPorted('PlayScene.init')
}

// Moving on

/**
 * The next level is loaded: `make` builds its game. The swap happens at the start of a frame
 * once she has floated between worlds `Tuning.floatBeforeNext` (and the autopilot, if any,
 * has played to its end), or with `now` at the very next frame. Swift's default `now = false`
 * sits before `make`: pass it.
 */
export function queueNextLevel(scene: PlayScene, now = false, make: () => Game.Game): void {
  void [scene, now, make]
  return notPorted('PlayScene.queueNextLevel')
}

/**
 * True once the queued level may replace this one: she has floated between worlds long
 * enough, or the story has faded the scene right out (the finale).
 */
export function readyToMoveOn(scene: PlayScene): boolean {
  void scene
  return notPorted('PlayScene.readyToMoveOn')
}

// GameScene

/** Polls input (`InputSystem.beginFrame` at `loop.frameStart`), the keyboard toggles, and moves on if ready. */
export function frameBegan(scene: PlayScene, loop: GameLoop.GameLoop, frameDt: number): void {
  void [scene, loop, frameDt]
  return notPorted('PlayScene.frameBegan')
}

/** One step: the reading aim (or the autopilot's), `?skipTalk`, then `Game.step`. */
export function step(scene: PlayScene, dt: number, now: number): void {
  void [scene, dt, now]
  return notPorted('PlayScene.step')
}

/** The game, the `?pictures` gallery if asked for, then the touch pad. */
export function render(scene: PlayScene, r: Quads.Quads, alpha: number): void {
  void [scene, r, alpha]
  return notPorted('PlayScene.render')
}

/**
 * After the frame: input edges cleared, the music (the story's set or the level's, hushed or
 * not), the audio, the HUD (`Game.syncHud`), the pad (enabled, six directions in the clouds,
 * the Wings button once she owns wings), touch vs controller, and the stats overlay every
 * `Tuning.statsEvery`.
 */
export function frameEnded(scene: PlayScene): void {
  void scene
  return notPorted('PlayScene.frameEnded')
}

/** The scene as the frame driver's `GameScene` (the conformance). Load time. */
export function gameScene(scene: PlayScene): FrameDriver.GameScene {
  void scene
  return notPorted('PlayScene.gameScene')
}

// Controls outside the game (spec 6.1, 6.5)

/** Enter or the HUD's button: whoever is talking stops (the story cuts the voice off too). */
export function skipTalk(scene: PlayScene): void {
  void scene
  return notPorted('PlayScene.skipTalk')
}
