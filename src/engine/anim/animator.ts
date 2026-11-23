// Port of FairyWings/Engine/Anim/Animator.swift
import type { Clip } from './spriteSheet'

/**
 * Plays clips from a sprite sheet (spec 3.1 playback rules).
 *
 * A clip has a time t, advanced by dt × rate. The step is floor(t × fps). Looping clips show
 * step mod frameCount; one-shot clips hold the last frame and report `isFinished` once the step
 * reaches the frame count. Playing the clip that is already playing doesn't restart it unless you
 * ask. Swift's is a value type: copy one with `copy`, never by assigning the record.
 */
export type Animator = {
  /** The clip playing now. Read only (switch with `play`). */
  clip: Clip
  /** Seconds into the clip (already scaled by the playback rate). Read only. */
  time: number
  /** Playback speed multiplier (1 = the clip's own fps). */
  rate: number
  /** Mirror when drawing (the art faces right; flip to face left). */
  flip: boolean
  /** True on the step the shown frame index changed (for footsteps on contact frames). Read only. */
  frameChanged: boolean
}

export function create(clip: Clip): Animator {
  return { clip, time: 0, rate: 1, flip: false, frameChanged: false }
}

/** Copies every field of `from` into `into` (Swift's struct assignment). */
export function copy(from: Animator, into: Animator): Animator {
  into.clip = from.clip
  into.time = from.time
  into.rate = from.rate
  into.flip = from.flip
  into.frameChanged = from.frameChanged
  return into
}

/** Switches to `clip`. Does nothing if it's already playing (equal clips count), unless `restart` is true. */
export function play(a: Animator, clip: Clip, restart = false): void {
  if (!restart && sameClip(clip, a.clip)) return
  a.clip = clip
  a.time = 0
  a.frameChanged = true
}

/** Advances by `dt` seconds × `rate`. */
export function update(a: Animator, dt: number): void {
  const before = step(a)
  a.time += dt * a.rate
  a.frameChanged = step(a) !== before
}

/** floor(t × fps). */
export function step(a: Animator): number {
  return Math.floor(a.time * a.clip.fps)
}

/** Index within the clip's frame list of what's shown now. */
export function index(a: Animator): number {
  const n = a.clip.frames.length
  if (!(n > 0)) return 0
  const s = step(a)
  return a.clip.loop ? s % n : Math.min(s, n - 1)
}

/** The sheet frame shown now (−1 if the clip is empty). */
export function frame(a: Animator): number {
  return a.clip.frames.length === 0 ? -1 : a.clip.frames[index(a)]
}

/** One-shot clips: true once every frame has been shown for its full time. Looping: never. */
export function isFinished(a: Animator): boolean {
  return !a.clip.loop && step(a) >= a.clip.frames.length
}

/** Swift's `Clip ==`: every field equal (the same record is the quick case). */
function sameClip(a: Clip, b: Clip): boolean {
  if (a === b) return true
  if (a.name !== b.name || a.fps !== b.fps || a.loop !== b.loop || a.frames.length !== b.frames.length) return false
  for (let i = 0; i < a.frames.length; i++) {
    if (a.frames[i] !== b.frames[i]) return false
  }
  return true
}
