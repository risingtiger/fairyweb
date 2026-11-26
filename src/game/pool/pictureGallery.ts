// Port of FairyWings/Game/Pool/PictureGallery.swift

// A page of the reading pool's pictures over the game, for checking the art and the moves
// (`?pictures`, `?picturesPage=n`): 12 phrases a page, each its picture with its first two near
// misses beside it, smaller. Without a page it turns over every 6 seconds; it logs each page's
// phrases once.

import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Phrases from './phrases'
import type * as SkySight from './skySight'
import type * as SkySightArt from './skySightArt'
import * as SkySights from './skySights'
import * as SkySightsFigures from './skySightsFigures'

export const columns = 3
export const rows = 4

export function perPage(): number {
  return columns * rows
}

export function pages(): number {
  return Math.trunc((Phrases.all.length + perPage() - 1) / perPage())
}

/** The page last logged (−1: none yet). */
let printed = -1

/** Draws the page (`page` null: turning over every 6 s of `t`) in its own screen view. */
export function draw(r: Quads.Quads, t: number, page: number | null, art: SkySightArt.SkySightArt | null): void {
  const n = pages()
  const shown = page === null ? Math.trunc(t / 6) % n : ((page % n) + n) % n
  const w = Quads.screenWidth(r)
  const h = 1080
  Quads.setView(r, 0, 0, w, h)
  Quads.shape(r, Shape.box, 0, 0, w, h, BACKDROP, 0.9, Blend.alpha, 1)
  const cw = w / columns
  const ch = h / rows
  const first = shown * perPage()
  if (printed !== shown) logPage(shown, first, n)
  for (let k = 0; k < perPage() && first + k < Phrases.all.length; k++) {
    const phrase = Phrases.all[first + k]
    const cx = -w / 2 + ((k % columns) + 0.5) * cw
    const top = -h / 2 + Math.trunc(k / columns) * ch
    Quads.shape(r, Shape.box, cx, top + ch / 2, cw - 8, ch - 8, Color.WHITE, 0.06, Blend.alpha, 0.1)
    const feet = top + ch - 16
    put(r, phrase.picture, cx - 0.2 * cw, feet, 0.55 * cw, ch - 30, t, art)
    for (let i = 0; i < Math.min(2, phrase.decoys.length); i++) {
      put(r, phrase.decoys[i], cx + (0.2 + 0.18 * i) * cw, feet - 0.25 * ch * (1 - i), 0.17 * cw, 0.42 * ch, t, art)
    }
  }
}

/** Logs the page's phrases (once a page: event time). */
function logPage(page: number, first: number, n: number): void {
  printed = page
  const ids = Phrases.all.slice(first, Math.min(first + perPage(), Phrases.all.length)).map((p) => p.id)
  console.log(`[pictures] page ${page + 1} of ${n}: ${ids.join(', ')}`)
}

/** `sight` with its feet at (x, y), as big as fits `w` × `h`. */
function put(
  r: Quads.Quads, sight: SkySight.SkySight, x: number, y: number, w: number, h: number, t: number,
  art: SkySightArt.SkySightArt | null,
): void {
  const e = SkySightsFigures.extent(sight, extent)
  const s = Math.min(w / Math.max(e.x, 1), h / Math.max(e.y, 1))
  SkySights.draw(r, sight, x, y, s, 1, t, art)
}

/** The page's backdrop (faded to 0.9). */
const BACKDROP = Color.rgb(44, 30, 80)
/** `put`'s scratch. */
const extent: Vec2 = { x: 0, y: 0 }
