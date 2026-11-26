// Port of FairyWings/Game/Clouds/TwinkleFairy.swift (HoverLoop)
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import type * as ClosedRange from '../../engine/core/closedRange'
import { f32, f32Add } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'

/** Frames per second. */
export const fps = 8
/** The blink comes round every this many seconds. */
export const blinkEvery: ClosedRange.ClosedRange = closed(2.5, 5.5)

/**
 * A looping hover animation (docs/level3/prompt-hover.md): its frames in order, played at `fps`,
 * with the blink (a copy of the first frame with the eyes shut) shown in place of the first frame
 * every few seconds. The castle's Pip and Twinkle hovering.
 */
export type HoverLoop = {
  readonly frames: readonly number[]
  readonly blink: number
  /** The loop's clock (a Swift `Float`), when the next blink is due, whether it shows. */
  t: number
  blinkAt: number
  blinking: boolean
  rng: Rng.Rng
}

/** Swift's `rng.range` over `blinkEvery`, in `Float`. */
function nextBlink(rng: Rng.Rng): number {
  const lo = blinkEvery.lowerBound
  return f32(lo + f32(f32(blinkEvery.upperBound - lo) * Rng.next(rng)))
}

/** The loop `hover-1` … `hover-8` and `hover-blink` of `sheet`, or null when it lacks any of them. Load time. */
export function create(sheet: SpriteSheet.SpriteSheet | null, seed: number): HoverLoop | null {
  if (sheet === null) return null
  const frames: number[] = []
  for (let i = 1; i <= 8; i++) {
    const f = SpriteSheet.frame(sheet, `hover-${i}`)
    if (f !== null) frames.push(f)
  }
  const blink = SpriteSheet.frame(sheet, 'hover-blink')
  if (frames.length !== 8 || blink === null) return null
  const rng = Rng.create(seed)
  return { frames, blink, t: 0, blinkAt: nextBlink(rng), blinking: false, rng }
}

function index(h: HoverLoop): number {
  return Math.trunc(f32(h.t * fps)) % h.frames.length
}

/** The frame shown now. */
export function frame(h: HoverLoop): number {
  const i = index(h)
  return i === 0 && h.blinking ? h.blink : h.frames[i]
}

export function step(h: HoverLoop, dt: number): void {
  const was = index(h)
  h.t = f32Add(h.t, dt)
  if (!(index(h) === 0 && was !== 0)) return
  h.blinking = h.t >= h.blinkAt
  if (h.blinking) h.blinkAt = f32(h.t + nextBlink(h.rng))
}
