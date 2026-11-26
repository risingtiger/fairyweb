// Port of FairyWings/HUD/HudArt.swift
// The HUD's painted pictures (`sprites/hud`, made by the asset pipeline): the star of the star row
// and the touch pad's icons for the help panel. The Swift reads each once and returns nil when it
// isn't in the bundle (the HUD then draws a vector stand-in); here the browser loads and caches
// the image from its URL, and a picture missing from the asset index throws (`Bundle.url`): they
// all ship.
import * as Bundle from '../engine/core/bundle'

export const folder = 'sprites/hud'

/** The URL of `sprites/hud/<name>.png`. */
export function image(name: string): string {
  return Bundle.url(`${folder}/${name}.png`)
}
