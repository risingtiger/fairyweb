// The routing rules and the frame calls of InputSystem, driven with synthetic surface events.
import { describe, expect, test } from 'bun:test'
import * as GamepadInput from '../../../src/engine/input/gamepadInput'
import * as InputState from '../../../src/engine/input/inputState'
import * as InputSystem from '../../../src/engine/input/inputSystem'
import * as KeyboardInput from '../../../src/engine/input/keyboardInput'
import * as Pointer from '../../../src/engine/input/pointer'
import * as TouchController from '../../../src/engine/input/touchController'
import { Act, ACT_COUNT, centre, makePad } from './fixtures'

type Pads = { connected: boolean; mapping: string; buttons: { pressed: boolean }[]; axes: number[] }[]

function makeSystem(pads: Pads = []): InputSystem.InputSystem {
  const [pad] = makePad()
  const system = InputSystem.create(
    ACT_COUNT, pad.layout, [KeyboardInput.createKeyBinding('Space', Act.jump)],
    [GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.a, Act.jump)], () => pads,
  )
  InputSystem.surfaceLayout(system, 1366, 1024, 0, 0, 0, 0)
  return system
}

describe('touch routing', () => {
  test('a touch that begins in the sentence zone is the pointer’s, and stays so wherever it moves', () => {
    const system = makeSystem()
    InputSystem.surfaceTouch(system, 'began', 1, 683, 256, 1)
    expect(system.pointer.touchID).toBe(1)
    expect(system.pointer.u).toBeCloseTo(0.5, 9)
    expect(system.pointer.v).toBeCloseTo(0.25, 9)
    InputSystem.surfaceTouch(system, 'moved', 1, 200, 800, 1.1) // down into the stick zone
    expect(system.pointer.v).toBeCloseTo(800 / 1024, 9)
    expect(system.touch.stickTouch).toBeNull()
    expect(InputState.isDown(system.state, Act.right)).toBe(false)
    InputSystem.surfaceTouch(system, 'ended', 1, 200, 800, 1.2)
    expect(system.pointer.touchID).toBeNull()
  })

  test('only the first finger is the pointer; a second one in the zone goes nowhere', () => {
    const system = makeSystem()
    InputSystem.surfaceTouch(system, 'began', 1, 500, 100, 1)
    InputSystem.surfaceTouch(system, 'began', 2, 900, 100, 1.1)
    expect(system.pointer.touchID).toBe(1)
    InputSystem.surfaceTouch(system, 'moved', 2, 900, 600, 1.2) // the pad ignores it too
    expect(system.touch.stickTouch).toBeNull()
    InputSystem.surfaceTouch(system, 'ended', 2, 900, 600, 1.3)
    expect(system.pointer.touchID).toBe(1)
  })

  test('any other touch goes to the pad: stick and buttons at once, beside the pointer', () => {
    const system = makeSystem()
    const jump = centre(system.touch, 0)
    InputSystem.surfaceTouch(system, 'began', 1, 500, 100, 1) // reading
    InputSystem.surfaceTouch(system, 'began', 2, 300, 700, 1) // stick
    InputSystem.surfaceTouch(system, 'began', 3, jump.x, jump.y, 1) // jump
    InputSystem.surfaceTouch(system, 'moved', 2, 340, 700, 1.1)
    expect(system.pointer.touchID).toBe(1)
    expect(InputState.isDown(system.state, Act.right)).toBe(true)
    expect(InputState.isDown(system.state, Act.jump)).toBe(true)
    InputSystem.surfaceTouch(system, 'cancelled', 3, jump.x, jump.y, 1.2)
    expect(InputState.isDown(system.state, Act.jump)).toBe(false)
    expect(InputState.isDown(system.state, Act.right)).toBe(true)
  })

  test('with the pad off, every touch is a reading touch', () => {
    const system = makeSystem()
    TouchController.setEnabled(system.touch, false)
    InputSystem.surfaceTouch(system, 'began', 4, 300, 900, 1)
    expect(system.pointer.touchID).toBe(4)
    expect(system.touch.stickTouch).toBeNull()
  })

  test('a connected gamepad hides the pad: touches read, the pad lets go', () => {
    const pads: Pads = []
    const system = makeSystem(pads)
    InputSystem.surfaceTouch(system, 'began', 1, 300, 700, 1)
    expect(system.touch.stickTouch).toBe(1)
    pads.push({ connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0] })
    GamepadInput.refresh(system.gamepad)
    expect(system.touch.gamepadConnected).toBe(true)
    expect(system.touch.stickTouch).toBeNull()
    InputSystem.surfaceTouch(system, 'began', 2, 300, 700, 2)
    expect(system.pointer.touchID).toBe(2)
  })

  test('the sentence zone grows by the top inset; u and v follow the surface size', () => {
    const system = makeSystem()
    InputSystem.surfaceLayout(system, 1024, 768, 24, 0, 20, 0)
    InputSystem.surfaceTouch(system, 'began', 1, 256, 310, 1)
    expect(system.pointer.touchID).toBe(1)
    expect(system.pointer.u).toBeCloseTo(0.25, 9)
    expect(system.touch.screenSize).toEqual({ x: 1024, y: 768 })
    InputSystem.surfaceTouch(system, 'ended', 1, 256, 310, 1.1)
    InputSystem.surfaceTouch(system, 'began', 2, 256, 330, 2)
    expect(system.pointer.touchID).toBeNull()
    expect(system.touch.stickTouch).toBe(2)
  })
})

describe('frames and focus', () => {
  test('beginFrame polls the gamepad and animates the pad; endFrame clears edges', () => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false }))
    const system = makeSystem([{ connected: true, mapping: 'standard', buttons, axes: [0, 0] }])
    expect(system.touch.gamepadConnected).toBe(true)
    buttons[0].pressed = true
    InputSystem.beginFrame(system, 5, 1 / 60)
    expect(InputState.wasPressed(system.state, Act.jump)).toBe(true)
    expect(InputState.pressedAt(system.state, Act.jump)).toBe(5)
    expect(system.touch.fade).toBeCloseTo(1 - 1 / 60 / 0.3, 9)
    InputSystem.endFrame(system)
    expect(InputState.wasPressed(system.state, Act.jump)).toBe(false)
    expect(InputState.isDown(system.state, Act.jump)).toBe(true)
  })

  test('losing focus lets go of keys, touches, the pointer and scripted holds', () => {
    const system = makeSystem()
    const aim = Pointer.createPointerAim()
    InputSystem.surfaceKey(system, 'Space', true, 0, 1)
    InputSystem.surfaceTouch(system, 'began', 1, 300, 700, 1)
    InputSystem.surfaceTouch(system, 'moved', 1, 360, 700, 1)
    InputSystem.surfaceTouch(system, 'began', 2, 500, 100, 1)
    InputState.set(system.state, Act.wand, true, InputState.InputSource.script, 1, 1)
    Pointer.takeAim(system.pointer, 1440, 1080, aim)
    InputSystem.surfaceLostFocus(system, 2)
    expect(InputState.isDown(system.state, Act.jump)).toBe(false)
    expect(InputState.isDown(system.state, Act.right)).toBe(false)
    expect(InputState.isDown(system.state, Act.wand)).toBe(false)
    expect(Pointer.takeAim(system.pointer, 1440, 1080, aim)).toBe(false)
    // The keyboard really let go: a fresh Space press is a new press.
    InputSystem.surfaceKey(system, 'Space', true, 0, 3)
    expect(InputState.pressedAt(system.state, Act.jump)).toBe(3)
    // Lifts of the lost touches are harmless.
    InputSystem.surfaceTouch(system, 'ended', 1, 360, 700, 3)
    InputSystem.surfaceTouch(system, 'ended', 2, 500, 100, 3)
  })
})
