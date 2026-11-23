// Port of FairyWings/App/LaunchOptions.swift
// SKELETON: signatures only
// The iOS launch arguments are URL query parameters here, under the same names:
// `?level=tree&autopilot&skipTalk&renderScale=0.75`. A flag is on when the parameter is present
// (any value); a valued option reads its value.
import { closed } from '../engine/core/closedRange'
import { notPorted } from '../game/notPorted'

/** Smallest and largest render scale the knob accepts. */
export const renderScaleRange = closed(0.5, 1)

/**
 * The launch options the app understands.
 *
 * - `level=<id>`: start in this level (an id in `LevelRegistry`: `meadow`, the first, `tree`,
 *   `treeFoot`, `clouds`, `castle`, `dragons`, or the shortcut `dragonBoss`) instead of the first; an
 *   unknown id is logged and the first level starts.
 * - `sentence=<id>`: start with this sentence (e.g. `a-red-box-with-dots`), ignoring the saved pick.
 * - `skipTalk`: the elf's and Crystal's lines (and Pip's intro on the tall tree) are cut short
 *   (skipped about a second in), for quick runs.
 * - `autopilot`: a script plays the whole story with synthetic input: `StoryAutopilot` in the
 *   meadow, `ClimbAutopilot` on the tall tree, and on through the levels that follow. Only levels
 *   with an autopilot (`Autopilots`) are played; on any other the app says so and leaves the
 *   controls to you.
 * - `beatPause` (with `autopilot`): the game holds still for a moment at each story beat, so a
 *   screenshot can catch it.
 * - `fps`: logs, once a second, the frame rate really reached (`FrameDriver.logsDisplayRate`), with
 *   no overlay on screen.
 * - `renderScale=<0.5…1>`: drawable pixels per CSS pixel (1 = full resolution); pins the render
 *   scale (ARCHITECTURE "Render scale").
 * - `noGlowLayer`: draws the glow-layer quads inline at full resolution (for comparing).
 * - `touchPad`: keeps the touch pad (and the touch HUD) even with a game controller attached.
 * - `showGrownUps`, `showHelp`, `showStats`: open that HUD panel at launch (screenshots);
 *   `showPhrases`, `showSounds`: the reading pool's phrase table or phonics sounds window.
 * - `pictures`, `picturesPage=n`: every phrase's picture over the game (`PictureGallery`).
 * - `ending` (with `level=clouds`): skips Level 3's hopping and sounds; the wings are given at
 *   once and the ending plays (the flight away into the white).
 *   With `level=dragons`: the first dragon is knocked out at once (the gems, the potion, the
 *   reading and the new wand follow).
 *
 * NOTE: `-logStats` (the renderer's numbers once a second and each phase's peaks, `PhaseStats`)
 * is not ported.
 */
export type LaunchOptions = {
  level: string | null
  sentence: string | null
  skipTalk: boolean
  autopilot: boolean
  /** Only with `autopilot`. */
  beatPause: boolean
  /** The `fps` parameter (Swift `logFps`, launch argument `-fps`). */
  logFps: boolean
  /** Clamped to `renderScaleRange`; 1 when absent or not a number. */
  renderScale: number
  noGlowLayer: boolean
  touchPad: boolean
  showGrownUps: boolean
  showPhrases: boolean
  showSounds: boolean
  showHelp: boolean
  showStats: boolean
  /**
   * Draws the reading pool's pictures over the game (`pictures`), on one page
   * (`picturesPage=n`, from 1; stored from 0; it turns `pictures` on) or turning over (null).
   */
  pictures: boolean
  picturesPage: number | null
  ending: boolean
}

/**
 * Reads the options from a URL query string (`'?level=tree&autopilot'`; the leading `?` is
 * optional). Swift `LaunchOptions(arguments:)` with the process arguments as its default; here
 * the page's `location.search` is the default (tests pass their own string; '' gives every default).
 */
export function create(search: string = location.search): LaunchOptions {
  void search
  return notPorted('LaunchOptions.init')
}
