// Port of FairyWings/HUD/EndingVeil.swift
// The end of the game (the finale's last moments): the whole screen — the game and the HUD — fades
// and blurs out as `progress` goes 0 → 1. The game view and the HUD blur (`blurRadius`, up to
// `maxBlur` of a full blur; on the web one backdrop filter over both, see hudView.ts); this lays a
// soft dusk over everything, up to `maxFade`. It never takes a touch.
import * as Dom from './dom'

/** A full blur's radius, points. */
export const fullBlur = 30
/** The blur at the end: this share of a full blur. */
export const maxBlur = 0.8
/** The dusk over it at the end (its opacity). */
export const maxFade = 0.35
/** The dusk's colour: the deep violet of the space between worlds, rgb(20, 10, 46) (`--hud-dusk`). */
export const dusk = 'rgb(20, 10, 46)'

/** How much to blur the screen at `progress` (0 … 1), points. */
export function blurRadius(progress: number): number {
  return Math.min(1, Math.max(0, progress)) * maxBlur * fullBlur
}

/** The dusk's opacity at `progress`. */
export function fade(progress: number): number {
  return Math.min(1, Math.max(0, progress)) * maxFade
}

export type EndingVeil = {
  readonly root: HTMLElement
}

/** The dusk layer (full screen, safe area and all). Its opacity is written by `HudView`. */
export function create(): EndingVeil {
  return { root: Dom.el('div', 'hud-dusk hud-off') }
}
