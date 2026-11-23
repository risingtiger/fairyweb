// Port of FairyWings/Engine/Input/InputSystem.swift
import * as GamepadInput from './gamepadInput'
import * as InputState from './inputState'
import * as KeyboardInput from './keyboardInput'
import * as Pointer from './pointer'
import * as TouchController from './touchController'

/** The phase of one touch, as the surface reports it (the Swift `TouchPhase`, from `GameSurfaceView.swift`). */
export type TouchPhase = 'began' | 'moved' | 'ended' | 'cancelled'

/**
 * All of the game's input in one place: the action state plus the touch pad, the reading
 * pointer, the gamepad and the hardware keyboard that feed it. Bind it to the canvas with
 * `Surface.attach(canvas, system)`, call `beginFrame(system, time, dt)` once per displayed frame
 * before the simulation steps and `endFrame(system)` after them.
 *
 * Touch routing: a touch that *begins* in the sentence zone goes to the `pointer` (the first one
 * only); every other touch goes to the touch pad — unless the pad is off (she's held still to
 * read, or a controller hides it), when every touch goes to the pointer, so a sentence's lower
 * lines and answers below it can be touched too.
 */
export type InputSystem = {
  readonly state: InputState.InputState
  readonly touch: TouchController.TouchController
  readonly pointer: Pointer.Pointer
  readonly gamepad: GamepadInput.GamepadInput
  readonly keyboard: KeyboardInput.KeyboardInput
  /** The surface's size in points (CSS pixels), for the pointer's u, v. */
  surfaceSize: { width: number; height: number }
}

/**
 * The Swift `init(touchLayout:keys:gamepad:)`. `actionCount` comes first: it stands for the
 * Swift generic `Action` (actions are numbered 0..<actionCount). `pads` is the controller list
 * (tests pass their own).
 */
export function create(
  actionCount: number, touchLayout: TouchController.TouchLayout, keys: KeyboardInput.KeyBinding[],
  gamepad: GamepadInput.GamepadBinding[], pads: GamepadInput.PadSource = GamepadInput.browserPads,
): InputSystem {
  const state = InputState.create(actionCount)
  const touch = TouchController.create(touchLayout, state)
  const keyboard = KeyboardInput.create(state, keys)
  const pad = GamepadInput.create(state, gamepad, pads)
  const system: InputSystem = {
    state, touch, pointer: Pointer.create(), gamepad: pad, keyboard, surfaceSize: { width: 1366, height: 1024 },
  }
  TouchController.setGamepadConnected(touch, pad.isConnected)
  pad.onConnectionChange = (connected) => TouchController.setGamepadConnected(touch, connected)
  return system
}

/** Polls the gamepad and animates the touch pad. Call once per displayed frame, before the steps. */
export function beginFrame(system: InputSystem, time: number, dt: number): void {
  GamepadInput.poll(system.gamepad, time)
  TouchController.update(system.touch, dt)
}

/** Clears the pressed/released edges. Call once per displayed frame, after the steps. */
export function endFrame(system: InputSystem): void {
  InputState.clearEdges(system.state)
}

// MARK: Surface input (the Swift `SurfaceInputHandler` conformance; `Surface` calls these)

/** A touch changed; (x, y) in points in the surface, `timestamp` in seconds (`performance.now()` timebase). */
export function surfaceTouch(system: InputSystem, phase: TouchPhase, id: number, x: number, y: number, timestamp: number): void {
  const size = system.surfaceSize
  const u = size.width > 0 ? x / size.width : 0.5
  const v = size.height > 0 ? y / size.height : 0.5
  const touch = system.touch
  const pointer = system.pointer
  if (phase === 'began') {
    if (TouchController.isInSentenceZone(touch, x, y) || !TouchController.isActive(touch)) {
      Pointer.began(pointer, id, u, v, timestamp)
      return
    }
    TouchController.began(touch, id, x, y, timestamp)
    return
  }
  if (phase === 'moved') {
    if (id === pointer.touchID) Pointer.moved(pointer, id, u, v)
    else TouchController.moved(touch, id, x, y, timestamp)
    return
  }
  if (id === pointer.touchID) Pointer.ended(pointer, id)
  else TouchController.ended(touch, id, timestamp)
}

/** A hardware key went down or up (`code` = `KeyboardEvent.code`, `modifiers` a `KeyboardInput.Modifier` mask). */
export function surfaceKey(system: InputSystem, code: string, down: boolean, modifiers: number, timestamp: number): void {
  KeyboardInput.handle(system.keyboard, code, down, modifiers, timestamp)
}

/** The surface changed size or safe area (points): size, then the insets in `UIEdgeInsets` order. */
export function surfaceLayout(
  system: InputSystem, width: number, height: number, top: number, left: number, bottom: number, right: number,
): void {
  system.surfaceSize.width = width
  system.surfaceSize.height = height
  TouchController.setScreen(system.touch, width, height, top, left, bottom, right)
}

/** The app lost focus: release everything. */
export function surfaceLostFocus(system: InputSystem, timestamp: number): void {
  KeyboardInput.releaseAll(system.keyboard, timestamp)
  TouchController.releaseAll(system.touch, timestamp)
  Pointer.reset(system.pointer)
  InputState.releaseAll(system.state, null, timestamp)
}
