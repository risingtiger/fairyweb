// Port of FairyWings/App/PlayScene.swift
import type * as FrameDriver from '../engine/core/frameDriver'
import * as GameLoop from '../engine/core/gameLoop'
import { f32 } from '../engine/core/math'
import * as RenderScale from '../engine/core/renderScale'
import * as MusicPlayer from '../engine/audio/musicPlayer'
import * as VoiceQueue from '../engine/audio/voiceQueue'
import * as InputState from '../engine/input/inputState'
import * as InputSystem from '../engine/input/inputSystem'
import * as Pointer from '../engine/input/pointer'
import * as TouchController from '../engine/input/touchController'
import type * as Quads from '../engine/render/quads'
import * as CloudsStory from '../game/clouds/cloudsStory'
import * as Controls from '../game/config/controls'
import * as Game from '../game/game'
import * as GameAudio from '../game/gameAudio'
import * as PictureGallery from '../game/pool/pictureGallery'
import * as LevelExit from '../game/world/levelExit'
import * as HudModel from '../hud/hudModel'
import * as Autopilots from './autopilots'
import type * as LaunchOptions from './launchOptions'
import type * as StoryAutopilot from './storyAutopilot'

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
  /**
   * Web only (no Swift counterpart): the render-scale governor isn't fed a frame this long or longer
   * (the driver caps a hitch at 0.25 s, so a load stall would count as a slow frame), and stays
   * paused this long after a new level takes over (its textures upload in the first frames), seconds.
   */
  maxScaleSample: 0.25,
  scaleSettle: 1,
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
  /**
   * The render-scale governor (web only, no Swift counterpart): fed every frame and copied into
   * the renderer before it draws, paused while the next level loads (`GameHost`), reset when a
   * level takes over. Null: the renderer's scale is left alone (tests). Set by the boot code
   * (`GameHostView.makeUIView`).
   */
  renderScale: RenderScale.RenderScale | null
  // Private.
  autopilot: StoryAutopilot.LevelAutopilot | null
  frameDt: number
  /** Seconds left before the render scale samples again after a level took over (web only). */
  scaleHold: number
  /**
   * The simulated clock at the last step (the clock the stories queue voice lines with, so the
   * voice judges a line's wait on it too: the wall clock runs on while the loop drops time).
   */
  stepNow: number
  statsClock: number
  wingsButtonShown: boolean
  padEnabled: boolean
  /** Makes the next level's game once it's loaded (null: none waiting). */
  nextLevel: (() => Game.Game) | null
  /** The waiting level takes over at the next frame, wherever this one is (the grown-up skipped to it). */
  nextLevelNow: boolean
  /** This step's reading aims: the finger's and the autopilot's (scratch). */
  readonly fingerAim: Pointer.PointerAim
  readonly pilotAim: Pointer.PointerAim
  /** The stats overlay's numbers (scratch) and the drawable size's text, kept until it changes. */
  readonly stats: HudModel.HudStats
  resolutionWidth: number
  resolutionHeight: number
  record: FrameDriver.GameScene | null
}

/**
 * The scene for `game`: makes the input system (`Controls`' layout, keys and gamepad), the
 * autopilot when `options.autopilot`, keeps the pad with a controller when `options.touchPad`.
 *
 * Defaults: driver null; renderScale null.
 */
export function create(
  game: Game.Game, hud: HudModel.HudModel, audio: GameAudio.GameAudio | null, options: LaunchOptions.LaunchOptions,
): PlayScene {
  const input = InputSystem.create(Controls.ACTION_COUNT, Controls.touchLayout, Controls.keys, Controls.gamepad)
  const scene: PlayScene = {
    game, input, hud, audio, options, driver: null, renderScale: null,
    autopilot: options.autopilot ? Autopilots.make(game.level, options.beatPause) : null,
    frameDt: GameLoop.dt, scaleHold: 0, stepNow: 0, statsClock: 0, wingsButtonShown: false, padEnabled: true, nextLevel: null,
    nextLevelNow: false, fingerAim: Pointer.createPointerAim(), pilotAim: Pointer.createPointerAim(),
    stats: HudModel.createHudStats(), resolutionWidth: -1, resolutionHeight: -1, record: null,
  }
  if (options.touchPad) input.touch.hidesWhenGamepadConnected = false
  hud.touch = options.touchPad || !input.gamepad.isConnected
  return scene
}

// Moving on

/**
 * The next level is loaded: `make` builds its game. The swap happens at the start of a frame
 * once she has floated between worlds `Tuning.floatBeforeNext` (and the autopilot, if any,
 * has played to its end), or with `now` at the very next frame. Swift's default `now = false`
 * sits before `make`: pass it.
 */
export function queueNextLevel(scene: PlayScene, now = false, make: () => Game.Game): void {
  scene.nextLevel = make
  scene.nextLevelNow = now
}

/**
 * True once the queued level may replace this one: she has floated between worlds long
 * enough, or the story has faded the scene right out (the finale).
 */
export function readyToMoveOn(scene: PlayScene): boolean {
  // (Swift evaluates `gone` first; the result is the same, and nothing is asked of the level
  // while nothing waits.)
  if (scene.nextLevel === null) return false
  if (scene.nextLevelNow) return true
  return gone(scene.game) && (scene.autopilot === null || scene.autopilot.finished())
}

/** She has floated between worlds long enough, or the story has faded or whited the scene right out. */
function gone(game: Game.Game): boolean {
  const exit = game.exit
  return (LevelExit.inBetween(exit) && exit.stateTime >= f32(Tuning.floatBeforeNext)) || game.story.ending() >= 1
    || (game.outcome !== null && game.story.whiteout() >= 1)
}

/**
 * Swaps in the queued level if it's time: the HUD's per-level state is reset first (the new
 * game patches it as it's made), then the autopilot starts over for its story and the render
 * scale governs afresh.
 */
function moveOnIfReady(scene: PlayScene): void {
  const make = scene.nextLevel
  if (make === null || !readyToMoveOn(scene)) return
  scene.nextLevel = null
  if (scene.nextLevelNow) {
    // Whatever was being said in the level left behind stops.
    scene.nextLevelNow = false
    if (scene.audio !== null) VoiceQueue.skip(scene.audio.voice)
  }
  HudModel.resetForNewLevel(scene.hud)
  const next = make()
  console.log(`[level] ${scene.game.level.id} → ${next.level.id}`)
  scene.game = next
  scene.autopilot = scene.options.autopilot ? Autopilots.make(next.level, scene.options.beatPause) : null
  if (scene.renderScale !== null) {
    // A fresh governor, paused a moment more while the new level's textures upload.
    RenderScale.reset(scene.renderScale)
    RenderScale.setPaused(scene.renderScale, true)
    scene.scaleHold = Tuning.scaleSettle
  }
}

// GameScene

/** Polls input (`InputSystem.beginFrame` at `loop.frameStart`), the keyboard toggles, and moves on if ready. */
export function frameBegan(scene: PlayScene, loop: GameLoop.GameLoop, frameDt: number): void {
  scene.frameDt = frameDt
  InputSystem.beginFrame(scene.input, loop.frameStart, frameDt)
  handleToggles(scene, performance.now() / 1000)
  moveOnIfReady(scene)
  // The render scale for this frame, before `Quads.beginFrame` sizes the canvas (web only).
  if (scene.renderScale !== null && scene.driver !== null) feedRenderScale(scene, scene.renderScale, scene.driver, frameDt)
}

/**
 * The render scale for this frame, before `Quads.beginFrame` sizes the canvas (web only): a capped
 * hitch is not a sample, and the governor resumes `Tuning.scaleSettle` after a level took over.
 */
function feedRenderScale(scene: PlayScene, rs: RenderScale.RenderScale, driver: FrameDriver.FrameDriver, frameDt: number): void {
  if (scene.scaleHold > 0) {
    scene.scaleHold -= frameDt
    if (scene.scaleHold <= 0) RenderScale.setPaused(rs, false)
  }
  driver.renderer.renderScale = frameDt >= Tuning.maxScaleSample ? rs.scale : RenderScale.update(rs, frameDt)
}

/** One step: the reading aim (or the autopilot's), `?skipTalk`, then `Game.step`. */
export function step(scene: PlayScene, dt: number, now: number): void {
  scene.stepNow = now
  const game = scene.game
  let aim: Pointer.PointerAim | null =
    Pointer.takeAim(scene.input.pointer, Game.viewWidth(game), 1080, scene.fingerAim) ? scene.fingerAim : null
  const autopilot = scene.autopilot
  if (autopilot !== null) {
    if (autopilot.holding(dt)) return
    if (autopilot.drive(game, scene.input.state, dt, now, scene.pilotAim)) aim = scene.pilotAim
  }
  const story = game.story
  if (scene.options.skipTalk && story.talking() && story.phaseTime() >= f32(Tuning.skipTalkAfter)) skipTalk(scene)
  Game.step(game, dt, now, scene.input.state, aim)
}

/** The game, the `?pictures` gallery if asked for, then the touch pad. */
export function render(scene: PlayScene, r: Quads.Quads, alpha: number): void {
  Game.render(scene.game, r, alpha)
  if (scene.options.pictures) PictureGallery.draw(r, scene.stepNow, scene.options.picturesPage, scene.game.pictureArt)
  TouchController.draw(scene.input.touch, r)
}

/**
 * After the frame: input edges cleared, the music (the story's set or the level's, hushed or
 * not), the audio, the HUD (`Game.syncHud`), the pad (enabled, six directions in the clouds,
 * the Wings button once she owns wings), touch vs controller, and the stats overlay every
 * `Tuning.statsEvery`.
 */
export function frameEnded(scene: PlayScene): void {
  const game = scene.game
  const input = scene.input
  const hud = scene.hud
  InputSystem.endFrame(input)
  const now = performance.now() / 1000
  const audio = scene.audio
  if (audio !== null) {
    MusicPlayer.play(audio.music, game.story.musicSet() ?? game.level.musicSet)
    MusicPlayer.setHushed(audio.music, game.story.musicHushed())
    GameAudio.update(audio, scene.frameDt, scene.stepNow)
  }
  Game.syncHud(game)

  // The pad fades away while she reads; its Wings button appears once she owns wings.
  const enabled = Game.padShown(game)
  if (enabled !== scene.padEnabled) {
    scene.padEnabled = enabled
    TouchController.setEnabled(input.touch, enabled)
  }
  // In the clouds the stick shows its six ways (the diagonals pick the next cloud).
  const directions = CloudsStory.fromStory(game.story) !== null
  if (input.touch.showsDirections !== directions) input.touch.showsDirections = directions
  const owns = game.wings.owned.length > 0
  if (owns !== scene.wingsButtonShown) {
    scene.wingsButtonShown = owns
    TouchController.setButtonVisible(input.touch, Controls.Button.wings, owns)
  }
  const touch = scene.options.touchPad || !input.gamepad.isConnected
  if (hud.touch !== touch) hud.touch = touch

  const driver = scene.driver
  if (driver === null) return
  fillDrawable(driver)
  if (hud.showDebug && now - scene.statsClock >= Tuning.statsEvery) {
    scene.statsClock = now
    showStats(scene, driver.stats)
  }
}

/** The renderer's drawable size and render scale into the driver's stats (the driver never writes them). */
function fillDrawable(driver: FrameDriver.FrameDriver): void {
  const r = driver.renderer
  const s = driver.stats
  s.drawableWidth = r.drawableWidth
  s.drawableHeight = r.drawableHeight
  s.renderScale = r.renderScale
}

/** The stats overlay's numbers (the resolution text is remade only when the size changes). */
function showStats(scene: PlayScene, s: FrameDriver.FrameStats): void {
  const game = scene.game
  const out = scene.stats
  out.fps = s.fps
  out.cpuMs = s.cpuMilliseconds
  out.quads = s.quads
  out.draws = s.draws
  out.particles = game.effects.particles.count
  out.renderScale = s.renderScale
  if (s.drawableWidth !== scene.resolutionWidth || s.drawableHeight !== scene.resolutionHeight) {
    scene.resolutionWidth = s.drawableWidth
    scene.resolutionHeight = s.drawableHeight
    out.resolution = `${s.drawableWidth}×${s.drawableHeight}`
  }
  out.playerState = game.player.state
  out.playerX = game.player.x
  out.playerHeight = 0 - game.player.y
  HudModel.setStats(scene.hud, out)
}

/** The scene as the frame driver's `GameScene` (the conformance). Load time. */
export function gameScene(scene: PlayScene): FrameDriver.GameScene {
  if (scene.record !== null) return scene.record
  scene.record = {
    frameBegan: (loop, frameDt) => frameBegan(scene, loop, frameDt),
    step: (dt, now) => step(scene, dt, now),
    render: (r, alpha) => render(scene, r, alpha),
    frameEnded: () => frameEnded(scene),
  }
  return scene.record
}

// Controls outside the game (spec 6.1, 6.5)

function handleToggles(scene: PlayScene, now: number): void {
  const state = scene.input.state
  const hud = scene.hud
  const buffer = Controls.Buffer.toggle
  if (InputState.take(state, Controls.Action.mute, now, buffer)) HudModel.setSound(hud, hud.muted)
  if (InputState.take(state, Controls.Action.music, now, buffer) && !hud.muted) HudModel.setMusic(hud, hud.musicOff)
  if (InputState.take(state, Controls.Action.debug, now, buffer)) HudModel.setStatsShown(hud, !hud.showDebug)
  if (InputState.take(state, Controls.Action.help, now, buffer)) HudModel.toggleHelp(hud)
  if (InputState.take(state, Controls.Action.skip, now, buffer)) skipTalk(scene)
}

/** Enter or the HUD's button: whoever is talking stops (the story cuts the voice off too). */
export function skipTalk(scene: PlayScene): void {
  scene.game.story.skipTalk()
}
