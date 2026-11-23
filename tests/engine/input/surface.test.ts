// The canvas binding, driven through fake DOM targets: finger bookkeeping by pointerId, the mouse
// button filter, the text-field rule, focus loss, the Command-up release with key repeat ignored,
// the safe-area probe, gamepad events, and detach removing every listener.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import * as GamepadInput from '../../../src/engine/input/gamepadInput'
import * as InputState from '../../../src/engine/input/inputState'
import * as InputSystem from '../../../src/engine/input/inputSystem'
import * as KeyboardInput from '../../../src/engine/input/keyboardInput'
import * as Surface from '../../../src/engine/input/surface'
import {
  event, FakeElement, FakeInput, FakeResizeObserver, FakeTextArea, fakeDocument, fakeWindow, install, keyEvent, pointer,
  uninstall,
} from './fakeDom'
import { Act, ACT_COUNT, centre, makePad } from './fixtures'

type Pad = { connected: boolean; mapping: string; buttons: { pressed: boolean }[]; axes: number[] }

let canvas: FakeElement
let system: InputSystem.InputSystem
let pads: Pad[]
let detach: () => void

beforeAll(install)
afterAll(uninstall)

beforeEach(() => {
  install()
  canvas = new FakeElement()
  canvas.style.touchAction = 'auto'
  pads = []
  const [pad] = makePad()
  system = InputSystem.create(ACT_COUNT, pad.layout, [
    KeyboardInput.createKeyBinding('Space', Act.jump), KeyboardInput.createKeyBinding('ArrowLeft', Act.left),
  ], [GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.a, Act.jump)], () => pads)
  detach = Surface.attach(canvas as unknown as HTMLCanvasElement, system)
})

afterEach(() => detach())

function down(id: number, x: number, y: number, ms = 1000, extra: Record<string, unknown> = {}): Event {
  const e = pointer('pointerdown', id, x, y, ms, extra)
  canvas.dispatchEvent(e)
  return e
}

function key(type: 'keydown' | 'keyup', code: string, ms = 1000, extra: Record<string, unknown> = {}): Event {
  const e = keyEvent(type, code, ms, extra)
  fakeWindow.dispatchEvent(e)
  return e
}

describe('fingers by pointerId', () => {
  test('a touch is followed by its pointerId only, captured, and stamped in seconds', () => {
    const e = down(5, 300, 700, 2500)
    expect(e.defaultPrevented).toBe(true)
    expect(canvas.captured).toEqual([5])
    expect(system.touch.stickTouch).toBe(5)
    const stray = pointer('pointermove', 9, 600, 700, 2510) // never went down here: never reaches the game
    canvas.dispatchEvent(stray)
    expect(stray.defaultPrevented).toBe(false)
    expect(system.touch.lastTime).toBe(2.5)
    expect(system.touch.knob).toEqual({ x: 300, y: 700 })
    canvas.dispatchEvent(pointer('pointermove', 5, 340, 700, 2520))
    expect(InputState.isDown(system.state, Act.right)).toBe(true)
    expect(InputState.pressedAt(system.state, Act.right)).toBeCloseTo(2.52, 9)
    canvas.dispatchEvent(pointer('pointerup', 5, 340, 700, 2530))
    expect(InputState.isDown(system.state, Act.right)).toBe(false)
    // The lostpointercapture after an up is not a second lift; a fresh stick touch is unaffected by it.
    down(6, 300, 700, 2540)
    canvas.dispatchEvent(pointer('lostpointercapture', 5, 0, 0, 2550))
    expect(system.touch.stickTouch).toBe(6)
  })

  test('cancel and a lost capture without an up end the touch; two fingers are independent', () => {
    const jump = centre(system.touch, 0)
    down(1, 300, 700)
    down(2, jump.x, jump.y)
    canvas.dispatchEvent(pointer('pointercancel', 2, jump.x, jump.y, 1100))
    expect(InputState.isDown(system.state, Act.jump)).toBe(false)
    expect(system.touch.stickTouch).toBe(1)
    canvas.dispatchEvent(pointer('lostpointercapture', 1, 0, 0, 1200))
    expect(system.touch.stickTouch).toBeNull()
  })

  test('positions are relative to the canvas, re-read on layout', () => {
    canvas.rect = { left: 100, top: 50, width: 1366, height: 1024 }
    FakeResizeObserver.all[0].fire()
    down(3, 100 + 683, 50 + 256)
    expect(system.pointer.touchID).toBe(3)
    expect(system.pointer.u).toBeCloseTo(0.5, 9)
    expect(system.pointer.v).toBeCloseTo(0.25, 9)
  })

  test('a mouse is one finger: its main button only, and no hover', () => {
    canvas.dispatchEvent(pointer('pointermove', 1, 300, 700, 1000, { pointerType: 'mouse' }))
    const right = down(1, 300, 700, 1000, { pointerType: 'mouse', button: 2 })
    expect(right.defaultPrevented).toBe(false)
    expect(system.touch.stickTouch).toBeNull()
    down(1, 300, 700, 1000, { pointerType: 'mouse', button: 0 })
    expect(system.touch.stickTouch).toBe(1)
  })
})

describe('keys and text fields', () => {
  test('bound keys hold their action and lose the browser default; Control combinations pass through', () => {
    expect(key('keydown', 'Space').defaultPrevented).toBe(true)
    expect(InputState.isDown(system.state, Act.jump)).toBe(true)
    expect(key('keydown', 'Tab').defaultPrevented).toBe(false) // unbound: the browser's
    expect(key('keydown', 'ArrowLeft', 1000, { ctrlKey: true }).defaultPrevented).toBe(false)
    expect(InputState.isDown(system.state, Act.left)).toBe(false)
  })

  test('a focused text field takes the keys; a checkbox does not', () => {
    for (const field of [new FakeInput('text'), new FakeInput('search'), new FakeTextArea()]) {
      fakeDocument.activeElement = field
      expect(key('keydown', 'Space').defaultPrevented).toBe(false)
      expect(InputState.isDown(system.state, Act.jump)).toBe(false)
    }
    const editable = new FakeElement()
    editable.isContentEditable = true
    fakeDocument.activeElement = editable
    key('keydown', 'KeyO')
    expect(system.state.typedCount).toBe(0)
    fakeDocument.activeElement = new FakeInput('checkbox')
    key('keydown', 'Space')
    expect(InputState.isDown(system.state, Act.jump)).toBe(true)
  })

  test('focusing a text field lets go of everything; tapping the canvas gives the focus back', () => {
    key('keydown', 'Space')
    const field = new FakeInput('text')
    const focusIn = event('focusin', { target: field })
    fakeDocument.dispatchEvent(focusIn)
    expect(InputState.isDown(system.state, Act.jump)).toBe(false)
    fakeDocument.activeElement = field
    down(1, 300, 700)
    expect(fakeDocument.activeElement).toBe(fakeDocument.body)
    // Focusing a checkbox lets go of nothing.
    key('keydown', 'Space', 2000)
    fakeDocument.dispatchEvent(event('focusin', { target: new FakeInput('checkbox') }))
    expect(InputState.isDown(system.state, Act.jump)).toBe(true)
  })

  test('when Command lifts every key is let go, and auto-repeat never brings a key back', () => {
    key('keydown', 'Space', 1000)
    key('keydown', 'MetaLeft', 1100, { metaKey: true })
    key('keyup', 'MetaLeft', 1200)
    expect(InputState.isDown(system.state, Act.jump)).toBe(false)
    expect(InputState.take(system.state, Act.jump, 1.0, 130)).toBe(true) // the one real press
    // Space is still physically down: its repeats keep coming, but no phantom second jump.
    const repeat = key('keydown', 'Space', 1230, { repeat: true })
    key('keydown', 'Space', 1260, { repeat: true })
    expect(repeat.defaultPrevented).toBe(true)
    expect(InputState.isDown(system.state, Act.jump)).toBe(false)
    expect(InputState.take(system.state, Act.jump, 1.3, 130)).toBe(false)
    // Only a fresh press counts again.
    key('keyup', 'Space', 1300)
    key('keydown', 'Space', 1400)
    expect(InputState.pressedAt(system.state, Act.jump)).toBeCloseTo(1.4, 9)
  })

  test('a repeat that arrives first is ignored too', () => {
    key('keydown', 'ArrowLeft', 1000, { repeat: true })
    expect(InputState.isDown(system.state, Act.left)).toBe(false)
  })
})

describe('focus, layout, gamepads and detach', () => {
  test('window blur, page hide and a hidden page let go of everything; a visible one does not', () => {
    for (const lose of [
      () => fakeWindow.dispatchEvent(event('blur', {})),
      () => fakeWindow.dispatchEvent(event('pagehide', {})),
      () => {
        fakeDocument.visibilityState = 'hidden'
        fakeDocument.dispatchEvent(event('visibilitychange', {}))
      },
    ]) {
      fakeDocument.visibilityState = 'visible'
      key('keyup', 'Space')
      key('keydown', 'Space')
      down(1, 300, 700)
      canvas.dispatchEvent(pointer('pointermove', 1, 340, 700, 1010))
      lose()
      expect(InputState.isDown(system.state, Act.jump)).toBe(false)
      expect(InputState.isDown(system.state, Act.right)).toBe(false)
      // The lost finger's later events are ignored.
      canvas.dispatchEvent(pointer('pointermove', 1, 380, 700, 1020))
      expect(system.touch.stickTouch).toBeNull()
    }
    fakeDocument.visibilityState = 'visible'
    key('keyup', 'Space')
    key('keydown', 'Space')
    fakeDocument.dispatchEvent(event('visibilitychange', {}))
    expect(InputState.isDown(system.state, Act.jump)).toBe(true)
  })

  test('size and insets come from the canvas and the probe; an inset change alone is noticed', () => {
    const observer = FakeResizeObserver.all[0]
    const probe = fakeDocument.createdProbes[0]
    expect(observer.observed.map((o) => [o.target === canvas, o.target === probe, o.box])).toEqual([
      [true, false, 'content-box'], [false, true, 'border-box'],
    ])
    probe.computed = { paddingTop: '24px', paddingLeft: '0px', paddingBottom: '20px', paddingRight: '0px' }
    observer.fire()
    expect(system.touch.insets).toEqual({ top: 24, left: 0, bottom: 20, right: 0 })
    expect(system.surfaceSize).toEqual({ width: 1366, height: 1024 })
    canvas.rect = { left: 0, top: 0, width: 1180, height: 820 }
    fakeWindow.dispatchEvent(event('resize', {}))
    expect(system.surfaceSize).toEqual({ width: 1180, height: 820 })
  })

  test('gamepad connect and disconnect events re-pick the controller', () => {
    pads.push({ connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0] })
    fakeWindow.dispatchEvent(event('gamepadconnected', {}))
    expect(system.gamepad.isConnected).toBe(true)
    pads.pop()
    fakeWindow.dispatchEvent(event('gamepaddisconnected', {}))
    expect(system.gamepad.isConnected).toBe(false)
  })

  test('detach removes every listener, the probe and the observers, restores touch-action and lets go', () => {
    expect(canvas.listenerCount()).toBeGreaterThan(0)
    expect(fakeWindow.listenerCount()).toBeGreaterThan(0)
    expect(fakeDocument.listenerCount()).toBeGreaterThan(0)
    expect(canvas.style.touchAction).toBe('none')
    key('keydown', 'Space')
    detach()
    expect(canvas.listenerCount()).toBe(0)
    expect(fakeWindow.listenerCount()).toBe(0)
    expect(fakeDocument.listenerCount()).toBe(0)
    expect(FakeResizeObserver.all[0].observed).toEqual([])
    expect(fakeDocument.createdProbes[0].removed).toBe(true)
    expect(canvas.style.touchAction).toBe('auto')
    expect(InputState.isDown(system.state, Act.jump)).toBe(false)
    // Events after detach reach nothing.
    key('keydown', 'Space', 3000)
    expect(InputState.isDown(system.state, Act.jump)).toBe(false)
    detach = () => {}
  })
})

describe('Safari defaults', () => {
  test('touch, menu, selection, double-click and drag defaults are cancelled on the canvas; gestures on the document', () => {
    for (const type of ['touchstart', 'touchmove', 'touchend', 'contextmenu', 'selectstart', 'dblclick', 'dragstart']) {
      const e = event(type, {})
      canvas.dispatchEvent(e)
      expect([type, e.defaultPrevented]).toEqual([type, true])
    }
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
      const e = event(type, {})
      fakeDocument.dispatchEvent(e)
      expect([type, e.defaultPrevented]).toEqual([type, true])
    }
  })
})
