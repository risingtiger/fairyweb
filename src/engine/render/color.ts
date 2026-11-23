// Port of FairyWings/Engine/Render/Color.swift
// `Blend` lives in shape.ts. `packed(_ blend)` has no function here: `Quads` premultiplies the
// colour (× the call's alpha) straight into the instance buffer when it writes a quad.
import { hslToRGB } from '../core/math'

/** A straight (not premultiplied) colour, components 0…1, in gamma space. Never linearised. */
export type Color = { r: number; g: number; b: number; a: number }

const hslScratch = { r: 0, g: 0, b: 0 }

/** r, g, b are bytes 0–255, a is 0–1: exactly the spec's notation. */
export function rgba(r: number, g: number, b: number, a = 1): Color {
  return { r: r / 255, g: g / 255, b: b / 255, a }
}

/** Opaque, bytes 0–255. */
export function rgb(r: number, g: number, b: number): Color {
  return rgba(r, g, b, 1)
}

/** Spec hsl: h in turns (wrapping), s and l 0…1, a 0…1. */
export function hsl(h: number, s: number, l: number, a = 1): Color {
  return hslInto({ r: 0, g: 0, b: 0, a: 1 }, h, s, l, a)
}

/** From a hex number, e.g. 0xff9fe6 (opaque unless `alpha` says otherwise). */
export function hex(value: number, alpha = 1): Color {
  return rgba((value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff, alpha)
}

/** Swift's `static let`s: frozen, so a stray write cannot repaint every later draw. */
export const WHITE: Readonly<Color> = Object.freeze({ r: 1, g: 1, b: 1, a: 1 })
export const BLACK: Readonly<Color> = Object.freeze({ r: 0, g: 0, b: 0, a: 1 })
export const CLEAR: Readonly<Color> = Object.freeze({ r: 0, g: 0, b: 0, a: 0 })

// The four below make a new Color: load time and constants only.

/** Same colour, alpha replaced. */
export function withAlpha(c: Color, a: number): Color {
  return { r: c.r, g: c.g, b: c.b, a }
}

/** Alpha × k. */
export function faded(c: Color, k: number): Color {
  return { r: c.r, g: c.g, b: c.b, a: c.a * k }
}

/** Straight blend of every component. */
export function lerp(a: Color, b: Color, t: number): Color {
  return lerpInto({ r: 0, g: 0, b: 0, a: 0 }, a, b, t)
}

/** rgb moved t toward white, alpha kept. */
export function whitened(c: Color, t: number): Color {
  return whitenedInto({ r: 0, g: 0, b: 0, a: 0 }, c, t)
}

// Frame path: write into a caller-owned scratch Color and return it.

export function set(out: Color, r: number, g: number, b: number, a: number): Color {
  out.r = r
  out.g = g
  out.b = b
  out.a = a
  return out
}

export function copy(from: Color, into: Color): Color {
  return set(into, from.r, from.g, from.b, from.a)
}

export function withAlphaInto(out: Color, c: Color, a: number): Color {
  return set(out, c.r, c.g, c.b, a)
}

export function fadedInto(out: Color, c: Color, k: number): Color {
  return set(out, c.r, c.g, c.b, c.a * k)
}

export function lerpInto(out: Color, a: Color, b: Color, t: number): Color {
  return set(out, a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t)
}

export function whitenedInto(out: Color, c: Color, t: number): Color {
  return set(out, c.r + (1 - c.r) * t, c.g + (1 - c.g) * t, c.b + (1 - c.b) * t, c.a)
}

export function hslInto(out: Color, h: number, s: number, l: number, a = 1): Color {
  hslToRGB(h, s, l, hslScratch)
  return set(out, hslScratch.r, hslScratch.g, hslScratch.b, a)
}
