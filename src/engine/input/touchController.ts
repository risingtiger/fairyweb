// Port of FairyWings/Engine/Input/TouchController.swift
import { approach, TAU, type Vec2 } from '../core/math'
import * as Color from '../render/color'
import * as Quads from '../render/quads'
import { Blend, Shape } from '../render/shape'
import * as InputState from './inputState'

/** The white picture on a touch button, drawn with procedural shapes. */
export type TouchIcon = {
  /** Main shape and its size as a fraction of the button's diameter. */
  shape: Shape
  scale: number
  rotation: number
  param: number
  /** Optional little extra twinkles round it (count, each `Shape.sparkle`), for the magic buttons. */
  twinkles: number
}

export function createTouchIcon(shape: Shape, scale = 0.5, rotation = 0, param = 0, twinkles = 0): TouchIcon {
  return { shape, scale, rotation, param, twinkles }
}

/**
 * One round on-screen button. Distances are points from the screen's bottom-right corner to the
 * button's edge (inside the safe area). `action` is the game's action number.
 */
export type TouchButton = {
  action: number
  /** Diameter, points (drawn size; the touch target is at least `TouchLayout.minTarget`). */
  size: number
  right: number
  bottom: number
  ring: Color.Color
  glow: Color.Color
  icon: TouchIcon
  /** Hidden buttons don't draw or respond (e.g. Wings until she owns some). */
  isVisible: boolean
}

export function createTouchButton(
  action: number, size: number, right: number, bottom: number, ring: Color.Color, glow: Color.Color, icon: TouchIcon,
  isVisible = true,
): TouchButton {
  return { action, size, right, bottom, ring, glow, icon, isVisible }
}

/** The floating stick's feel and look. Points unless noted. */
export type StickConfig = {
  /** The stick zone: this fraction of the screen width from the left, below the sentence zone. */
  zoneWidth: number
  /** Base circle diameter and knob diameter. */
  diameter: number
  knobDiameter: number
  /** The knob moves up to this far from the centre; further drags the whole stick along. */
  reach: number
  /** No movement until the thumb is this far from the centre. */
  deadZone: number
  /** Walk below this deflection (fraction of reach), run at or beyond it. */
  runAt: number
  /** Pull down this far (fraction of reach), more down than across, to crouch. */
  downAt: number
  /**
   * Push up this far (fraction of reach) for the `up` action (if any): within `straightUp`
   * radians of straight up it's `up` alone (no walking); further round, to `upDiagonal` from
   * straight up, it's `up` with left or right (up-left, up-right); beyond that just left or right.
   */
  upAt: number
  straightUp: number
  upDiagonal: number
  /** Where the stick waits when untouched, from the bottom-left corner (inside the safe area). */
  restLeft: number
  restBottom: number
  /** Seconds the stick takes to glide back to rest. */
  returnTime: number
}

/** The Swift memberwise `StickConfig(…)`: every field defaulted; pass the ones to change. */
export function createStickConfig(changes: Partial<StickConfig> = {}): StickConfig {
  return {
    zoneWidth: 0.5,
    diameter: 136,
    knobDiameter: 66,
    reach: 64,
    deadZone: 12,
    runAt: 0.55,
    downAt: 0.6,
    upAt: 0.6,
    straightUp: Math.PI / 8,
    upDiagonal: (3 * Math.PI) / 8,
    restLeft: 140,
    restBottom: 140,
    returnTime: 0.25,
    ...changes,
  }
}

/** Which actions the stick holds. */
export type StickActions = {
  left: number
  right: number
  down: number
  run: number | null
  /** Held while the stick is pushed up (null: pushing up does nothing). */
  up: number | null
}

export function createStickActions(left: number, right: number, down: number, run: number | null, up: number | null = null): StickActions {
  return { left, right, down, run, up }
}

/** The whole pad's layout as data (the game's Controls config supplies one). */
export type TouchLayout = {
  stick: StickConfig
  stickActions: StickActions
  buttons: TouchButton[]
  /**
   * Touches that *begin* in this band at the top of the screen are reading touches (go to the
   * `Pointer`), points from the top (the top safe-area inset is added).
   */
  sentenceZoneHeight: number
  /** Smallest touch target diameter and the extra slop round each button, points. */
  minTarget: number
  hitSlop: number
  /** Seconds to fade the pad in or out. */
  fadeTime: number
}

export function createTouchLayout(
  stick: StickConfig = createStickConfig(), stickActions: StickActions, buttons: TouchButton[],
  sentenceZoneHeight = 300, minTarget = 72, hitSlop = 16, fadeTime = 0.3,
): TouchLayout {
  return { stick, stickActions, buttons, sentenceZoneHeight, minTarget, hitSlop, fadeTime }
}

/**
 * The on-screen touch pad for little thumbs: a floating stick on the left (it appears where the
 * thumb lands) and round buttons in a thumb arc at the bottom right. Multi-touch; each touch
 * belongs to whatever it began on until it lifts. Writes into an `InputState` with source `touch`.
 *
 * Feed it touches in points (`began`/`moved`/`ended`), call `update(tc, dt)` each frame for its
 * animations, and `draw(tc, r)` in the screen-space view. It hides itself while a gamepad is
 * connected (`setGamepadConnected`) or when the game asks (`setEnabled(tc, false)`, e.g. while reading).
 * Fields the Swift marks `private(set)` or `private` are read-only outside this module.
 */
export type TouchController = {
  /** The controller's own copy of the layout (the Swift struct is copied in; `setButtonVisible` edits it). */
  layout: TouchLayout
  readonly input: InputState.InputState
  /**
   * Set by the host from the gamepad: hides the pad and releases it. Read-only: the Swift `didSet`
   * lives in `setGamepadConnected`, the only way to change it.
   */
  readonly gamepadConnected: boolean
  /**
   * The game can fade the pad out (and release everything), e.g. while she is frozen reading.
   * Read-only: the Swift `didSet` lives in `setEnabled`, the only way to change it.
   */
  readonly isEnabled: boolean
  /**
   * Hide while a gamepad is connected (default). The demo turns this off so the pad stays
   * visible on a computer with a controller attached.
   */
  hidesWhenGamepadConnected: boolean
  /**
   * Draws little arrows round the stick for the six ways it points — left, up-left, up,
   * up-right, right and down — the one it's pushed lit up (the clouds, where the diagonals matter).
   */
  showsDirections: boolean
  /** Screen size and safe-area insets, points. */
  screenSize: Vec2
  insets: { top: number; left: number; bottom: number; right: number }
  // Stick state (points).
  stickTouch: number | null
  stickCentre: Vec2
  knob: Vec2
  drawnCentre: Vec2
  drawnKnob: Vec2
  stickGlow: number
  /** Which of the six direction arrows is lit (−1: none), and each one's glow. */
  stickDirection: number
  directionGlow: Float64Array
  /** −1...1 deflection, x right, y down (after the dead zone shaping it's in `stickStrength`). */
  stickVector: Vec2
  stickStrength: number
  // Buttons.
  buttonTouch: (number | null)[]
  buttonGlow: Float64Array
  fade: number
  lastTime: number
  time: number
}

/** This module's own writable view of the record: the `readonly` observed fields are written only here. */
type Mutable = { -readonly [K in keyof TouchController]: TouchController[K] }

/** Scratch for geometry on the frame path. */
const centreScratch: Vec2 = { x: 0, y: 0 }
const colorScratch: Color.Color = { r: 0, g: 0, b: 0, a: 0 }

// Pad colours. A Swift `.rgba(r, g, b, k * o)` is the opaque colour here with `k * o` passed as the alpha.
const STICK_HALO = Color.rgb(255, 140, 225)
const STICK_BASE = Color.rgb(70, 36, 130)
const STICK_SHEEN = Color.rgb(255, 170, 235)
const STICK_RIM = Color.rgb(255, 255, 255)
const STICK_TWINKLE = Color.rgb(255, 228, 250)
const ARROW_HALO = Color.rgb(255, 200, 120)
const ARROW_DISC = Color.rgba(70, 36, 130, 0.5)
const ARROW_DISC_LIT = Color.rgba(150, 70, 190, 0.85)
const ARROW = Color.rgba(255, 255, 255, 0.8)
const ARROW_LIT = Color.rgba(255, 240, 160, 1)
const KNOB_HALO = Color.rgb(255, 150, 230)
const KNOB_SHADOW = Color.rgb(60, 20, 90)
const KNOB = Color.rgb(199, 140, 255)
const KNOB_LIGHT = Color.rgb(255, 210, 244)
const KNOB_SHINE = Color.rgb(255, 255, 255)
const BUTTON_DISC = Color.rgb(110, 60, 190)
const BUTTON_SHINE = Color.rgb(255, 255, 255)

/** The Swift `init(layout:input:)`. Copies the layout, so one layout constant can feed several pads. */
export function create(layout: TouchLayout, input: InputState.InputState): TouchController {
  checkLayout(layout, input)
  const n = layout.buttons.length
  const tc: TouchController = {
    layout: copyLayout(layout),
    input,
    gamepadConnected: false,
    isEnabled: true,
    hidesWhenGamepadConnected: true,
    showsDirections: false,
    screenSize: { x: 1366, y: 1024 },
    insets: { top: 0, left: 0, bottom: 0, right: 0 },
    stickTouch: null,
    stickCentre: { x: 0, y: 0 },
    knob: { x: 0, y: 0 },
    drawnCentre: { x: 0, y: 0 },
    drawnKnob: { x: 0, y: 0 },
    stickGlow: 0,
    stickDirection: -1,
    directionGlow: new Float64Array(6),
    stickVector: { x: 0, y: 0 },
    stickStrength: 0,
    buttonTouch: new Array<number | null>(n).fill(null),
    buttonGlow: new Float64Array(n),
    fade: 1,
    lastTime: 0,
    time: 0,
  }
  restPoint(tc, tc.drawnCentre)
  restPoint(tc, tc.drawnKnob)
  restPoint(tc, tc.stickCentre)
  restPoint(tc, tc.knob)
  return tc
}

function checkLayout(layout: TouchLayout, input: InputState.InputState): void {
  const a = layout.stickActions
  InputState.checkAction(input, a.left)
  InputState.checkAction(input, a.right)
  InputState.checkAction(input, a.down)
  if (a.run !== null) InputState.checkAction(input, a.run)
  if (a.up !== null) InputState.checkAction(input, a.up)
  for (const b of layout.buttons) InputState.checkAction(input, b.action)
}

function copyLayout(l: TouchLayout): TouchLayout {
  return {
    ...l,
    stick: { ...l.stick },
    stickActions: { ...l.stickActions },
    buttons: l.buttons.map((b) => ({ ...b, icon: { ...b.icon } })),
  }
}

/** True when the pad responds to touches. */
export function isActive(tc: TouchController): boolean {
  return tc.isEnabled && !(tc.gamepadConnected && tc.hidesWhenGamepadConnected)
}

/** The Swift `gamepadConnected` setter and its `didSet`: connecting hides the pad and releases it. */
export function setGamepadConnected(tc: TouchController, connected: boolean): void {
  const oldValue = tc.gamepadConnected
  const writable: Mutable = tc
  writable.gamepadConnected = connected
  if (connected && !oldValue && tc.hidesWhenGamepadConnected) releaseAll(tc, tc.lastTime)
}

/** The Swift `isEnabled` setter and its `didSet`: disabling fades the pad out and releases everything. */
export function setEnabled(tc: TouchController, enabled: boolean): void {
  const oldValue = tc.isEnabled
  const writable: Mutable = tc
  writable.isEnabled = enabled
  if (!enabled && oldValue) releaseAll(tc, tc.lastTime)
}

/** Tells the pad the screen's size and safe-area insets (points). */
export function setScreen(tc: TouchController, width: number, height: number, top = 0, left = 0, bottom = 0, right = 0): void {
  tc.screenSize.x = width
  tc.screenSize.y = height
  tc.insets.top = top
  tc.insets.left = left
  tc.insets.bottom = bottom
  tc.insets.right = right
  if (tc.stickTouch !== null) return
  restPoint(tc, tc.stickCentre)
  restPoint(tc, tc.knob)
  restPoint(tc, tc.drawnCentre)
  restPoint(tc, tc.drawnKnob)
}

/** Shows or hides one button (by index in the layout). */
export function setButtonVisible(tc: TouchController, index: number, visible: boolean): void {
  if (index < 0 || index >= tc.layout.buttons.length) return
  tc.layout.buttons[index].isVisible = visible
  if (visible || tc.buttonTouch[index] === null) return
  tc.buttonTouch[index] = null
  InputState.set(tc.input, tc.layout.buttons[index].action, false, InputState.InputSource.touch, 1, tc.lastTime)
}

// MARK: Geometry

/** Where the stick rests, points, written into `out`. */
export function restPoint(tc: TouchController, out: Vec2): Vec2 {
  out.x = tc.insets.left + tc.layout.stick.restLeft
  out.y = tc.screenSize.y - tc.insets.bottom - tc.layout.stick.restBottom
  return out
}

/** Button `i`'s centre, points, written into `out`. */
export function buttonCentre(tc: TouchController, i: number, out: Vec2): Vec2 {
  const b = tc.layout.buttons[i]
  out.x = tc.screenSize.x - tc.insets.right - b.right - b.size / 2
  out.y = tc.screenSize.y - tc.insets.bottom - b.bottom - b.size / 2
  return out
}

/** True if a touch beginning at (x, y) (points) belongs to the reading pointer. */
export function isInSentenceZone(tc: TouchController, _x: number, y: number): boolean {
  return y < tc.insets.top + tc.layout.sentenceZoneHeight
}

/**
 * The button a touch at (x, y) would press: the nearest visible one whose target (at least
 * `minTarget` across, plus `hitSlop`) contains it, or null.
 */
export function hitTest(tc: TouchController, x: number, y: number): number | null {
  const buttons = tc.layout.buttons
  let best: number | null = null
  let bestD = Number.MAX_VALUE
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i]
    if (!b.isVisible) continue
    const radius = Math.max(b.size, tc.layout.minTarget) / 2 + tc.layout.hitSlop
    buttonCentre(tc, i, centreScratch)
    const dx = x - centreScratch.x
    const dy = y - centreScratch.y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d <= radius && d < bestD) {
      best = i
      bestD = d
    }
  }
  return best
}

/** True if a touch at (x, y) would grab the stick. */
export function isInStickZone(tc: TouchController, x: number, y: number): boolean {
  return x < tc.screenSize.x * tc.layout.stick.zoneWidth && !isInSentenceZone(tc, x, y)
}

// MARK: Touches

/** A touch began at (x, y) (points). Returns true if the pad took it. */
export function began(tc: TouchController, id: number, x: number, y: number, t: number): boolean {
  tc.lastTime = t
  if (!isActive(tc)) return false
  const i = hitTest(tc, x, y)
  if (i !== null) {
    pressButton(tc, i, id, t)
    return true
  }
  if (tc.stickTouch !== null || !isInStickZone(tc, x, y)) return false
  tc.stickTouch = id
  setPoint(tc.stickCentre, x, y)
  setPoint(tc.knob, x, y)
  setPoint(tc.drawnCentre, x, y)
  setPoint(tc.drawnKnob, x, y)
  applyStick(tc, t)
  return true
}

function pressButton(tc: TouchController, i: number, id: number, t: number): void {
  if (tc.buttonTouch[i] !== null) return
  tc.buttonTouch[i] = id
  tc.buttonGlow[i] = 1
  InputState.set(tc.input, tc.layout.buttons[i].action, true, InputState.InputSource.touch, 1, t)
}

/** A touch moved to (x, y) (points). */
export function moved(tc: TouchController, id: number, x: number, y: number, t: number): void {
  tc.lastTime = t
  if (id !== tc.stickTouch) return
  const reach = tc.layout.stick.reach
  const dx = x - tc.stickCentre.x
  const dy = y - tc.stickCentre.y
  const len = Math.sqrt(dx * dx + dy * dy)
  if (len > reach) {
    // Drag the whole stick along so the knob stays at the edge of its reach.
    tc.stickCentre.x = x - (dx / len) * reach
    tc.stickCentre.y = y - (dy / len) * reach
  }
  setPoint(tc.knob, x, y)
  applyStick(tc, t)
}

/** A touch lifted or was cancelled. */
export function ended(tc: TouchController, id: number, t: number): void {
  tc.lastTime = t
  if (id === tc.stickTouch) {
    tc.stickTouch = null
    restPoint(tc, tc.stickCentre)
    restPoint(tc, tc.knob)
    applyStick(tc, t)
  }
  for (let i = 0; i < tc.buttonTouch.length; i++) {
    if (tc.buttonTouch[i] === id) releaseButton(tc, i, t)
  }
}

/** Lets go of everything (lost focus, gamepad connected, pad disabled). */
export function releaseAll(tc: TouchController, t: number): void {
  if (tc.stickTouch !== null) {
    tc.stickTouch = null
    restPoint(tc, tc.stickCentre)
    restPoint(tc, tc.knob)
  }
  applyStick(tc, t)
  for (let i = 0; i < tc.buttonTouch.length; i++) {
    if (tc.buttonTouch[i] !== null) releaseButton(tc, i, t)
  }
}

function releaseButton(tc: TouchController, i: number, t: number): void {
  tc.buttonTouch[i] = null
  InputState.set(tc.input, tc.layout.buttons[i].action, false, InputState.InputSource.touch, 1, t)
}

/** True while button `i` is held. */
export function isPressed(tc: TouchController, i: number): boolean {
  return tc.buttonTouch[i] !== null
}

function setPoint(p: Vec2, x: number, y: number): void {
  p.x = x
  p.y = y
}

function applyStick(tc: TouchController, t: number): void {
  const cfg = tc.layout.stick
  const a = tc.layout.stickActions
  const held = tc.stickTouch !== null
  const dx = held ? tc.knob.x - tc.stickCentre.x : 0
  const dy = held ? tc.knob.y - tc.stickCentre.y : 0
  const vx = dx / cfg.reach
  const vy = dy / cfg.reach
  tc.stickVector.x = vx
  tc.stickVector.y = vy
  const across = Math.abs(vx)
  const dz = cfg.deadZone / cfg.reach
  const moving = Math.abs(dx) > cfg.deadZone
  const strength = moving ? Math.min(1, 0.45 + (0.55 * (across - dz)) / Math.max(cfg.runAt - dz, 0.01)) : 0
  tc.stickStrength = strength
  const down = vy >= cfg.downAt && vy > across
  // Pushed up: straight up is `up` alone; round toward the side, up-left or up-right.
  let up = false
  let straight = false
  if (a.up !== null && -vy > 0 && Math.sqrt(vx * vx + vy * vy) >= cfg.upAt) {
    const tilt = Math.atan2(across, -vy)
    up = tilt <= cfg.upDiagonal
    straight = tilt <= cfg.straightUp
  }
  const side = moving && !straight
  const touch = InputState.InputSource.touch
  InputState.set(tc.input, a.left, side && dx < 0, touch, strength, t)
  InputState.set(tc.input, a.right, side && dx > 0, touch, strength, t)
  if (a.run !== null) InputState.set(tc.input, a.run, side && across >= cfg.runAt, touch, 1, t)
  InputState.set(tc.input, a.down, down, touch, 1, t)
  if (a.up !== null) InputState.set(tc.input, a.up, up, touch, 1, t)
  // The lit arrow: 0 left, 1 up-left, 2 up, 3 up-right, 4 right, 5 down.
  tc.stickDirection = straight ? 2 : up ? (dx < 0 ? 1 : 3) : down ? 5 : side ? (dx < 0 ? 0 : 4) : -1
}

// MARK: Animation and drawing

/** Animates the pad (fades, the stick gliding home, button glows). Call once per frame. */
export function update(tc: TouchController, dt: number): void {
  tc.time += dt
  const target = isActive(tc) ? 1 : 0
  tc.fade = approach(tc.fade, target, dt / Math.max(tc.layout.fadeTime, 0.01))
  const follow = Math.min(1, (dt / Math.max(tc.layout.stick.returnTime, 0.01)) * 3)
  if (tc.stickTouch !== null) {
    setPoint(tc.drawnCentre, tc.stickCentre.x, tc.stickCentre.y)
    setPoint(tc.drawnKnob, tc.knob.x, tc.knob.y)
    tc.stickGlow = approach(tc.stickGlow, 1, dt * 8)
  } else {
    tc.drawnCentre.x += (tc.stickCentre.x - tc.drawnCentre.x) * follow
    tc.drawnCentre.y += (tc.stickCentre.y - tc.drawnCentre.y) * follow
    tc.drawnKnob.x += (tc.knob.x - tc.drawnKnob.x) * follow
    tc.drawnKnob.y += (tc.knob.y - tc.drawnKnob.y) * follow
    tc.stickGlow = approach(tc.stickGlow, 0, dt * 4)
  }
  for (let i = 0; i < tc.buttonGlow.length; i++) {
    tc.buttonGlow[i] = approach(tc.buttonGlow[i], tc.buttonTouch[i] !== null ? 1 : 0, dt * 6)
  }
  for (let i = 0; i < tc.directionGlow.length; i++) {
    tc.directionGlow[i] = approach(tc.directionGlow[i], i === tc.stickDirection ? 1 : 0, dt * 8)
  }
}

/** Draws the pad. Call after `Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)`. */
export function draw(tc: TouchController, r: Quads.Quads): void {
  if (!(tc.fade > 0.001) || !(tc.screenSize.y > 0)) return
  drawStick(tc, r)
  const buttons = tc.layout.buttons
  for (let i = 0; i < buttons.length; i++) {
    if (buttons[i].isVisible) drawButton(tc, r, i)
  }
}

/** World units per point (the screen view is `r.viewHeight` tall). */
function scale(tc: TouchController, r: Quads.Quads): number {
  return r.viewHeight / tc.screenSize.y
}

/** The stick: rests faintly, wakes up under the thumb. */
function drawStick(tc: TouchController, r: Quads.Quads): void {
  const k = scale(tc, r)
  const halfX = tc.screenSize.x * 0.5
  const halfY = tc.screenSize.y * 0.5
  const cfg = tc.layout.stick
  const o = tc.fade * (0.65 + 0.35 * tc.stickGlow)
  const cx = (tc.drawnCentre.x - halfX) * k
  const cy = (tc.drawnCentre.y - halfY) * k
  const base = cfg.diameter * k
  Quads.shape(r, Shape.glow, cx, cy, base * 1.7, base * 1.7, STICK_HALO, 0.35 * o, Blend.additive, 0.6)
  Quads.shape(r, Shape.disc, cx, cy, base, base, STICK_BASE, 0.42 * o, Blend.alpha, 0.85)
  Quads.shape(r, Shape.glow, cx, cy, base * 0.95, base * 0.95, STICK_SHEEN, 0.18 * o, Blend.additive, -0.6)
  Quads.shape(r, Shape.ring, cx, cy, base, base, STICK_RIM, 0.7 * o, Blend.alpha, 0.05)
  // A few twinkles round the rim so it looks magic, not mechanical.
  const time = tc.time
  for (let i = 0; i < 4; i++) {
    const a = i * (TAU / 4) + time * 0.6
    const s = (14 + 6 * Math.sin(time * 2.3 + i * 1.7)) * k
    Quads.shape(r, Shape.sparkle, cx + Math.cos(a) * base * 0.5, cy + Math.sin(a) * base * 0.5, s, s,
      STICK_TWINKLE, 0.7 * o, Blend.additive, 0, time + i)
  }
  if (tc.showsDirections) drawDirections(tc, r, cx, cy, base, k, o)
  const knx = (tc.drawnKnob.x - halfX) * k
  const kny = (tc.drawnKnob.y - halfY) * k
  const kd = cfg.knobDiameter * k
  Quads.shape(r, Shape.glow, knx, kny, kd * 1.9, kd * 1.9, KNOB_HALO, 0.5 * o, Blend.additive, 0.4)
  Quads.shape(r, Shape.disc, knx, kny + kd * 0.06, kd * 1.04, kd * 1.04, KNOB_SHADOW, 0.25 * o, Blend.alpha, 0.5)
  Quads.shape(r, Shape.disc, knx, kny, kd, kd, KNOB, o, Blend.alpha, 0.9)
  Quads.shape(r, Shape.disc, knx - kd * 0.06, kny - kd * 0.06, kd * 0.78, kd * 0.78, KNOB_LIGHT, o, Blend.alpha, 0.6)
  Quads.shape(r, Shape.disc, knx - kd * 0.12, kny - kd * 0.12, kd * 0.45, kd * 0.45, KNOB_SHINE, 0.95 * o, Blend.alpha, 0.3)
}

/**
 * Six little arrows round the rim, pointing out: the way the knob is pushed lights up.
 * Swift lerps `.rgba(…, a·o)` to `.rgba(…, b·o)`; that equals lerping the constant colours (alphas
 * a and b) and multiplying by `o`, which is what is passed here.
 */
function drawDirections(tc: TouchController, r: Quads.Quads, cx: number, cy: number, base: number, k: number, o: number): void {
  for (let i = 0; i < 6; i++) {
    const a = i === 5 ? Math.PI / 2 : Math.PI + i * (Math.PI / 4)
    const g = tc.directionGlow[i]
    const reach = base * 0.5 + (24 + 3 * g) * k
    const atX = cx + Math.cos(a) * reach
    const atY = cy + Math.sin(a) * reach
    const size = (26 + 8 * g) * k
    if (g > 0.01) {
      Quads.shape(r, Shape.glow, atX, atY, size * 2.8, size * 2.8, ARROW_HALO, 0.7 * g * o, Blend.additive, 0.5)
    }
    Quads.shape(r, Shape.disc, atX, atY, size * 1.45, size * 1.45, Color.lerpInto(colorScratch, ARROW_DISC, ARROW_DISC_LIT, g), o,
      Blend.alpha, 0.85)
    Quads.shape(r, Shape.arrow, atX, atY, size, size, Color.lerpInto(colorScratch, ARROW, ARROW_LIT, g), o,
      Blend.alpha, 0, a + Math.PI / 2)
  }
}

function drawButton(tc: TouchController, r: Quads.Quads, i: number): void {
  const k = scale(tc, r)
  const fade = tc.fade
  const time = tc.time
  const b = tc.layout.buttons[i]
  const g = tc.buttonGlow[i]
  buttonCentre(tc, i, centreScratch)
  const px = (centreScratch.x - tc.screenSize.x * 0.5) * k
  const py = (centreScratch.y - tc.screenSize.y * 0.5) * k
  const s = b.size * k * (1 - 0.1 * g)
  const breathe = 0.85 + 0.15 * Math.sin(time * 2 + i)
  Quads.shape(r, Shape.glow, px, py, s * 1.75, s * 1.75, b.glow, fade * (breathe + 0.6 * g), Blend.additive, 0.5)
  Quads.shape(r, Shape.disc, px, py, s, s, BUTTON_DISC, (0.55 + 0.2 * g) * fade, Blend.alpha, 0.9)
  Quads.shape(r, Shape.disc, px - s * 0.08, py - s * 0.1, s * 0.8, s * 0.8, BUTTON_SHINE, (0.26 + 0.25 * g) * fade, Blend.alpha, 0.2)
  Quads.shape(r, Shape.ring, px, py, s, s, b.ring, fade, Blend.alpha, 0.07)
  const ic = s * b.icon.scale
  Quads.shape(r, b.icon.shape, px, py, ic, ic, Color.WHITE, 0.95 * fade, Blend.alpha, b.icon.param, b.icon.rotation)
  const twinkles = b.icon.twinkles
  for (let t = 0; t < twinkles; t++) {
    const a = t * (TAU / Math.max(twinkles, 1)) - Math.PI / 2 + 0.4
    const ts = s * 0.26 * (0.8 + 0.2 * Math.sin(time * 3 + t))
    Quads.shape(r, Shape.sparkle, px + Math.cos(a) * s * 0.24, py + Math.sin(a) * s * 0.24, ts, ts, Color.WHITE, fade, Blend.additive)
  }
}
