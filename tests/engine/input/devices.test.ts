// Cases beyond InputTests.swift for the pointer, the keyboard and the gamepad.
import { describe, expect, test } from 'bun:test'
import * as GamepadInput from '../../../src/engine/input/gamepadInput'
import * as InputState from '../../../src/engine/input/inputState'
import * as KeyboardInput from '../../../src/engine/input/keyboardInput'
import * as Pointer from '../../../src/engine/input/pointer'
import { Act, ACT_COUNT } from './fixtures'

const { Modifier, createKeyBinding } = KeyboardInput
const { GamepadButton, createGamepadBinding } = GamepadInput

describe('Pointer', () => {
  test('a held finger aims every step, tracks moves and remembers where it began', () => {
    const p = Pointer.create()
    const aim = Pointer.createPointerAim()
    Pointer.began(p, 5, 0.5, 0.25, 7)
    expect(Pointer.takeAim(p, 1440, 1080, aim)).toBe(true)
    Pointer.moved(p, 5, 0.75, 1.2) // off the bottom edge: still followed
    expect(Pointer.takeAim(p, 1440, 1080, aim)).toBe(true)
    expect(aim.x).toBeCloseTo(360, 9)
    expect(aim.y).toBeCloseTo(756, 9)
    expect(aim.pressX).toBeCloseTo(0, 9)
    expect(aim.pressY).toBeCloseTo(-270, 9)
    expect(aim.pressed).toBe(true)
    expect(aim.pressedAt).toBe(7)
    Pointer.ended(p, 5)
    expect(Pointer.takeAim(p, 1440, 1080, aim)).toBe(false)
    expect(aim.pressed).toBe(true) // untouched on false
  })

  test('two quick taps between steps are seen once, at the latest', () => {
    const p = Pointer.create()
    const aim = Pointer.createPointerAim()
    Pointer.began(p, 1, 0.1, 0.1, 1)
    Pointer.ended(p, 1)
    Pointer.began(p, 2, 0.9, 0.1, 1.01)
    Pointer.ended(p, 2)
    expect(Pointer.takeAim(p, 1000, 1000, aim)).toBe(true)
    expect(aim.pressX).toBeCloseTo(400, 9)
    expect(aim.pressedAt).toBe(1.01)
    expect(Pointer.takeAim(p, 1000, 1000, aim)).toBe(false)
  })

  test('reset drops the finger and its later moves and lift', () => {
    const p = Pointer.create()
    Pointer.began(p, 3, 0.2, 0.2, 0)
    Pointer.reset(p)
    Pointer.moved(p, 3, 0.9, 0.9)
    expect(p.u).toBe(0.2)
    expect(p.touchID).toBeNull()
    Pointer.began(p, 4, 0.6, 0.1, 1) // a new finger can take over
    expect(p.touchID).toBe(4)
  })
})

describe('KeyboardInput', () => {
  function makeKeys(): [KeyboardInput.KeyboardInput, InputState.InputState] {
    const s = InputState.create(ACT_COUNT)
    const k = KeyboardInput.create(s, [
      createKeyBinding('Space', Act.jump), createKeyBinding('ArrowUp', Act.jump), createKeyBinding('KeyW', Act.jump),
      createKeyBinding('ShiftLeft', Act.run), createKeyBinding('KeyZ', Act.wand), createKeyBinding('KeyZ', Act.magic),
    ])
    return [k, s]
  }

  test('three keys on one action hold it until all are up; a key on two actions holds both', () => {
    const [k, s] = makeKeys()
    KeyboardInput.handle(k, 'Space', true, 0, 1)
    KeyboardInput.handle(k, 'ArrowUp', true, 0, 1.1)
    KeyboardInput.handle(k, 'KeyW', true, 0, 1.2)
    expect(InputState.take(s, Act.jump, 1.2, 130)).toBe(false) // the press was at 1.0: one press for all three
    expect(InputState.pressedAt(s, Act.jump)).toBe(1)
    KeyboardInput.handle(k, 'Space', false, 0, 1.3)
    KeyboardInput.handle(k, 'KeyW', false, 0, 1.4)
    expect(InputState.isDown(s, Act.jump)).toBe(true)
    KeyboardInput.handle(k, 'ArrowUp', false, 0, 1.5)
    expect(InputState.isDown(s, Act.jump)).toBe(false)
    KeyboardInput.handle(k, 'KeyZ', true, 0, 2)
    expect(InputState.isDown(s, Act.wand)).toBe(true)
    expect(InputState.isDown(s, Act.magic)).toBe(true)
  })

  test('key repeat never re-presses', () => {
    const [k, s] = makeKeys()
    KeyboardInput.handle(k, 'Space', true, 0, 1)
    expect(InputState.take(s, Act.jump, 1, 130)).toBe(true)
    for (let i = 1; i <= 10; i++) KeyboardInput.handle(k, 'Space', true, 0, 1 + i * 0.033)
    expect(InputState.take(s, Act.jump, 1.33, 130)).toBe(false)
    KeyboardInput.handle(k, 'Space', false, 0, 1.4)
    expect(InputState.isDown(s, Act.jump)).toBe(false)
  })

  test('Command and Control presses are ignored, and so is their key-up', () => {
    const [k, s] = makeKeys()
    KeyboardInput.handle(k, 'Space', true, Modifier.control, 1)
    expect(InputState.isDown(s, Act.jump)).toBe(false)
    KeyboardInput.handle(k, 'ArrowUp', true, 0, 1.1)
    KeyboardInput.handle(k, 'Space', false, 0, 1.2) // the ignored Space lifting does not release ArrowUp's hold
    expect(InputState.isDown(s, Act.jump)).toBe(true)
    // Shift and Option do not block actions; Option keeps letters out of the typed history.
    KeyboardInput.handle(k, 'KeyZ', true, Modifier.shift | Modifier.alternate, 2)
    expect(InputState.isDown(s, Act.wand)).toBe(true)
    expect(InputState.typed(s, 'z', 0)).toBe(false)
    KeyboardInput.handle(k, 'KeyO', true, Modifier.shift, 3)
    KeyboardInput.handle(k, 'KeyK', true, 0, 3.2)
    expect(InputState.typed(s, 'ok', 2.5)).toBe(true) // unbound letters are typed too
  })

  test('only KeyA…KeyZ are letters', () => {
    const [k, s] = makeKeys()
    for (const code of ['Digit1', 'Keypad', 'KeyAB', 'Backquote', 'Numpad1', 'Key1']) KeyboardInput.handle(k, code, true, 0, 1)
    expect(s.typedCount).toBe(0)
  })

  test('releaseAll lets go of every key; a held key comes back only with a fresh key-down', () => {
    const [k, s] = makeKeys()
    KeyboardInput.handle(k, 'Space', true, 0, 1)
    KeyboardInput.handle(k, 'ShiftLeft', true, 0, 1)
    KeyboardInput.releaseAll(k, 2)
    expect(InputState.isDown(s, Act.jump)).toBe(false)
    expect(InputState.isDown(s, Act.run)).toBe(false)
    KeyboardInput.handle(k, 'Space', false, 0, 2.1) // the late key-up is ignored
    KeyboardInput.handle(k, 'Space', true, 0, 3)
    expect(InputState.isDown(s, Act.jump)).toBe(true)
    expect(k.heldCount[Act.jump]).toBe(1)
  })

  test('isBound and the action check', () => {
    const [k] = makeKeys()
    expect(KeyboardInput.isBound(k, 'Space')).toBe(true)
    expect(KeyboardInput.isBound(k, 'KeyQ')).toBe(false)
    expect(() => KeyboardInput.create(InputState.create(2), [createKeyBinding('Space', 2)])).toThrow()
  })
})

type FakePad = { connected: boolean; mapping: string; buttons: { pressed: boolean }[]; axes: number[] }

function fakePad(mapping = 'standard'): FakePad {
  return { connected: true, mapping, buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] }
}

describe('GamepadInput', () => {
  const bindings = [
    createGamepadBinding(GamepadButton.dpadLeft, Act.left), createGamepadBinding(GamepadButton.leftStickLeft, Act.left),
    createGamepadBinding(GamepadButton.dpadRight, Act.right), createGamepadBinding(GamepadButton.leftStickRight, Act.right),
    createGamepadBinding(GamepadButton.leftStickDown, Act.down), createGamepadBinding(GamepadButton.leftStickUp, Act.wings),
    createGamepadBinding(GamepadButton.a, Act.jump), createGamepadBinding(GamepadButton.rightTrigger, Act.run),
    createGamepadBinding(GamepadButton.menu, Act.magic), createGamepadBinding(GamepadButton.options, Act.catchIt),
  ]

  function makeGamepad(pads: (FakePad | null)[]): [GamepadInput.GamepadInput, InputState.InputState] {
    const s = InputState.create(ACT_COUNT)
    return [GamepadInput.create(s, bindings, () => pads), s]
  }

  test('stick directions count past 0.35 with their strength; the y axis points down', () => {
    const pad = fakePad()
    const [gp, s] = makeGamepad([pad])
    expect(gp.isConnected).toBe(true)
    pad.axes[0] = 0.35
    GamepadInput.poll(gp, 1)
    expect(InputState.isDown(s, Act.right)).toBe(false)
    pad.axes[0] = 0.6
    GamepadInput.poll(gp, 1.1)
    expect(InputState.isDown(s, Act.right)).toBe(true)
    expect(InputState.strength(s, Act.right)).toBeCloseTo(0.6, 9)
    pad.axes[0] = -1.2
    pad.axes[1] = 0.5
    GamepadInput.poll(gp, 1.2)
    expect(InputState.isDown(s, Act.right)).toBe(false)
    expect(InputState.strength(s, Act.left)).toBe(1)
    expect(InputState.strength(s, Act.down)).toBeCloseTo(0.5, 9)
    expect(InputState.isDown(s, Act.wings)).toBe(false)
    pad.axes[1] = -0.9
    GamepadInput.poll(gp, 1.3)
    expect(InputState.strength(s, Act.wings)).toBeCloseTo(0.9, 9)
    expect(InputState.isDown(s, Act.down)).toBe(false)
  })

  test('two controls on one action: the strongest wins; held across polls is one press', () => {
    const pad = fakePad()
    const [gp, s] = makeGamepad([pad])
    pad.axes[0] = -0.5
    GamepadInput.poll(gp, 1)
    expect(InputState.strength(s, Act.left)).toBeCloseTo(0.5, 9)
    pad.buttons[14].pressed = true // d-pad left
    GamepadInput.poll(gp, 1.1)
    expect(InputState.strength(s, Act.left)).toBe(1)
    expect(InputState.pressedAt(s, Act.left)).toBe(1)
    pad.buttons[14].pressed = false
    pad.axes[0] = 0
    GamepadInput.poll(gp, 1.2)
    expect(InputState.isDown(s, Act.left)).toBe(false)
  })

  test('standard-mapping buttons: A, right trigger, Start (menu), Back (options)', () => {
    const pad = fakePad()
    const [gp, s] = makeGamepad([pad])
    pad.buttons[0].pressed = true
    pad.buttons[7].pressed = true
    pad.buttons[9].pressed = true
    pad.buttons[8].pressed = true
    GamepadInput.poll(gp, 1)
    expect(InputState.isDown(s, Act.jump)).toBe(true)
    expect(InputState.isDown(s, Act.run)).toBe(true)
    expect(InputState.isDown(s, Act.magic)).toBe(true)
    expect(InputState.isDown(s, Act.catchIt)).toBe(true)
  })

  test('menu is Start (9) and options is Back (8), each alone', () => {
    const pad = fakePad()
    const [gp, s] = makeGamepad([pad])
    pad.buttons[9].pressed = true
    GamepadInput.poll(gp, 1)
    expect(InputState.isDown(s, Act.magic)).toBe(true) // menu
    expect(InputState.isDown(s, Act.catchIt)).toBe(false) // options
    pad.buttons[9].pressed = false
    pad.buttons[8].pressed = true
    GamepadInput.poll(gp, 2)
    expect(InputState.isDown(s, Act.magic)).toBe(false)
    expect(InputState.isDown(s, Act.catchIt)).toBe(true)
  })

  test('connect and disconnect: non-standard pads are ignored; losing the pad releases it', () => {
    const pads: (FakePad | null)[] = [null, fakePad('')]
    const [gp, s] = makeGamepad(pads)
    const changes: boolean[] = []
    gp.onConnectionChange = (c) => changes.push(c)
    expect(gp.isConnected).toBe(false)
    GamepadInput.poll(gp, 0) // no pad: nothing happens
    const pad = fakePad()
    pads.push(pad)
    GamepadInput.refresh(gp)
    expect(gp.controller).toBe(2)
    expect(changes).toEqual([true])
    pad.buttons[0].pressed = true
    GamepadInput.poll(gp, 1)
    expect(InputState.isDown(s, Act.jump)).toBe(true)
    pads.pop()
    GamepadInput.refresh(gp)
    expect(changes).toEqual([true, false])
    expect(InputState.isDown(s, Act.jump)).toBe(false)
    GamepadInput.refresh(gp) // no change: no call
    expect(changes).toEqual([true, false])
  })

  test('the gamepad does not touch actions it does not bind, or other sources', () => {
    const pad = fakePad()
    const [gp, s] = makeGamepad([pad])
    InputState.set(s, Act.wand, true, InputState.InputSource.keyboard, 1, 0)
    InputState.set(s, Act.jump, true, InputState.InputSource.touch, 1, 0)
    GamepadInput.poll(gp, 1)
    expect(InputState.isDown(s, Act.wand)).toBe(true)
    expect(InputState.isDown(s, Act.jump)).toBe(true)
  })
})
