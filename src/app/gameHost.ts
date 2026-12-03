// Port of FairyWings/App/GameHostView.swift (GameHost)
// NOTE: the companion web app's socket (`companion`, `companionKey`, `CompanionLink`) is not ported:
// it needs a server (docs/ARCHITECTURE.md "Not ported").
import * as AudioMixer from '../engine/audio/audioMixer'
import * as FrameDriver from '../engine/core/frameDriver'
import * as RenderScale from '../engine/core/renderScale'
import * as MetalContext from '../engine/render/metalContext'
import * as Quads from '../engine/render/quads'
import * as Texture from '../engine/render/texture'
import * as Assets from '../game/assets'
import * as BossScene from '../game/battle/bossScene'
import * as DragonStory from '../game/battle/dragonStory'
import * as CloudsStory from '../game/clouds/cloudsStory'
import * as BattleSettings from '../game/config/battleSettings'
import * as PhonicsSettings from '../game/config/phonicsSettings'
import * as Game from '../game/game'
import * as GameAudio from '../game/gameAudio'
import * as GardenStory from '../game/garden/gardenStory'
import * as PhrasePool from '../game/pool/phrasePool'
import * as PhraseSettings from '../game/pool/phraseSettings'
import type * as Story from '../game/quest/story'
import type * as Level from '../game/world/level'
import * as LevelRegistry from '../game/world/levelRegistry'
import * as HudModel from '../hud/hudModel'
import * as LaunchOptions from './launchOptions'
import * as PlayScene from './playScene'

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
  /** Null until `load` has made them (`audio`: `prepareAudio`). Read only. */
  context: MetalContext.MetalContext | null
  driver: FrameDriver.FrameDriver | null
  scene: PlayScene.PlayScene | null
  audio: GameAudio.GameAudio | null
  /**
   * Web only, set by the boot before `load`. `onLoadProgress`: how many of the start level's files
   * are in, of how many (`Assets.load`'s report, for the HUD's loading card). `onFailure`: the game stopped for
   * good (the GPU went away, or a frame threw): the driver is stopped and `hud.status` says why;
   * the boot shows its "tap to reload" card. `onFrameEnded`: after each displayed frame, once the
   * game has written the model (the boot patches the HUD there; `PlayScene` stays DOM-free).
   */
  onLoadProgress: ((done: number, total: number) => void) | null
  onFailure: ((message: string, deviceLost: boolean) => void) | null
  onFrameEnded: (() => void) | null
  /** The game stopped for good (`fail`): every later step of `load` and of a level load is dropped. Read only. */
  failed: boolean
  // Private.
  /** The assets of the level loaded last (the next level reuses its shared sprites). */
  assets: Assets.Assets | null
  /** The assets of the level the scene plays, and of the level queued to take over (if any). */
  playing: Assets.Assets | null
  queued: Assets.Assets | null
  /** Frees a level's textures but those `next` holds too (`Assets.dispose`). */
  disposeAssets: (assets: Assets.Assets, next: Assets.Assets | null) => void
  started: boolean
  /**
   * Counts the level loads asked for: a load finishing after a newer one was asked for (the
   * grown-up jumped to another level meanwhile) is dropped.
   */
  loadGeneration: number
}

/**
 * The world package's `Assets.dispose(assets, next = null)`: frees every texture of `assets` that
 * `next` doesn't hold too. Looked up by name so this branch builds before `fill/world` lands (the
 * skeleton lacks it; without it nothing is freed).
 * NOTE (merge): once merged, this lookup may be replaced by `Assets.dispose` itself.
 */
const namedDispose: unknown = (Assets as unknown as Record<string, unknown>)['dispose']
const assetsDispose: (assets: Assets.Assets, next: Assets.Assets | null) => void =
  typeof namedDispose === 'function' ? (namedDispose as (assets: Assets.Assets, next: Assets.Assets | null) => void) : keepTextures

function keepTextures(_assets: Assets.Assets, _next: Assets.Assets | null): void {}

/**
 * `Assets.load(level, loader, audio, shared, onProgress = null)` as the world package declares it
 * (`onProgress`: files finished of files started for that load).
 * NOTE (merge): this branch's skeleton has no `onProgress`; at the merge the alias may be replaced by
 * `Assets.load` itself (it type-checks either way).
 */
const assetsLoad = Assets.load as (
  level: Level.Level, loader: Texture.Loader, audio: GameAudio.GameAudio | null, shared: Assets.Assets | null,
  onProgress: ((done: number, total: number) => void) | null,
) => Promise<Assets.Assets>

let theHost: GameHost | null = null

/**
 * The one host, made on first use (Swift `static let shared` over a private `init`: the HUD model
 * with the saved phonics and pool settings, and the launch options from the page's query).
 */
export function shared(): GameHost {
  if (theHost !== null) return theHost
  theHost = {
    hud: HudModel.create(PhonicsSettings.create(true), PhraseSettings.create(true), BattleSettings.create(true)), options: LaunchOptions.create(),
    ready: false, context: null, driver: null, scene: null, audio: null, onLoadProgress: null, onFailure: null,
    onFrameEnded: null, failed: false, assets: null, playing: null, queued: null, disposeAssets: assetsDispose,
    started: false, loadGeneration: 0,
  }
  return theHost
}

/**
 * The level to start with: `?level=<id>` if the registry has it, else the first (logging `[level] no
 * level "<id>" (there are: …); starting with <first>`).
 */
export function startLevel(options: LaunchOptions.LaunchOptions): Level.Level {
  const id = options.level
  if (id === null) return LevelRegistry.first()
  const level = LevelRegistry.level(id)
  if (level !== null) return level
  const ids = LevelRegistry.all().map((l) => l.id).join(', ')
  console.log(`[level] no level "${id}" (there are: ${ids}); starting with ${LevelRegistry.first().id}`)
  return LevelRegistry.first()
}

/**
 * Web only: makes the game's audio and loads the voice lines and the music's playlist (spec 15.4:
 * audio first), before the Play card can be tapped: `GameAudio.start` must run synchronously
 * inside that tap, after `loadVoice` has finished. Once only.
 */
export async function prepareAudio(host: GameHost): Promise<void> {
  if (host.audio !== null) return
  const audio = GameAudio.create()
  host.audio = audio
  await GameAudio.loadVoice(audio)
}

/**
 * Loads everything and starts the game (spec 15.4 order: audio and the voice lines first, then the
 * GPU, the art and the sounds; then the game, the saved sentence, the sound settings, the music, the
 * loop): sets the HUD's lists and status, makes the GPU context on `canvas` (`MetalContext.create`,
 * WebGL2 with `?webgl`), the start level's assets, the game, the frame driver (glow layers off with
 * `?noGlowLayer`, the display-rate log with `?fps`) and the scene, wires the HUD's controls to
 * whichever level is playing, then reports `[level] playing <id>`. A second call does nothing. A
 * failure shows the HUD's error card. Swift `load()` (the web needs the canvas to make the context).
 *
 * Web: the audio was made and its voice lines loaded by `prepareAudio`, and started by the boot
 * inside the Play card's tap (Swift's `audio.start()` here). If the game fails meanwhile (`fail`:
 * the GPU went away) nothing after the next `await` happens.
 */
export async function load(host: GameHost, canvas: HTMLCanvasElement): Promise<void> {
  if (host.started) return
  host.started = true
  const hud = host.hud
  const options = host.options
  const audio = host.audio
  if (audio === null) throw new Error('GameHost.load: the audio is made first (prepareAudio)')
  hud.status = { kind: 'loading' }
  hud.hintSentences = PhrasePool.sentenceOptions()
  const ordered = LevelRegistry.all().slice()
  const shortcuts = LevelRegistry.shortcuts()
  const dragonsAt = ordered.findIndex((l) => l.id === 'dragons')
  if (dragonsAt >= 0) ordered.splice(dragonsAt + 1, 0, ...shortcuts)
  else ordered.push(...shortcuts)
  hud.levels = ordered.map((l) => ({ id: l.id, title: LevelRegistry.title(l) }))

  let context: MetalContext.MetalContext
  try {
    context = await MetalContext.create(canvas, options.webgl)
  } catch (error) {
    hud.status = { kind: 'error', message: noGraphics(options.webgl, error) }
    return
  }
  if (host.failed) return
  host.context = context
  context.onDeviceLost = (reason) => fail(host, `The graphics stopped working (${reason}). Tap to reload.`, true)
  const renderer = Quads.create(context.renderer)
  const level = startLevel(options)
  let assets: Assets.Assets
  try {
    // `Assets.load` ends the loader it is given, and reports files finished of files started.
    assets = await assetsLoad(level, Texture.createLoader(renderer), audio, null, host.onLoadProgress)
  } catch (error) {
    if (!host.failed) hud.status = { kind: 'error', message: message(error) }
    return
  }
  if (host.failed) return
  host.assets = assets
  host.playing = assets

  const game = makeGame(host, level, assets)
  hud.muted = audio.mixer.isMuted
  hud.musicOff = audio.mixer.isMusicOff

  const driver = FrameDriver.create(renderer)
  if (options.noGlowLayer) renderer.glowLayersEnabled = false
  driver.logsDisplayRate = options.logFps
  const scene = PlayScene.create(game, hud, audio, options)
  scene.driver = driver
  driver.scene = guardedScene(host, PlayScene.gameScene(scene))
  host.driver = driver
  host.scene = scene
  wireHud(host, scene, audio)
  hud.showGrownUps = options.showGrownUps
  hud.showPhrases = options.showPhrases
  hud.showSounds = options.showSounds && !options.showPhrases
  hud.showHelp = options.showHelp
  hud.showDebug = options.showStats
  hud.status = { kind: 'ready' }
  host.ready = true
  console.log(`[level] playing ${level.id}`)
}

/** What the card says when no renderer can be made (WebGL2 alone when `?webgl` asked for it). */
function noGraphics(forcedWebGL: boolean, error: unknown): string {
  if (forcedWebGL) return `This browser can't draw the game with WebGL2, which ?webgl asked for (${message(error)}).`
  return `This browser can't draw the game: it has neither WebGPU nor WebGL2 (${message(error)}).`
}

/** An error's message, for the error card and the log. */
function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * The game stops for good (web only): the GPU went away, a frame threw, or an error escaped. The
 * loop stops, `hud.status` says why, every later step of loading is dropped, and the boot is told
 * once (`onFailure`). Event time.
 */
export function fail(host: GameHost, reason: string, deviceLost = false): void {
  if (host.failed) return
  host.failed = true
  if (host.driver !== null) FrameDriver.stop(host.driver)
  host.hud.status = { kind: 'error', message: reason }
  console.error(`[game] stopped: ${reason}`)
  if (host.onFailure !== null) host.onFailure(reason, deviceLost)
}

/**
 * The scene the driver runs: the play scene's four callbacks, each stopping the game with its error
 * on a throw (the driver itself would keep looping behind a frozen canvas), and after `frameEnded`
 * the boot's hook (`onFrameEnded`). Load time.
 */
export function guardedScene(host: GameHost, scene: FrameDriver.GameScene): FrameDriver.GameScene {
  return {
    frameBegan: (loop, frameDt) => {
      try {
        scene.frameBegan(loop, frameDt)
      } catch (error) {
        fail(host, message(error))
      }
    },
    step: (dt, now) => {
      try {
        scene.step(dt, now)
      } catch (error) {
        fail(host, message(error))
      }
    },
    render: (r, alpha) => {
      try {
        scene.render(r, alpha)
      } catch (error) {
        fail(host, message(error))
      }
    },
    frameEnded: () => {
      try {
        scene.frameEnded()
        if (host.onFrameEnded !== null) host.onFrameEnded()
      } catch (error) {
        fail(host, message(error))
      }
    },
  }
}

/**
 * The game for `level` (the meadow reads `?sentence=`'s phrase when it's given, else the pool
 * picks), reporting back when it's over.
 */
function makeGame(host: GameHost, level: Level.Level, assets: Assets.Assets): Game.Game {
  const options = host.options
  const given = options.sentence === null ? null : PhrasePool.choiceForId(options.sentence, host.hud.pool)
  host.hud.levelId = level.id
  const game = Game.create(level, assets, host.hud, given)
  game.onOutcome = (outcome) => levelEnded(host, level, outcome)
  if (!options.ending) return game
  const clouds = CloudsStory.fromStory(game.story)
  if (clouds !== null && !clouds.startsAtCastle) CloudsStory.skipToTheWings(clouds)
  const garden = GardenStory.fromStory(game.story)
  if (garden !== null) GardenStory.skipToFinale(garden)
  const dragons = DragonStory.fromStory(game.story)
  if (dragons === null) return game
  // NOTE: departs from the Swift HEAD on purpose (the reference capture's patch 3,
  // docs/reference/ios/README.md "Build notes"): `?level=dragonBoss&ending` skips every spell to
  // the finale (`BossScene.skipToTheFinale`, as docs/level4/DESIGN.md §9.4 documents); HEAD's App
  // only knew `skipToTheKnockOut`, which knocked out a seventh dragon instead.
  if (dragons.startsAtBoss) BossScene.skipToTheFinale(DragonStory.boss(dragons))
  else DragonStory.skipToTheKnockOut(dragons)
  return game
}

/** A level is over: if another follows, load it while she floats between worlds. */
function levelEnded(host: GameHost, level: Level.Level, outcome: Story.LevelOutcome): void {
  if (outcome !== 'completed') return
  const next = LevelRegistry.next(level) ?? (level.id === 'dragonBoss' ? LevelRegistry.level('garden') : null)
  if (next === null) {
    console.log(`[level] ${level.id} completed: it's the last level, so she stays between worlds`)
    return
  }
  console.log(`[level] ${level.id} completed: loading ${next.id} while she floats between worlds`)
  loadNext(host, next, host.loadGeneration).catch((error: unknown) => fail(host, message(error)))
}

/**
 * The grown-up asked to go straight to a level: it loads and takes over as soon as it's ready
 * (the level playing now starts over if it's the one picked).
 */
function goToLevel(host: GameHost, id: string): void {
  const level = LevelRegistry.level(id)
  if (level === null) return
  console.log(`[level] the grown-up skipped to ${level.id}`)
  host.loadGeneration += 1
  loadNext(host, level, host.loadGeneration, true).catch((error: unknown) => fail(host, message(error)))
}

/**
 * Loads `level`'s files (reusing the shared sprites) and queues its game on the scene, to take
 * over once she has floated between worlds or, with `now`, straight away. Dropped if another
 * load was asked for since (`generation`). The render scale doesn't sample while it loads (the
 * hitches are the loading, not the GPU).
 */
async function loadNext(host: GameHost, level: Level.Level, generation: number, now = false): Promise<void> {
  const scene = host.scene
  const driver = host.driver
  if (host.context === null || scene === null || driver === null || host.failed) return
  if (scene.renderScale !== null) RenderScale.setPaused(scene.renderScale, true)
  let assets: Assets.Assets
  try {
    // `Assets.load` ends the loader it is given.
    assets = await assetsLoad(level, Texture.createLoader(driver.renderer), host.audio, host.assets, null)
  } catch (error) {
    console.log(`[level] couldn't load ${level.id}: ${message(error)}; she stays where she is`)
    if (scene.renderScale !== null) RenderScale.setPaused(scene.renderScale, false)
    return
  }
  if (host.failed) return
  if (generation !== host.loadGeneration) {
    host.disposeAssets(assets, host.assets)
    return
  }
  host.assets = assets
  assetsQueued(host, assets)
  PlayScene.queueNextLevel(scene, now, () => {
    const game = makeGame(host, level, assets)
    assetsSwappedIn(host, assets)
    return game
  })
}

/**
 * A level's assets wait to take over: a level queued before them and now replaced (a grown-up
 * jumped again) is never played, so its textures go, but those the new one holds. Event time.
 */
export function assetsQueued(host: GameHost, assets: Assets.Assets): void {
  const superseded = host.queued
  host.queued = assets
  if (superseded !== null && superseded !== assets && superseded !== host.playing) host.disposeAssets(superseded, assets)
}

/**
 * The queued level has taken over (its game made at the start of a frame; the old one is never
 * drawn again): the textures of the level that was playing go, but those the new one holds. Event
 * time.
 */
export function assetsSwappedIn(host: GameHost, assets: Assets.Assets): void {
  const old = host.playing
  host.playing = assets
  if (host.queued === assets) host.queued = null
  if (old !== null && old !== assets) host.disposeAssets(old, assets)
}

/** The HUD's controls drive whichever level is playing (spec 13). */
function wireHud(host: GameHost, scene: PlayScene.PlayScene, audio: GameAudio.GameAudio): void {
  const hud = host.hud
  hud.onOk = () => scene.game.story.grownUpOk()
  hud.onNo = () => scene.game.story.grownUpNo()
  hud.onSkip = () => PlayScene.skipTalk(scene)
  hud.onSkipReading = () => scene.game.story.skipReading()
  hud.onSound = () => AudioMixer.setMuted(audio.mixer, hud.muted)
  hud.onMusic = () => AudioMixer.setMusicOff(audio.mixer, hud.musicOff)
  hud.onStats = () => {}
  hud.onLevel = (id) => goToLevel(host, id)
}

