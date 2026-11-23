// Port of FairyWings/Engine/Input/Pointer.swift

/**
 * The reading pointer for one simulation step, in screen space (world units centred on the
 * screen, x right, y down; the screen spans ±viewWidth/2 and ±540).
 */
export type PointerAim = {
  x: number
  y: number
  /** Where the current (or latest) press began. */
  pressX: number
  pressY: number
  /** True while the finger is down (or a quick tap happened since the last step). */
  pressed: boolean
  /** When the latest press began (seconds, `performance.now() / 1000` timebase). */
  pressedAt: number
}

/** A zeroed `PointerAim`, for the caller's reusable `out` record (load time). */
export function createPointerAim(): PointerAim {
  return { x: 0, y: 0, pressX: 0, pressY: 0, pressed: false, pressedAt: -Infinity }
}

/**
 * The primary touch for letters (spec 6.4): the first finger that lands in the sentence zone
 * (others there are ignored until it lifts). Positions are fractions of the view (u, v 0...1).
 * Fields are read-only outside this module (Swift `private(set)`).
 */
export type Pointer = {
  /** The touch being followed, if any. */
  touchID: number | null
  /** Position as fractions of the view, 0...1. */
  u: number
  v: number
  /** True while the finger touches. */
  pressed: boolean
  /** True while a finger is on the glass (same as `pressed` for touch). */
  inside: boolean
  /** Where and when the latest press began. */
  pressStartU: number
  pressStartV: number
  pressStartAt: number
  /** Counts presses, so a tap that began and ended between two steps is still seen once. */
  pressSerial: number
  seenSerial: number
}

export function create(): Pointer {
  return {
    touchID: null, u: 0.5, v: 0.5, pressed: false, inside: false,
    pressStartU: 0.5, pressStartV: 0.5, pressStartAt: -Infinity, pressSerial: 0, seenSerial: 0,
  }
}

/** A finger landed (u, v as fractions of the view). Ignored if another finger is already the pointer. */
export function began(p: Pointer, id: number, u: number, v: number, time: number): void {
  if (p.touchID !== null) return
  p.touchID = id
  p.u = u
  p.v = v
  p.pressed = true
  p.inside = true
  p.pressStartU = u
  p.pressStartV = v
  p.pressStartAt = time
  p.pressSerial += 1
}

/** The pointer's finger moved (it keeps tracking even off the edge). */
export function moved(p: Pointer, id: number, u: number, v: number): void {
  if (id !== p.touchID) return
  p.u = u
  p.v = v
}

/** The pointer's finger lifted (or was cancelled). */
export function ended(p: Pointer, id: number): void {
  if (id !== p.touchID) return
  p.touchID = null
  p.pressed = false
  p.inside = false
}

/** Drops the pointer (e.g. the app lost focus). */
export function reset(p: Pointer): void {
  p.touchID = null
  p.pressed = false
  p.inside = false
}

/**
 * This step's aim written into `out`; false (and `out` untouched) if nothing points (no finger
 * down and no new press since the last call). Call once per simulation step.
 * (`viewHeight` keeps its Swift default; before the required `out` it is reached by passing `undefined`.)
 */
export function takeAim(p: Pointer, viewWidth: number, viewHeight = 1080, out: PointerAim): boolean {
  const fresh = p.pressSerial !== p.seenSerial
  if (!p.inside && !fresh) return false
  p.seenSerial = p.pressSerial
  out.x = (p.u - 0.5) * viewWidth
  out.y = (p.v - 0.5) * viewHeight
  out.pressX = (p.pressStartU - 0.5) * viewWidth
  out.pressY = (p.pressStartV - 0.5) * viewHeight
  out.pressed = p.pressed || fresh
  out.pressedAt = p.pressStartAt
  return true
}
