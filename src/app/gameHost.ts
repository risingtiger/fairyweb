// Port of FairyWings/App/GameHostView.swift (GameHost)
// NOTE: the companion web app's socket (`companion`, `companionKey`, `CompanionLink`) is not ported:
// it needs a server (docs/ARCHITECTURE.md "Not ported").
import * as AudioMixer from '../engine/audio/audioMixer'
import * as Bundle from '../engine/core/bundle'
import * as FrameDriver from '../engine/core/frameDriver'
import * as RenderScale from '../engine/core/renderScale'
import * as MetalContext from '../engine/render/metalContext'
import * as Quads from '../engine/render/quads'
import * as Texture from '../engine/render/texture'
import * as Assets from '../game/assets'
import * as DragonStory from '../game/battle/dragonStory'
import * as CloudsStory from '../game/clouds/cloudsStory'
import * as PhonicsSettings from '../game/config/phonicsSettings'
import * as Game from '../game/game'
import * as GameAudio from '../game/gameAudio'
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
  /** Null until `load` has made them. Read only. */
  context: MetalContext.MetalContext | null
  driver: FrameDriver.FrameDriver | null
  scene: PlayScene.PlayScene | null
  audio: GameAudio.GameAudio | null
  /**
   * Web only, set by the boot before `load`: told how many of the start level's files have
   * downloaded (of how many), for the loading card; and told once if the GPU goes away (the
   * driver has stopped; the boot shows its "tap to reload" card).
   */
  onLoadProgress: ((done: number, total: number) => void) | null
  onDeviceLost: ((reason: string) => void) | null
  // Private.
  /** The assets of the level loaded last (the next level reuses its shared sprites). */
  assets: Assets.Assets | null
  started: boolean
  /**
   * Counts the level loads asked for: a load finishing after a newer one was asked for (the
   * grown-up jumped to another level meanwhile) is dropped.
   */
  loadGeneration: number
}

let theHost: GameHost | null = null

/**
 * The one host, made on first use (Swift `static let shared` over a private `init`: the HUD model
 * with the saved phonics and pool settings, and the launch options from the page's query).
 */
export function shared(): GameHost {
  if (theHost !== null) return theHost
  theHost = {
    hud: HudModel.create(PhonicsSettings.create(true), PhraseSettings.create(true)), options: LaunchOptions.create(),
    ready: false, context: null, driver: null, scene: null, audio: null, onLoadProgress: null, onDeviceLost: null,
    assets: null, started: false, loadGeneration: 0,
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
 * Loads everything and starts the game (spec 15.4 order: audio and the voice lines first, then the
 * GPU, the art and the sounds; then the game, the saved sentence, the sound settings, the music, the
 * loop): sets the HUD's lists and status, makes the audio, the GPU context on `canvas`
 * (`MetalContext.create`, WebGL2 with `?webgl`), the start level's assets, the game, the frame
 * driver (glow layers off with `?noGlowLayer`, the display-rate log with `?fps`) and the scene,
 * wires the HUD's controls to whichever level is playing, then reports `[level] playing <id>`.
 * A second call does nothing. A failure shows the HUD's error card. Swift `load()` (the web needs
 * the canvas to make the context).
 *
 * Web: the audio is made synchronously, before the first `await`, so the boot can start it inside
 * the Play card's tap (`GameAudio.start`, which Swift called here once the game was made); the
 * voice lines load alongside the art and are waited for with it.
 */
export async function load(host: GameHost, canvas: HTMLCanvasElement): Promise<void> {
  if (host.started) return
  host.started = true
  const hud = host.hud
  const options = host.options
  hud.status = { kind: 'loading' }
  hud.hintSentences = PhrasePool.sentenceOptions()
  hud.levels = LevelRegistry.all().concat(LevelRegistry.shortcuts())
    .map((l) => ({ id: l.id, title: LevelRegistry.title(l) }))

  const audio = GameAudio.create()
  const voice = GameAudio.loadVoice(audio)
  host.audio = audio
  await Promise.resolve()

  let context: MetalContext.MetalContext
  try {
    context = await MetalContext.create(canvas, options.webgl)
  } catch (error) {
    hud.status = { kind: 'error', message: `This browser can't draw the game: it has neither WebGPU nor WebGL2 (${message(error)}).` }
    return
  }
  host.context = context
  context.onDeviceLost = (reason) => deviceLost(host, reason)
  const renderer = Quads.create(context.renderer)
  const level = startLevel(options)
  let assets: Assets.Assets
  const stopWatching = watchProgress(host, level)
  const loader = Texture.createLoader(renderer)
  try {
    assets = await Assets.load(level, loader, audio)
  } catch (error) {
    hud.status = { kind: 'error', message: message(error) }
    return
  } finally {
    stopWatching()
    Texture.disposeLoader(loader)
  }
  await voice
  host.assets = assets

  const game = makeGame(host, level, assets)
  hud.muted = audio.mixer.isMuted
  hud.musicOff = audio.mixer.isMusicOff
  // NOTE: Swift's `audio.start()` here is the boot's: the web may only start audio inside a tap.

  const driver = FrameDriver.create(renderer)
  if (options.noGlowLayer) renderer.glowLayersEnabled = false
  driver.logsDisplayRate = options.logFps
  const scene = PlayScene.create(game, hud, audio, options)
  scene.driver = driver
  driver.scene = PlayScene.gameScene(scene)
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

/** An error's message, for the error card and the log. */
function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** The GPU went away: nothing will draw again, so the loop stops and the boot asks for a reload. */
function deviceLost(host: GameHost, reason: string): void {
  if (host.driver !== null) FrameDriver.stop(host.driver)
  host.hud.status = { kind: 'error', message: `The graphics went away (${reason}).` }
  if (host.onDeviceLost !== null) {
    host.onDeviceLost(reason)
    return
  }
  console.error(`[render] The GPU was lost (${reason}). Nothing more will draw; reload the page.`)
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
  // NOTE: as at Swift HEAD, `?level=dragonBoss&ending` knocks out a dragon too (the reference
  // capture patched it to `skipToTheFinale`, which HEAD's App didn't know).
  const dragons = DragonStory.fromStory(game.story)
  if (dragons !== null) DragonStory.skipToTheKnockOut(dragons)
  return game
}

/** A level is over: if another follows, load it while she floats between worlds. */
function levelEnded(host: GameHost, level: Level.Level, outcome: Story.LevelOutcome): void {
  if (outcome !== 'completed') return
  const next = LevelRegistry.next(level)
  if (next === null) {
    console.log(`[level] ${level.id} completed: it's the last level, so she stays between worlds`)
    return
  }
  console.log(`[level] ${level.id} completed: loading ${next.id} while she floats between worlds`)
  void loadNext(host, next, host.loadGeneration)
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
  void loadNext(host, level, host.loadGeneration, true)
}

/**
 * Loads `level`'s files (reusing the shared sprites) and queues its game on the scene, to take
 * over once she has floated between worlds or, with `now`, straight away. Dropped if another
 * load was asked for since (`generation`). The render scale doesn't sample while it loads (the
 * hitches are the loading, not the GPU); the old level's textures are freed once the new one
 * has taken over.
 */
async function loadNext(host: GameHost, level: Level.Level, generation: number, now = false): Promise<void> {
  const scene = host.scene
  const driver = host.driver
  if (host.context === null || scene === null || driver === null) return
  if (scene.renderScale !== null) RenderScale.setPaused(scene.renderScale, true)
  const loader = Texture.createLoader(driver.renderer)
  let assets: Assets.Assets
  try {
    assets = await Assets.load(level, loader, host.audio, host.assets)
  } catch (error) {
    console.log(`[level] couldn't load ${level.id}: ${message(error)}; she stays where she is`)
    if (scene.renderScale !== null) RenderScale.setPaused(scene.renderScale, false)
    return
  } finally {
    Texture.disposeLoader(loader)
  }
  if (generation !== host.loadGeneration) {
    disposeAssets(assets, host.assets)
    return
  }
  const old = host.assets
  host.assets = assets
  PlayScene.queueNextLevel(scene, now, () => {
    const game = makeGame(host, level, assets)
    // The old level is never drawn again: the scene swaps it out as this returns.
    if (old !== null) disposeAssets(old, assets)
    return game
  })
}

/**
 * Frees the GPU textures of `old` that `kept` doesn't share (the fairy, the elf, Twinkle, the
 * wings and the objects carry over). iOS let ARC free them.
 *
 * NOTE: this is the world package's `Assets.dispose(old, kept)`, which its skeleton doesn't have
 * yet (and only it can reach the level's own textures). Until it lands this frees nothing; at the
 * merge the body becomes `Assets.dispose(old, kept)`.
 */
function disposeAssets(old: Assets.Assets, kept: Assets.Assets | null): void {
  void old
  void kept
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

/**
 * Reports the start level's downloads to `onLoadProgress` as they finish (web only: the loading
 * card's progress). It watches the page's resource timing for the level's files (`Assets`'
 * required files and the optional ones that are there); returns the function that stops it.
 */
function watchProgress(host: GameHost, level: Level.Level): () => void {
  const report = host.onLoadProgress
  if (report === null || typeof PerformanceObserver === 'undefined') return noop
  const wanted = new Set<string>()
  const files = Assets.requiredFiles(level).concat(Assets.optionalFiles(level))
  for (const f of files) {
    const path = `${f.folder}/${f.name}.${f.ext}`
    if (Bundle.has(path)) wanted.add(new URL(Bundle.url(path), document.baseURI).href)
  }
  const total = wanted.size
  let done = 0
  report(0, total)
  performance.setResourceTimingBufferSize(1000)
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!wanted.delete(entry.name)) continue
      done += 1
      report(done, total)
    }
  })
  observer.observe({ type: 'resource' })
  return () => observer.disconnect()
}

function noop(): void {}
