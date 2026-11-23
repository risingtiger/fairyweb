// Port of FairyWings/Engine/Input/GamepadInput.swift
import * as InputState from './inputState'

/**
 * A control on a standard gamepad (the Gamepad API's "standard" mapping: Xbox / PlayStation /
 * MFi). Stick directions count as pressed past `Tuning.stickThreshold`.
 */
export const GamepadButton = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  leftShoulder: 4,
  rightShoulder: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  dpadUp: 8,
  dpadDown: 9,
  dpadLeft: 10,
  dpadRight: 11,
  leftStickUp: 12,
  leftStickDown: 13,
  leftStickLeft: 14,
  leftStickRight: 15,
  /** Start / Options. */
  menu: 16,
  /** Back / Select / View. */
  options: 17,
} as const
export type GamepadButton = (typeof GamepadButton)[keyof typeof GamepadButton]

/** One gamepad binding: this control holds this action. */
export type GamepadBinding = { button: GamepadButton; action: number }

export function createGamepadBinding(button: GamepadButton, action: number): GamepadBinding {
  return { button, action }
}

/** Tunables. */
export const Tuning = {
  /** Stick deflection that counts as a direction press (spec 6.1). */
  stickThreshold: 0.35,
} as const

/** What is read of a browser `Gamepad` (a real one fits; tests pass plain records). */
export type GamepadLike = {
  readonly connected: boolean
  readonly mapping: string
  readonly buttons: ArrayLike<{ readonly pressed: boolean }>
  readonly axes: ArrayLike<number>
}

/** Where the pads come from: the web's `GCController.controllers()`. */
export type PadSource = () => ArrayLike<GamepadLike | null>

const NO_PADS: ArrayLike<GamepadLike | null> = []

/**
 * `navigator.getGamepads()`, or no pads where the Gamepad API is missing (Bun, old browsers).
 * NOTE: Chrome returns a fresh array of fresh snapshots on every call; that allocation is the
 * browser's and cannot be avoided, so `poll` only calls it while a pad is connected.
 */
export function browserPads(): ArrayLike<GamepadLike | null> {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return NO_PADS
  return navigator.getGamepads()
}

// Standard-mapping indices (https://w3c.github.io/gamepad/#remapping).
const BUTTON_A = 0
const BUTTON_B = 1
const BUTTON_X = 2
const BUTTON_Y = 3
const LEFT_SHOULDER = 4
const RIGHT_SHOULDER = 5
const LEFT_TRIGGER = 6
const RIGHT_TRIGGER = 7
const BACK = 8
const START = 9
const DPAD_UP = 12
const DPAD_DOWN = 13
const DPAD_LEFT = 14
const DPAD_RIGHT = 15
const LEFT_STICK_X = 0
const LEFT_STICK_Y = 1

/**
 * Reads the connected game controller once per displayed frame and holds the bound actions in an
 * `InputState` (source `gamepad`). `refresh` re-picks the controller when one connects or
 * disconnects (the surface calls it on `gamepadconnected` / `gamepaddisconnected`); the touch pad
 * hides while one is connected (`isConnected`).
 */
export type GamepadInput = {
  readonly input: InputState.InputState
  readonly bindings: GamepadBinding[]
  /** True while a controller with the standard mapping is connected. */
  isConnected: boolean
  /** Called when `isConnected` changes (set once at load; not per frame). */
  onConnectionChange: ((connected: boolean) => void) | null
  /** Index of the controller in the pad list (the Swift `controller`), or null. */
  controller: number | null
  /** Per action: this poll's strongest value. */
  held: Float64Array
  /** The bound actions, each once (the Swift `held.keys`). */
  boundActions: number[]
  readonly pads: PadSource
}

/** The Swift `init(input:bindings:)`; `pads` is the web's controller list (tests pass their own). */
export function create(input: InputState.InputState, bindings: GamepadBinding[], pads: PadSource = browserPads): GamepadInput {
  const boundActions: number[] = []
  for (const b of bindings) {
    InputState.checkAction(input, b.action)
    if (!boundActions.includes(b.action)) boundActions.push(b.action)
  }
  const gp: GamepadInput = {
    input, bindings, isConnected: false, onConnectionChange: null, controller: null,
    held: new Float64Array(input.actionCount), boundActions, pads,
  }
  refresh(gp)
  return gp
}

/** Re-picks the controller (called on connect / disconnect): the first connected standard-mapping pad. */
export function refresh(gp: GamepadInput): void {
  gp.controller = firstStandardPad(gp.pads())
  const now = gp.controller !== null
  if (now === gp.isConnected) return
  gp.isConnected = now
  if (!now) InputState.releaseAll(gp.input, InputState.InputSource.gamepad, performance.now() / 1000)
  if (gp.onConnectionChange !== null) gp.onConnectionChange(now)
}

function firstStandardPad(list: ArrayLike<GamepadLike | null>): number | null {
  for (let i = 0; i < list.length; i++) {
    const pad = list[i]
    if (pad !== null && pad.connected && pad.mapping === 'standard') return i
  }
  return null
}

/** Reads the controller and updates the held actions. Call once per displayed frame, before the steps. */
export function poll(gp: GamepadInput, time: number): void {
  if (gp.controller === null) return
  const pad = gp.pads()[gp.controller]
  // NOTE: a pad gone from the list before its `gamepaddisconnected` arrives keeps its holds until then.
  if (pad === null || pad === undefined || !pad.connected) return
  const bound = gp.boundActions
  for (let i = 0; i < bound.length; i++) gp.held[bound[i]] = 0
  const bindings = gp.bindings
  for (let i = 0; i < bindings.length; i++) {
    const b = bindings[i]
    const v = value(b.button, pad)
    if (v > gp.held[b.action]) gp.held[b.action] = v
  }
  for (let i = 0; i < bound.length; i++) {
    const v = gp.held[bound[i]]
    InputState.set(gp.input, bound[i], v > 0, InputState.InputSource.gamepad, v, time)
  }
}

function pressed(pad: GamepadLike, index: number): number {
  return index < pad.buttons.length && pad.buttons[index].pressed ? 1 : 0
}

function value(button: GamepadButton, pad: GamepadLike): number {
  const t = Tuning.stickThreshold
  // The Gamepad API's y axis points down (GameController's points up).
  const x = pad.axes.length > LEFT_STICK_X ? pad.axes[LEFT_STICK_X] : 0
  const y = pad.axes.length > LEFT_STICK_Y ? pad.axes[LEFT_STICK_Y] : 0
  switch (button) {
    case GamepadButton.a: return pressed(pad, BUTTON_A)
    case GamepadButton.b: return pressed(pad, BUTTON_B)
    case GamepadButton.x: return pressed(pad, BUTTON_X)
    case GamepadButton.y: return pressed(pad, BUTTON_Y)
    case GamepadButton.leftShoulder: return pressed(pad, LEFT_SHOULDER)
    case GamepadButton.rightShoulder: return pressed(pad, RIGHT_SHOULDER)
    case GamepadButton.leftTrigger: return pressed(pad, LEFT_TRIGGER)
    case GamepadButton.rightTrigger: return pressed(pad, RIGHT_TRIGGER)
    case GamepadButton.dpadUp: return pressed(pad, DPAD_UP)
    case GamepadButton.dpadDown: return pressed(pad, DPAD_DOWN)
    case GamepadButton.dpadLeft: return pressed(pad, DPAD_LEFT)
    case GamepadButton.dpadRight: return pressed(pad, DPAD_RIGHT)
    case GamepadButton.leftStickUp: return y < -t ? Math.min(1, -y) : 0
    case GamepadButton.leftStickDown: return y > t ? Math.min(1, y) : 0
    case GamepadButton.leftStickLeft: return x < -t ? Math.min(1, -x) : 0
    case GamepadButton.leftStickRight: return x > t ? Math.min(1, x) : 0
    case GamepadButton.menu: return pressed(pad, START)
    case GamepadButton.options: return pressed(pad, BACK)
  }
}
