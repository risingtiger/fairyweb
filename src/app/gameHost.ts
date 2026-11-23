// Port of FairyWings/App/GameHostView.swift (GameHost)
// SKELETON: signatures only
// NOTE: the companion web app's socket (`companion`, `companionKey`, `CompanionLink`) is not ported:
// it needs a server (docs/ARCHITECTURE.md "Not ported").
import type * as FrameDriver from '../engine/core/frameDriver'
import type * as MetalContext from '../engine/render/metalContext'
import type * as GameAudio from '../game/gameAudio'
import { notPorted } from '../game/notPorted'
import type * as Level from '../game/world/level'
import type * as HudModel from '../hud/hudModel'
import type * as LaunchOptions from './launchOptions'
import type * as PlayScene from './playScene'

/**
 * Owns the running game for the page's lifetime: the GPU context, the frame driver, the scene, the
 * audio and the HUD model. The boot (`app/main.ts`) asks it to `load` once; until then (and if
 * loading fails) the HUD shows its loading (or error) card.
 *
 * Levels: it starts with `LevelRegistry.first()` (or `?level=<id>`). When a level reports
 * 'completed' (she is floating between worlds) it loads the next one in the registry while she
 * floats, and hands it to the scene, which swaps it in once she has floated a few seconds. After
 * the last level she simply stays between worlds. A grown-up can also go straight to any level
 * from the grown-ups panel: it loads and takes over at once.
 */
export type GameHost = {
  /** What the HUD shows (its settings read from and saved to `Prefs`). */
  readonly hud: HudModel.HudModel
  /** The page's launch options (its URL query). */
  readonly options: LaunchOptions.LaunchOptions
  /** True once the game is built and the canvas can be shown. Read only. */
  ready: boolean
  /** Null until `load` has made them. Read only. */
  context: MetalContext.MetalContext | null
  driver: FrameDriver.FrameDriver | null
  scene: PlayScene.PlayScene | null
  audio: GameAudio.GameAudio | null
  // + private state (the last level's assets, started, loadGeneration)
}

/**
 * The one host, made on first use (Swift `static let shared` over a private `init`: the HUD model
 * with the saved phonics and pool settings, and the launch options from the page's query).
 */
export function shared(): GameHost {
  return notPorted('GameHost.shared')
}

/**
 * The level to start with: `?level=<id>` if the registry has it, else the first (logging `[level] no
 * level "<id>" (there are: …); starting with <first>`).
 */
export function startLevel(options: LaunchOptions.LaunchOptions): Level.Level {
  void options
  return notPorted('GameHost.startLevel')
}

/**
 * Loads everything and starts the game (spec 15.4 order: audio and the voice lines first, then the
 * GPU, the art and the sounds; then the game, the saved sentence, the sound settings, the music, the
 * loop): sets the HUD's lists and status, makes the audio, the GPU context on `canvas`
 * (`MetalContext.create`, WebGL2 with `?webgl`), the start level's assets, the game, the frame
 * driver (glow layers off with `?noGlowLayer`, the display-rate log with `?fps`) and the scene,
 * wires the HUD's controls to whichever level is playing, then reports `[level] playing <id>`.
 * A second call does nothing. A failure shows the HUD's error card. Swift `load()` (the web needs
 * the canvas to make the context).
 */
export function load(host: GameHost, canvas: HTMLCanvasElement): Promise<void> {
  void [host, canvas]
  return notPorted('GameHost.load')
}
