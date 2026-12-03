// Port of FairyWings/HUD/HudModel.swift
// `SentenceOption`, declared in HudModel.swift, has members of its own: hud/sentenceOption.ts.
import * as BattleSettings from '../game/config/battleSettings'
import * as PhonicsSettings from '../game/config/phonicsSettings'
import * as PhraseSettings from '../game/pool/phraseSettings'
import type * as SentenceOption from './sentenceOption'

/** One level the grown-up can jump straight to from the grown-ups panel. */
export type LevelOption = {
  /** The level's id (`Level.id`), e.g. `tree`. */
  readonly id: string
  /** What the grown-up sees, e.g. "Level 2: The tall tree". */
  readonly title: string
}

/**
 * The numbers the stats overlay shows. The game refreshes them about four times a second.
 * NOTE: Swift's `gpuMs` (GPU time per frame) is not here: the web has no portable GPU timer
 * (docs/engine/logic.md, `FrameStats`).
 */
export type HudStats = {
  /** Frames per second, averaged over half a second. */
  fps: number
  /** CPU time per frame (sim + encode), milliseconds. */
  cpuMs: number
  /** Quad instances drawn last frame. */
  quads: number
  /** Draw calls last frame. */
  draws: number
  /** Live particles in the world pool. */
  particles: number
  /** The render-scale knob (1.0 = full resolution). */
  renderScale: number
  /** The drawable size, e.g. "2732×2048". */
  resolution: string
  /** The player's state name, e.g. "run". */
  playerState: string
  /** The player's x position, world units. */
  playerX: number
  /** How high her feet are above the ground, world units (up is positive here). */
  playerHeight: number
}

/** Swift `HudStats()`: zeros, render scale 1, empty strings. */
export function createHudStats(): HudStats {
  return {
    fps: 0, cpuMs: 0, quads: 0, draws: 0, particles: 0, renderScale: 1, resolution: '', playerState: '', playerX: 0,
    playerHeight: 0,
  }
}

/**
 * Whether the game is still loading, running, or couldn't start.
 * - loading: the "Loading…" card.
 * - ready: the game is running: the in-game HUD shows.
 * - error: the "The game can't start" card, with the reason.
 */
export type Status = { kind: 'loading' } | { kind: 'ready' } | { kind: 'error'; message: string }

/** A rectangle in CSS pixels from the screen's top left (Swift `CGRect`). */
export type Rect = { x: number; y: number; width: number; height: number }

/** A size in CSS pixels (Swift `CGSize`). */
export type Size = { width: number; height: number }

/**
 * The smallest change in `flight` worth a redraw (the meter is 96 pt wide, so this is
 * well under a third of a point).
 */
export const flightStep = 0.003

/**
 * Everything the DOM HUD shows, patched by the game (at most once per frame) and read by the HUD,
 * which patches its elements from it once per frame (Swift: an `@Observable` class read by
 * `HudView`).
 *
 * The game owns the truth: it sets these fields and listens to the `on…` callbacks, which
 * the HUD calls when a grown-up or child presses one of its controls.
 *
 * NOTE: the companion app's fields (`companionEndpoint`, `companionStatus`,
 * `onCompanionEndpoint`, `setCompanionEndpoint`) are not ported: the companion link needs a
 * server (ARCHITECTURE "Not ported").
 */
export type HudModel = {
  /** Loading, ready or failed. */
  status: Status
  /** The controls help panel (top right, left of grown-ups) is open. */
  showHelp: boolean
  /** The stats overlay is showing. */
  showDebug: boolean
  /** The grown-ups panel (top right) is open. */
  showGrownUps: boolean
  /** The grown-up's choices of how the reading goes and how words are sounded out. */
  readonly phonics: PhonicsSettings.PhonicsSettings
  /**
   * The grown-up's say over the reading pool: each phrase's weight, difficulty and on/off,
   * the difficulty range and the sounds that fly at her (`PhrasePool` picks by it).
   */
  readonly pool: PhraseSettings.PhraseSettings
  /** The grown-up's choices for Level 4's dragon fights (minor dragon count and boss spelling words). */
  readonly battle: BattleSettings.BattleSettings
  /** The big "Reading challenge phrases" table is open. */
  showPhrases: boolean
  /** The "Select phonics sounds" list is open. */
  showSounds: boolean
  /**
   * The way the level playing now reads its challenges until the grown-up picks one
   * (`Story.readingMode`; the game sets it as each level starts).
   */
  levelReadingMode: PhonicsSettings.ReadingMode
  /** The numbers in the stats overlay (replace with `setStats`). */
  readonly stats: HudStats
  /**
   * Where the wing badge is (CSS pixels from the screen's top left; empty while it's hidden), and
   * the whole screen's size, kept up to date by the HUD's layout so the game can put things
   * beside the badge (Level 3's prize wings).
   */
  wingBadgeFrame: Rect
  screenSize: Size
  /** The name of the wings she owns, e.g. "Purple Wings"; empty hides the wing badge. */
  wingName: string
  /** She is wearing the wings (rather than having put them away). */
  wingsWorn: boolean
  /** Flight time left as a fraction 0…1 for limited wings; −1 hides the flight meter (see `setFlight`). */
  flight: number
  /** How many stars she has earned. Always between 0 and `starGoal`: change it with `setStars`. */
  readonly stars: number
  /**
   * How many stars there are to earn: one per word of the sentence. Change it with
   * `setStarGoal` (lowering it lowers `stars` too if needed).
   */
  readonly starGoal: number
  /**
   * How many orbs of light she has collected (the clouds' sound challenges), shown as a number
   * beside the ✓; −1 hides it.
   */
  orbs: number
  /** All sound except the voice is off. */
  muted: boolean
  /** Music only is off. */
  musicOff: boolean
  /**
   * Every sentence any level can read (each word order of each phrase of the reading pool,
   * and the tree's last lines), looked up for the one up now (`selectedSentence`).
   */
  hintSentences: SentenceOption.SentenceOption[]
  /** The id of the sentence up now. */
  sentenceId: string
  /** The sentence is up, so it can't change for this challenge. */
  sentenceLocked: boolean
  /** She hasn't read every word yet, so the grown-ups panel offers to skip the reading. */
  canSkipReading: boolean
  /** Every level in play order, for the grown-ups panel's "Go to a level". */
  levels: LevelOption[]
  /** The id of the level playing now (or loading, once the grown-up picked it). */
  levelId: string
  /**
   * The on-screen touch controls are in use (rather than a keyboard or game controller).
   * Keyboard hints only show when this is false.
   */
  touch: boolean
  /**
   * The word she's spelling (the final dragon), small beside the ✓ for the grown-up to read out,
   * with the ✗ beside it; null: neither shows.
   */
  spellWord: string | null
  /** How many of its letters she has done. */
  spellLetter: number
  /** A line of talk still without its recording, shown on the screen, and who says it. */
  caption: string | null
  captionWho: string | null
  /** The elf is talking, so the "Skip talking" button shows. */
  talking: boolean
  /** The screen is taller than it is wide, so the "turn sideways" card shows. */
  isPortrait: boolean
  /**
   * How far the game's ending has faded and blurred everything out: 0 while playing … 1 at the
   * end (`EndingVeil`).
   */
  ending: number
  /**
   * How far the game has faded and blurred out to white (Level 3's scene changes and end): 0 …
   * 1. Over the game only; the HUD stays clear.
   */
  whiteout: number
  /** The grown-up pressed the ✓ ("ok") button. Default: nothing. */
  onOk: () => void
  /** The grown-up pressed the ✗ ("not quite") button. */
  onNo: () => void
  /** The Sound switch changed. The model has already flipped `muted`; read it from there. */
  onSound: () => void
  /** The Music switch changed. The model has already flipped `musicOff`; read it from there. */
  onMusic: () => void
  /** The grown-up pressed "Skip talking". */
  onSkip: () => void
  /** The grown-up pressed "Skip the reading" in the grown-ups panel. */
  onSkipReading: () => void
  /** The Stats switch changed. The model has already flipped `showDebug`; read it from there. */
  onStats: () => void
  /** The grown-up asked to go straight to a level (its id). The model has already set `levelId`. */
  onLevel: (id: string) => void
}

/**
 * A model with every field at its Swift default and the callbacks doing nothing.
 *
 * Defaults: status loading; showHelp, showDebug, showGrownUps, showPhrases, showSounds false;
 * levelReadingMode 'wholeSentence'; stats `createHudStats()`; wingBadgeFrame and screenSize all zero;
 * wingName ''; wingsWorn false; flight −1; stars, starGoal 0; orbs −1; muted, musicOff false;
 * hintSentences []; sentenceId ''; sentenceLocked false; canSkipReading true; levels []; levelId '';
 * touch true; spellWord null; spellLetter 0; caption, captionWho null; talking false; isPortrait
 * false; ending, whiteout 0; every `on…` callback does nothing.
 */
export function create(
  phonics: PhonicsSettings.PhonicsSettings = PhonicsSettings.create(),
  pool: PhraseSettings.PhraseSettings = PhraseSettings.create(),
  battle: BattleSettings.BattleSettings = BattleSettings.create(),
): HudModel {
  return {
    status: { kind: 'loading' },
    showHelp: false,
    showDebug: false,
    showGrownUps: false,
    phonics,
    pool,
    battle,
    showPhrases: false,
    showSounds: false,
    levelReadingMode: 'wholeSentence',
    stats: createHudStats(),
    wingBadgeFrame: { x: 0, y: 0, width: 0, height: 0 },
    screenSize: { width: 0, height: 0 },
    wingName: '',
    wingsWorn: false,
    flight: -1,
    stars: 0,
    starGoal: 0,
    orbs: -1,
    muted: false,
    musicOff: false,
    hintSentences: [],
    sentenceId: '',
    sentenceLocked: false,
    canSkipReading: true,
    levels: [],
    levelId: '',
    touch: true,
    spellWord: null,
    spellLetter: 0,
    caption: null,
    captionWho: null,
    talking: false,
    isPortrait: false,
    ending: 0,
    whiteout: 0,
    onOk: nothing,
    onNo: nothing,
    onSound: nothing,
    onMusic: nothing,
    onSkip: nothing,
    onSkipReading: nothing,
    onStats: nothing,
    onLevel: nothingFor,
  }
}

function nothing(): void {}

function nothingFor(_id: string): void {}

/** The fields only the setters below may write (they are `readonly` everywhere else). */
type Counts = { stars: number; starGoal: number; stats: HudStats }

function counts(hud: HudModel): Counts {
  return hud as Counts
}

/** Sets `stars`, clamped to 0…`starGoal` (the Swift setter). */
export function setStars(hud: HudModel, value: number): void {
  counts(hud).stars = Math.min(Math.max(0, value), hud.starGoal)
}

/** Sets `starGoal` (at least 0), lowering `stars` to it if needed (the Swift setter). */
export function setStarGoal(hud: HudModel, value: number): void {
  const c = counts(hud)
  c.starGoal = Math.max(0, value)
  c.stars = Math.min(c.stars, c.starGoal)
}

/** The way the reading challenges go now: the grown-up's pick, else the level's own. */
export function readingMode(hud: HudModel): PhonicsSettings.ReadingMode {
  return PhonicsSettings.modeLevelDefault(hud.phonics, hud.levelReadingMode)
}

/** The sentence up now, if the id matches one of `hintSentences`. */
export function selectedSentence(hud: HudModel): SentenceOption.SentenceOption | null {
  for (const sentence of hud.hintSentences) if (sentence.id === hud.sentenceId) return sentence
  return null
}

// Things the game calls

/**
 * A new level is about to start: everything that belongs to one level (stars, the sentence
 * and its lock, the reading, talking, the wings badge and the flight meter) goes back to how
 * a new model starts. The settings, the open panels, the stats and the sentence list stay.
 */
export function resetForNewLevel(hud: HudModel): void {
  hud.ending = 0
  hud.whiteout = 0
  hud.orbs = -1
  setStarGoal(hud, 0)
  setStars(hud, 0)
  hud.sentenceId = ''
  hud.sentenceLocked = false
  hud.canSkipReading = true
  hud.talking = false
  hud.spellWord = null
  hud.spellLetter = 0
  hud.caption = null
  hud.captionWho = null
  hud.wingName = ''
  hud.wingsWorn = false
  hud.flight = -1
}

/**
 * Sets the flight meter, but only changes `flight` when it moved by more than `flightStep` (or
 * when it shows or hides, or lands exactly on 0 or 1). Call it every frame while she flies.
 */
export function setFlight(hud: HudModel, value: number): void {
  if (value < 0) {
    if (hud.flight >= 0) hud.flight = -1
    return
  }
  const next = Math.min(value, 1)
  // Always land exactly on empty and full, however small the last step was.
  const atEnd = (next === 0 || next === 1) && next !== hud.flight
  if (hud.flight < 0 || atEnd || Math.abs(next - hud.flight) > flightStep) hud.flight = next
}

/**
 * Replaces the stats, but only if something changed (so no redraw when nothing moved). Copies
 * `value`'s fields into `stats` (never keeps the record: the caller may reuse it).
 */
export function setStats(hud: HudModel, value: HudStats): void {
  if (sameStats(hud.stats, value)) return
  const s = counts(hud).stats
  s.fps = value.fps
  s.cpuMs = value.cpuMs
  s.quads = value.quads
  s.draws = value.draws
  s.particles = value.particles
  s.renderScale = value.renderScale
  s.resolution = value.resolution
  s.playerState = value.playerState
  s.playerX = value.playerX
  s.playerHeight = value.playerHeight
}

/** Swift's synthesised `HudStats ==`. */
function sameStats(a: HudStats, b: HudStats): boolean {
  return a.fps === b.fps && a.cpuMs === b.cpuMs && a.quads === b.quads && a.draws === b.draws
    && a.particles === b.particles && a.renderScale === b.renderScale && a.resolution === b.resolution
    && a.playerState === b.playerState && a.playerX === b.playerX && a.playerHeight === b.playerHeight
}

// Things the HUD's controls call

/**
 * The grown-up asked to go straight to the level with this id (any time, even the one
 * playing now, which starts over). Does nothing for an id that isn't in `levels`.
 */
export function goToLevel(hud: HudModel, id: string): void {
  if (!hud.levels.some((level) => level.id === id)) return
  hud.levelId = id
  hud.onLevel(id)
}

/** Opens or closes the "Reading challenge phrases" table (the sounds list closes). */
export function togglePhrases(hud: HudModel): void {
  hud.showPhrases = !hud.showPhrases
  if (hud.showPhrases) hud.showSounds = false
}

/** Opens or closes the "Select phonics sounds" list (the phrase table closes). */
export function toggleSounds(hud: HudModel): void {
  hud.showSounds = !hud.showSounds
  if (hud.showSounds) hud.showPhrases = false
}

/**
 * The grown-up picked the way the reading challenges go, in every level from now on: the
 * challenge under way starts over that way at once.
 */
export function pickReadingMode(hud: HudModel, mode: PhonicsSettings.ReadingMode): void {
  if (hud.phonics.mode === mode) return
  PhonicsSettings.setMode(hud.phonics, mode)
}

/** The grown-up confirmed what she said ("ok"). */
export function grownUpOk(hud: HudModel): void {
  hud.onOk()
}

/** The grown-up said what she drew isn't right. */
export function grownUpNo(hud: HudModel): void {
  hud.onNo()
}

/** The Sound switch: on means not muted. Swift `setSound(on:)`. */
export function setSound(hud: HudModel, on: boolean): void {
  if (hud.muted !== on) return
  hud.muted = !on
  hud.onSound()
}

/** The Music switch: on means music plays (when sound is on). Swift `setMusic(on:)`. */
export function setMusic(hud: HudModel, on: boolean): void {
  if (hud.musicOff !== on) return
  hud.musicOff = !on
  hud.onMusic()
}

/** The Stats switch. */
export function setStatsShown(hud: HudModel, on: boolean): void {
  if (hud.showDebug === on) return
  hud.showDebug = on
  hud.onStats()
}

/** "Skip talking". */
export function skipTalking(hud: HudModel): void {
  hud.onSkip()
}

/** "Skip the reading": as if she had read the whole sentence. Does nothing once she has. */
export function skipReading(hud: HudModel): void {
  if (!hud.canSkipReading) return
  hud.onSkipReading()
}

/** Opens or closes the controls help panel. */
export function toggleHelp(hud: HudModel): void {
  hud.showHelp = !hud.showHelp
}

/** Opens or closes the grown-ups panel. */
export function toggleGrownUps(hud: HudModel): void {
  hud.showGrownUps = !hud.showGrownUps
}
