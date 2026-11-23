// Port of FairyWingsTests/InputTests.swift: buffered presses, typed words, the touch pad's hit
// testing and stick, and the reading pointer.
import { describe, expect, test } from 'bun:test'
import * as InputState from '../../../src/engine/input/inputState'
import * as KeyboardInput from '../../../src/engine/input/keyboardInput'
import * as Pointer from '../../../src/engine/input/pointer'
import * as TouchController from '../../../src/engine/input/touchController'
import { Act, ACT_COUNT, centre, makePad } from './fixtures'

const { keyboard, touch } = InputState.InputSource

describe('InputState', () => {
  test('buffered press counts once within the window', () => {
    const s = InputState.create(ACT_COUNT)
    InputState.set(s, Act.jump, true, touch, 1, 10.0)
    expect(InputState.isDown(s, Act.jump)).toBe(true)
    expect(InputState.take(s, Act.jump, 10.1, 130)).toBe(true)
    expect(InputState.take(s, Act.jump, 10.1, 130)).toBe(false) // a press is consumed once
  })

  test('buffered press expires', () => {
    const s = InputState.create(ACT_COUNT)
    InputState.set(s, Act.jump, true, keyboard, 1, 10.0)
    InputState.set(s, Act.jump, false, keyboard, 1, 10.02)
    expect(InputState.take(s, Act.jump, 10.2, 130)).toBe(false)
    // A quick tap (already released) still counts inside the window.
    InputState.set(s, Act.jump, true, keyboard, 1, 11.0)
    InputState.set(s, Act.jump, false, keyboard, 1, 11.03)
    expect(InputState.take(s, Act.jump, 11.1, 130)).toBe(true)
  })

  test('a second source does not re-press, and release needs both', () => {
    const s = InputState.create(ACT_COUNT)
    InputState.set(s, Act.left, true, keyboard, 1, 1)
    expect(InputState.take(s, Act.left, 1, 150)).toBe(true)
    InputState.set(s, Act.left, true, touch, 0.5, 1.05)
    expect(InputState.take(s, Act.left, 1.05, 150)).toBe(false) // already held by the keyboard
    expect(InputState.strength(s, Act.left)).toBe(1)
    InputState.set(s, Act.left, false, keyboard, 1, 1.1)
    expect(InputState.isDown(s, Act.left)).toBe(true)
    expect(InputState.strength(s, Act.left)).toBe(0.5)
    InputState.set(s, Act.left, false, touch, 1, 1.2)
    expect(InputState.isDown(s, Act.left)).toBe(false)
    expect(InputState.wasReleased(s, Act.left)).toBe(true)
    InputState.clearEdges(s)
    expect(InputState.wasReleased(s, Act.left)).toBe(false)
    expect(InputState.wasPressed(s, Act.left)).toBe(false)
  })

  test('typed words', () => {
    const s = InputState.create(ACT_COUNT)
    InputState.typeLetter(s, 'o'.charCodeAt(0), 5.0)
    InputState.typeLetter(s, 'k'.charCodeAt(0), 5.5)
    expect(InputState.typed(s, 'ok', 4)).toBe(true)
    expect(InputState.typed(s, 'ok', 5.2)).toBe(false) // the o was before since
    expect(InputState.typed(s, 'no', 0)).toBe(false)
    InputState.typeLetter(s, 'O'.charCodeAt(0), 10)
    InputState.typeLetter(s, 'K'.charCodeAt(0), 13)
    expect(InputState.typed(s, 'ok', 0)).toBe(false) // more than 2 s between letters
    InputState.forgetTyped(s)
    expect(InputState.typed(s, 'k', 0)).toBe(false)
  })
})

describe('TouchController', () => {
  test('button centres and hit testing', () => {
    const [pad] = makePad()
    // Jump: 104 pt, 32 from the right and bottom edges → centre (1366 − 32 − 52, 1024 − 32 − 52).
    expect(centre(pad, 0)).toEqual({ x: 1282, y: 940 })
    expect(TouchController.hitTest(pad, 1282, 940)).toBe(0)
    // Inside the slop (radius 52 + 16) but outside the drawn circle still counts.
    expect(TouchController.hitTest(pad, 1282 + 64, 940)).toBe(0)
    expect(TouchController.hitTest(pad, 1282 - 200, 700)).toBeNull()
    // Magic is 64 pt but gets the 72 pt minimum target + slop: radius 36 + 16 = 52.
    const magic = centre(pad, 2)
    expect(TouchController.hitTest(pad, magic.x, magic.y - 50)).toBe(2)
    // Hidden buttons never hit.
    const wings = centre(pad, 4)
    expect(TouchController.hitTest(pad, wings.x, wings.y)).not.toBe(4)
  })

  test('overlapping targets pick the nearest', () => {
    const [pad] = makePad()
    const jump = centre(pad, 0)
    const wand = centre(pad, 3)
    expect(TouchController.hitTest(pad, jump.x + (wand.x - jump.x) * 0.3, jump.y + (wand.y - jump.y) * 0.3)).toBe(0)
    expect(TouchController.hitTest(pad, jump.x + (wand.x - jump.x) * 0.7, jump.y + (wand.y - jump.y) * 0.7)).toBe(3)
  })

  test('buttons hold and release with multi-touch', () => {
    const [pad, input] = makePad()
    const jump = centre(pad, 0)
    const wand = centre(pad, 3)
    expect(TouchController.began(pad, 1, jump.x, jump.y, 1)).toBe(true)
    expect(TouchController.began(pad, 2, wand.x, wand.y, 1)).toBe(true)
    expect(InputState.isDown(input, Act.jump)).toBe(true)
    expect(InputState.isDown(input, Act.wand)).toBe(true)
    TouchController.ended(pad, 1, 2)
    expect(InputState.isDown(input, Act.jump)).toBe(false)
    expect(InputState.isDown(input, Act.wand)).toBe(true)
    expect(InputState.take(input, Act.jump, 1.1, 130)).toBe(true)
  })

  test('sentence-zone touches are not the pad’s', () => {
    const [pad] = makePad()
    expect(TouchController.isInSentenceZone(pad, 200, 100)).toBe(true)
    expect(TouchController.isInSentenceZone(pad, 200, 700)).toBe(false)
    expect(TouchController.began(pad, 3, 200, 100, 0)).toBe(false) // the stick never starts in the sentence zone
  })

  test('floating stick: dead zone, walk, run and crouch', () => {
    const [pad, input] = makePad()
    expect(TouchController.began(pad, 7, 300, 700, 0)).toBe(true)
    TouchController.moved(pad, 7, 310, 700, 0.01) // 10 pt: inside the 12 pt dead zone
    expect(InputState.isDown(input, Act.right)).toBe(false)
    TouchController.moved(pad, 7, 320, 700, 0.02) // 20 pt: walking
    expect(InputState.isDown(input, Act.right)).toBe(true)
    expect(InputState.isDown(input, Act.run)).toBe(false)
    expect(InputState.strength(input, Act.right)).toBeGreaterThan(0.44)
    expect(InputState.strength(input, Act.right)).toBeLessThan(1)
    TouchController.moved(pad, 7, 400, 700, 0.03) // past reach: the stick follows, full deflection
    expect(InputState.isDown(input, Act.run)).toBe(true)
    expect(InputState.strength(input, Act.right)).toBe(1)
    expect(pad.stickCentre.x).toBeCloseTo(400 - 64, 2)
    TouchController.moved(pad, 7, pad.stickCentre.x, pad.stickCentre.y + 60, 0.04) // pull down: crouch
    expect(InputState.isDown(input, Act.down)).toBe(true)
    expect(InputState.isDown(input, Act.right)).toBe(false)
    TouchController.ended(pad, 7, 0.05)
    expect(InputState.isDown(input, Act.down)).toBe(false)
    expect(pad.stickCentre).toEqual(TouchController.restPoint(pad, { x: 0, y: 0 }))
  })

  test('a gamepad hides and releases the pad', () => {
    const [pad, input] = makePad()
    const jump = centre(pad, 0)
    TouchController.began(pad, 1, jump.x, jump.y, 0)
    TouchController.setGamepadConnected(pad, true)
    expect(InputState.isDown(input, Act.jump)).toBe(false)
    expect(TouchController.isActive(pad)).toBe(false)
    expect(TouchController.began(pad, 2, jump.x, jump.y, 1)).toBe(false)
  })
})

describe('Pointer and keyboard', () => {
  test('a quick tap is seen once', () => {
    const p = Pointer.create()
    const aim = Pointer.createPointerAim()
    expect(Pointer.takeAim(p, 1440, 1080, aim)).toBe(false)
    Pointer.began(p, 1, 0.25, 0.1, 3)
    Pointer.ended(p, 1)
    expect(Pointer.takeAim(p, 1440, 1080, aim)).toBe(true)
    expect(aim.x).toBeCloseTo(-360, 2)
    expect(aim.y).toBeCloseTo(-432, 2)
    expect(aim.pressed).toBe(true)
    expect(Pointer.takeAim(p, 1440, 1080, aim)).toBe(false)
  })

  test('only the first finger is the pointer', () => {
    const p = Pointer.create()
    Pointer.began(p, 1, 0.5, 0.1, 0)
    Pointer.began(p, 2, 0.9, 0.1, 0)
    expect(p.touchID).toBe(1)
    Pointer.moved(p, 2, 0.9, 0.2)
    expect(p.u).toBe(0.5)
  })

  test('keyboard bindings and typing', () => {
    const s = InputState.create(ACT_COUNT)
    const k = KeyboardInput.create(s, [
      KeyboardInput.createKeyBinding('ArrowLeft', Act.left), KeyboardInput.createKeyBinding('KeyA', Act.left),
    ])
    KeyboardInput.handle(k, 'ArrowLeft', true, 0, 1)
    KeyboardInput.handle(k, 'KeyA', true, 0, 1.1)
    KeyboardInput.handle(k, 'ArrowLeft', false, 0, 1.2)
    expect(InputState.isDown(s, Act.left)).toBe(true) // A still holds it
    KeyboardInput.handle(k, 'KeyA', false, 0, 1.3)
    expect(InputState.isDown(s, Act.left)).toBe(false)
    expect(InputState.typed(s, 'a', 0)).toBe(true)
    KeyboardInput.handle(k, 'KeyO', true, KeyboardInput.Modifier.command, 2)
    expect(InputState.typed(s, 'o', 0)).toBe(false) // Command-key presses are ignored
  })
})
