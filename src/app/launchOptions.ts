// Port of FairyWings/App/LaunchOptions.swift
// The iOS launch arguments are URL query parameters here, under the same names:
// `?level=tree&autopilot&skipTalk&renderScale=0.75`. A flag is on when the parameter is present
// (any value); a valued option reads its value. `webgl` (the WebGL2 fallback) and `demo` (the
// engine demos) are the web's own.
import { closed } from '../engine/core/closedRange'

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
 *   reading and the new wand follow). With `level=dragonBoss`: straight to the finale (Rhonoa
 *   coming; NOTE: HEAD's Swift App knocked out a dragon here: the reference capture's patch 3).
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
  /**
   * `renderScale` was given (a number): it pins the scale. Without it the web's render-scale
   * governor decides (`RenderScale`; iOS had no governor, so this has no Swift counterpart).
   */
  renderScalePinned: boolean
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
  /** `webgl`: the WebGL2 fallback even where WebGPU is available (web only). */
  webgl: boolean
  /** `demo=<name>`: an engine demo instead of the game (web only; `app/main.ts` routes it). */
  demo: string | null
}

/**
 * Reads the options from a URL query string (`'?level=tree&autopilot'`; the leading `?` is
 * optional). Swift `LaunchOptions(arguments:)` with the process arguments as its default; here
 * the page's `location.search` is the default (tests pass their own string; '' gives every default).
 */
export function create(search: string = location.search): LaunchOptions {
  const params = new URLSearchParams(search)
  const has = (name: string): boolean => params.has(name)
  const autopilot = has('autopilot')
  const scale = number(params.get('renderScale'))
  const page = integer(params.get('picturesPage'))
  return {
    level: value(params.get('level')),
    sentence: value(params.get('sentence')),
    skipTalk: has('skipTalk'),
    autopilot,
    beatPause: autopilot && has('beatPause'),
    logFps: has('fps'),
    renderScale: scale === null ? 1 : Math.min(Math.max(scale, renderScaleRange.lowerBound), renderScaleRange.upperBound),
    renderScalePinned: scale !== null,
    noGlowLayer: has('noGlowLayer'),
    touchPad: has('touchPad'),
    showGrownUps: has('showGrownUps'),
    showPhrases: has('showPhrases'),
    showSounds: has('showSounds'),
    showHelp: has('showHelp'),
    showStats: has('showStats'),
    pictures: has('pictures') || page !== null,
    picturesPage: page === null ? null : page - 1,
    ending: has('ending'),
    webgl: has('webgl'),
    demo: value(params.get('demo')),
  }
}

/** A valued option's value: null when absent or empty (Swift: an argument with nothing after it). */
function value(raw: string | null): string | null {
  return raw === null || raw === '' ? null : raw
}

/** Swift `Double(_:)`: a number, or null for anything that isn't one. */
function number(raw: string | null): number | null {
  if (raw === null || raw.trim() !== raw || raw === '') return null
  const n = Number(raw)
  return Number.isNaN(n) ? null : n
}

/** Swift `Int(_:)`: an optionally signed run of digits, or null. */
function integer(raw: string | null): number | null {
  if (raw === null || !/^[+-]?\d+$/.test(raw)) return null
  return Number(raw)
}
