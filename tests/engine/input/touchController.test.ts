// Cases beyond InputTests.swift: stick thresholds and the up arc, hit slop edges, routing of a touch
// to what it began on, visibility, enabling, insets, the animations and the draw list.
import { describe, expect, test } from 'bun:test'
import * as InputState from '../../../src/engine/input/inputState'
import * as TouchController from '../../../src/engine/input/touchController'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { Shape } from '../../../src/engine/render/shape'
import { Act, ACT_COUNT, centre, makePad } from './fixtures'

const FORWARD = 9 // an extra action for the stick's `up`
const STICK_X = 300
const STICK_Y = 700

/** The fixture pad's buttons with a stick that also holds `up`. */
function makeUpPad(): [TouchController.TouchController, InputState.InputState] {
  const [base] = makePad()
  const input = InputState.create(ACT_COUNT + 1)
  const layout = TouchController.createTouchLayout(
    undefined, TouchController.createStickActions(Act.left, Act.right, Act.down, Act.run, FORWARD), base.layout.buttons,
  )
  const pad = TouchController.create(layout, input)
  TouchController.setScreen(pad, 1366, 1024)
  return [pad, input]
}

/**
 * A pad whose thresholds are dyadic, so a thumb can land exactly ON each one (the iOS values, 0.55
 * and π/8, cannot be hit exactly in floating point): runAt 0.5 = 32 pt, downAt 0.75 = 48 pt,
 * upAt 0.75 = 48 pt, straightUp the angle of (16, −48), upDiagonal the angle of (48, −16).
 */
function makeExactPad(): [TouchController.TouchController, InputState.InputState] {
  const input = InputState.create(ACT_COUNT + 1)
  const stick = TouchController.createStickConfig({
    runAt: 0.5, downAt: 0.75, upAt: 0.75, straightUp: Math.atan2(0.25, 0.75), upDiagonal: Math.atan2(0.75, 0.25),
  })
  const layout = TouchController.createTouchLayout(stick, TouchController.createStickActions(Act.left, Act.right, Act.down, Act.run, FORWARD), [])
  const pad = TouchController.create(layout, input)
  TouchController.setScreen(pad, 1366, 1024)
  return [pad, input]
}

/** Puts the thumb down at the stick spot and moves it by (dx, dy) points. */
function push(pad: TouchController.TouchController, dx: number, dy: number): void {
  TouchController.began(pad, 1, STICK_X, STICK_Y, 0)
  TouchController.moved(pad, 1, STICK_X + dx, STICK_Y + dy, 0.01)
}

function polar(pad: TouchController.TouchController, angleFromUp: number, length: number): void {
  push(pad, Math.sin(angleFromUp) * length, -Math.cos(angleFromUp) * length)
}

describe('stick thresholds', () => {
  test('strength: 0.45 just past the dead zone, rising to 1 at runAt', () => {
    const [pad, input] = makePad()
    push(pad, 12, 0) // exactly the dead zone: not moving
    expect(InputState.isDown(input, Act.right)).toBe(false)
    expect(pad.stickStrength).toBe(0)
    TouchController.moved(pad, 1, STICK_X + 12.01, STICK_Y, 0.02)
    expect(InputState.strength(input, Act.right)).toBeCloseTo(0.45, 3)
    TouchController.moved(pad, 1, STICK_X + 20, STICK_Y, 0.03)
    // across 20/64, dz 12/64: 0.45 + 0.55 · (0.3125 − 0.1875) / (0.55 − 0.1875)
    expect(InputState.strength(input, Act.right)).toBeCloseTo(0.45 + (0.55 * 0.125) / 0.3625, 9)
    expect(InputState.isDown(input, Act.run)).toBe(false)
    TouchController.moved(pad, 1, STICK_X + 0.55 * 64 - 0.01, STICK_Y, 0.04) // just short of runAt: walks
    expect(InputState.isDown(input, Act.run)).toBe(false)
    expect(InputState.strength(input, Act.right)).toBeLessThan(1)
    TouchController.moved(pad, 1, STICK_X + 0.55 * 64 + 1e-6, STICK_Y, 0.05) // just past runAt: runs, full strength
    expect(InputState.isDown(input, Act.run)).toBe(true)
    expect(InputState.strength(input, Act.right)).toBeCloseTo(1, 9)
    expect(InputState.strength(input, Act.run)).toBe(1)
  })

  test('left mirrors right; the dead zone counts across only', () => {
    const [pad, input] = makePad()
    push(pad, -30, 0)
    expect(InputState.isDown(input, Act.left)).toBe(true)
    expect(InputState.isDown(input, Act.right)).toBe(false)
    expect(pad.stickDirection).toBe(0)
    TouchController.moved(pad, 1, STICK_X + 5, STICK_Y - 50, 0.02) // far up, little across: no walking
    expect(InputState.isDown(input, Act.left)).toBe(false)
    expect(InputState.isDown(input, Act.right)).toBe(false)
  })

  test('crouch needs downAt and more down than across', () => {
    const [pad, input] = makePad()
    push(pad, 0, 0.6 * 64 + 1e-6)
    expect(InputState.isDown(input, Act.down)).toBe(true)
    expect(pad.stickDirection).toBe(5)
    TouchController.moved(pad, 1, STICK_X, STICK_Y + 0.6 * 64 - 0.01, 0.02)
    expect(InputState.isDown(input, Act.down)).toBe(false)
    TouchController.moved(pad, 1, STICK_X + 45, STICK_Y + 45, 0.03) // diagonal: across equals down
    expect(InputState.isDown(input, Act.down)).toBe(false)
    expect(InputState.isDown(input, Act.right)).toBe(true)
  })

  test('up arc: straight up is up alone, the diagonal adds a side, further round is the side alone', () => {
    const [pad, input] = makeUpPad()
    polar(pad, 0.2, 50) // within π/8 of straight up
    expect(InputState.isDown(input, FORWARD)).toBe(true)
    expect(InputState.isDown(input, Act.right)).toBe(false)
    expect(pad.stickDirection).toBe(2)
    TouchController.ended(pad, 1, 0.1)
    polar(pad, -0.9, 50) // between π/8 and 3π/8, to the left
    expect(InputState.isDown(input, FORWARD)).toBe(true)
    expect(InputState.isDown(input, Act.left)).toBe(true)
    expect(pad.stickDirection).toBe(1)
    TouchController.ended(pad, 1, 0.2)
    polar(pad, 0.9, 50)
    expect(pad.stickDirection).toBe(3)
    TouchController.ended(pad, 1, 0.3)
    polar(pad, 1.3, 50) // past 3π/8: just right
    expect(InputState.isDown(input, FORWARD)).toBe(false)
    expect(InputState.isDown(input, Act.right)).toBe(true)
    expect(pad.stickDirection).toBe(4)
    TouchController.ended(pad, 1, 0.4)
    polar(pad, 0, 0.59 * 64) // short of upAt
    expect(InputState.isDown(input, FORWARD)).toBe(false)
    expect(pad.stickDirection).toBe(-1)
  })

  test('up alone means no walking, even pushed well sideways inside the straight-up arc', () => {
    const [pad, input] = makeUpPad()
    polar(pad, 0.38, 60) // 22 pt across, past the 12 pt dead zone, but within π/8 of up
    expect(Math.abs(pad.knob.x - pad.stickCentre.x)).toBeGreaterThan(12)
    expect(InputState.isDown(input, FORWARD)).toBe(true)
    expect(InputState.isDown(input, Act.right)).toBe(false)
    expect(pad.stickDirection).toBe(2)
    TouchController.ended(pad, 1, 0.1)
    polar(pad, -0.38, 60)
    expect(InputState.isDown(input, Act.left)).toBe(false)
  })

  test('exactly on each threshold: runAt, downAt and upAt count (≥), straightUp and upDiagonal include their edge (≤)', () => {
    const [pad, input] = makeExactPad()
    push(pad, 32, 0) // across = runAt exactly
    expect(pad.stickVector.x).toBe(0.5)
    expect(InputState.isDown(input, Act.run)).toBe(true)
    TouchController.moved(pad, 1, STICK_X + 31, STICK_Y, 0.02)
    expect(InputState.isDown(input, Act.run)).toBe(false)
    TouchController.moved(pad, 1, STICK_X, STICK_Y + 48, 0.03) // down = downAt exactly
    expect(pad.stickVector.y).toBe(0.75)
    expect(InputState.isDown(input, Act.down)).toBe(true)
    TouchController.moved(pad, 1, STICK_X, STICK_Y + 47, 0.04)
    expect(InputState.isDown(input, Act.down)).toBe(false)
    TouchController.moved(pad, 1, STICK_X, STICK_Y - 48, 0.05) // length = upAt exactly, straight up
    expect(InputState.isDown(input, FORWARD)).toBe(true)
    expect(pad.stickDirection).toBe(2)
    TouchController.moved(pad, 1, STICK_X, STICK_Y - 47, 0.06)
    expect(InputState.isDown(input, FORWARD)).toBe(false)
    TouchController.moved(pad, 1, STICK_X + 16, STICK_Y - 48, 0.07) // tilt = straightUp exactly: up alone
    expect(pad.stickDirection).toBe(2)
    expect(InputState.isDown(input, Act.right)).toBe(false)
    TouchController.moved(pad, 1, STICK_X + 17, STICK_Y - 48, 0.08) // just round from it: up-right
    expect(pad.stickDirection).toBe(3)
    expect(InputState.isDown(input, Act.right)).toBe(true)
    TouchController.moved(pad, 1, STICK_X + 48, STICK_Y - 16, 0.09) // tilt = upDiagonal exactly: still up-right
    expect(pad.stickDirection).toBe(3)
    expect(InputState.isDown(input, FORWARD)).toBe(true)
    TouchController.moved(pad, 1, STICK_X + 48, STICK_Y - 15, 0.1) // past it: right alone
    expect(pad.stickDirection).toBe(4)
    expect(InputState.isDown(input, FORWARD)).toBe(false)
  })

  test('without an up action, pushing straight up does nothing', () => {
    const [pad, input] = makePad()
    polar(pad, 0.1, 60)
    expect(InputState.isDown(input, Act.left)).toBe(false)
    expect(InputState.isDown(input, Act.right)).toBe(false)
    expect(pad.stickDirection).toBe(-1)
  })

  test('the stick follows a thumb dragged past reach, and only its own touch moves it', () => {
    const [pad] = makePad()
    push(pad, 0, 0)
    TouchController.moved(pad, 2, 900, 900, 0.02) // another finger
    expect(pad.knob).toEqual({ x: STICK_X, y: STICK_Y })
    TouchController.moved(pad, 1, STICK_X - 100, STICK_Y, 0.03)
    expect(pad.stickCentre.x).toBeCloseTo(STICK_X - 100 + 64, 9)
    expect(pad.stickVector.x).toBeCloseTo(-1, 9)
    // A second thumb in the stick zone does not take the stick.
    expect(TouchController.began(pad, 3, 200, 600, 0.04)).toBe(false)
    expect(pad.stickTouch).toBe(1)
  })

  test('the stick zone is the left half below the sentence zone', () => {
    const [pad] = makePad()
    expect(TouchController.isInStickZone(pad, 682, 700)).toBe(true)
    expect(TouchController.isInStickZone(pad, 683, 700)).toBe(false)
    expect(TouchController.isInStickZone(pad, 100, 299)).toBe(false)
    expect(TouchController.began(pad, 1, 900, 500, 0)).toBe(false) // right half, no button
  })
})

describe('buttons', () => {
  test('hit slop: the target edge counts, just past it does not', () => {
    const [pad] = makePad()
    const jump = centre(pad, 0)
    expect(TouchController.hitTest(pad, jump.x + 68, jump.y)).toBe(0)
    expect(TouchController.hitTest(pad, jump.x + 68.01, jump.y)).toBeNull()
    const magic = centre(pad, 2) // 64 pt drawn, 72 pt target: 36 + 16
    expect(TouchController.hitTest(pad, magic.x - 52, magic.y)).toBe(2)
    expect(TouchController.hitTest(pad, magic.x - 52.01, magic.y)).toBeNull()
  })

  test('a button touch stays with the button wherever it slides, and a second finger on it is ignored', () => {
    const [pad, input] = makePad()
    const jump = centre(pad, 0)
    TouchController.began(pad, 1, jump.x, jump.y, 0)
    TouchController.moved(pad, 1, 100, 900, 0.1) // slid into the stick zone
    expect(InputState.isDown(input, Act.jump)).toBe(true)
    expect(pad.stickTouch).toBeNull()
    expect(TouchController.began(pad, 2, jump.x + 5, jump.y, 0.2)).toBe(true) // taken, but…
    TouchController.ended(pad, 2, 0.3) // …its lifting does not release the first finger's press
    expect(InputState.isDown(input, Act.jump)).toBe(true)
    expect(TouchController.isPressed(pad, 0)).toBe(true)
    TouchController.ended(pad, 1, 0.4)
    expect(TouchController.isPressed(pad, 0)).toBe(false)
  })

  test('hiding a held button releases it; showing makes it hit', () => {
    const [pad, input] = makePad()
    const jump = centre(pad, 0)
    TouchController.began(pad, 1, jump.x, jump.y, 0.5)
    TouchController.setButtonVisible(pad, 0, false)
    expect(InputState.isDown(input, Act.jump)).toBe(false)
    expect(TouchController.hitTest(pad, jump.x, jump.y)).toBeNull()
    const wings = centre(pad, 4)
    TouchController.setButtonVisible(pad, 4, true)
    expect(TouchController.hitTest(pad, wings.x, wings.y)).toBe(4)
    TouchController.setButtonVisible(pad, 99, true) // out of range: ignored
  })

  test('the pad keeps its own copy of the layout', () => {
    const input = InputState.create(ACT_COUNT)
    const icon = TouchController.createTouchIcon(Shape.butterfly, 0.62)
    const layout = TouchController.createTouchLayout(undefined, TouchController.createStickActions(0, 1, 2, null), [
      TouchController.createTouchButton(Act.wings, 64, 78, 330, Color.WHITE, Color.WHITE, icon, false),
    ])
    const a = TouchController.create(layout, input)
    const b = TouchController.create(layout, input)
    TouchController.setButtonVisible(a, 0, true)
    expect(layout.buttons[0].isVisible).toBe(false)
    expect(b.layout.buttons[0].isVisible).toBe(false)
  })

  test('bindings outside the action count are refused', () => {
    const input = InputState.create(3)
    const actions = TouchController.createStickActions(0, 1, 2, 3)
    expect(() => TouchController.create(TouchController.createTouchLayout(undefined, actions, []), input)).toThrow()
  })
})

describe('screen, enabling and the gamepad', () => {
  test('isEnabled and gamepadConnected change only through their setters (the Swift didSet)', () => {
    const [pad] = makePad()
    // @ts-expect-error — read-only: a direct write would skip the release.
    pad.isEnabled = false
    // @ts-expect-error — read-only: a direct write would skip the release.
    pad.gamepadConnected = true
  })

  test('insets move the buttons, the rest point and the sentence zone', () => {
    const [pad] = makePad()
    TouchController.setScreen(pad, 1366, 1024, 24, 10, 20, 30)
    expect(centre(pad, 0)).toEqual({ x: 1366 - 30 - 32 - 52, y: 1024 - 20 - 32 - 52 })
    expect(TouchController.restPoint(pad, { x: 0, y: 0 })).toEqual({ x: 10 + 140, y: 1024 - 20 - 140 })
    expect(pad.stickCentre).toEqual({ x: 150, y: 864 })
    expect(TouchController.isInSentenceZone(pad, 0, 323)).toBe(true)
    expect(TouchController.isInSentenceZone(pad, 0, 324)).toBe(false)
  })

  test('a held stick keeps its place through a resize', () => {
    const [pad] = makePad()
    push(pad, 30, 0)
    TouchController.setScreen(pad, 1024, 768)
    expect(pad.stickCentre).toEqual({ x: STICK_X, y: STICK_Y })
  })

  test('disabling releases everything at the last touch time and refuses touches until enabled', () => {
    const [pad, input] = makePad()
    push(pad, 40, 0)
    expect(InputState.isDown(input, Act.right)).toBe(true)
    TouchController.setEnabled(pad, false)
    expect(InputState.isDown(input, Act.right)).toBe(false)
    expect(pad.stickTouch).toBeNull()
    expect(TouchController.began(pad, 2, STICK_X, STICK_Y, 1)).toBe(false)
    TouchController.setEnabled(pad, true)
    expect(TouchController.began(pad, 2, STICK_X, STICK_Y, 1)).toBe(true)
  })

  test('hidesWhenGamepadConnected = false keeps the pad with a controller attached', () => {
    const [pad, input] = makePad()
    pad.hidesWhenGamepadConnected = false
    const jump = centre(pad, 0)
    TouchController.began(pad, 1, jump.x, jump.y, 0)
    TouchController.setGamepadConnected(pad, true)
    expect(InputState.isDown(input, Act.jump)).toBe(true)
    expect(TouchController.isActive(pad)).toBe(true)
  })
})

// NOTE: draw's parameters (positions, sizes, colours, alphas, order) are pinned after the renderer
// merges and the headless Quads records instance data; until then only the quad counts are checked.
describe('animation and drawing', () => {
  test('the pad fades out over fadeTime and the stick glides home', () => {
    const [pad] = makePad()
    push(pad, 40, 0)
    TouchController.update(pad, 1 / 60)
    expect(pad.drawnKnob).toEqual({ x: STICK_X + 40, y: STICK_Y })
    TouchController.ended(pad, 1, 0.1)
    TouchController.update(pad, 0.25 / 3 / 2) // half of one follow: halfway home
    const rest = TouchController.restPoint(pad, { x: 0, y: 0 })
    expect(pad.drawnKnob.x).toBeCloseTo((STICK_X + 40 + rest.x) / 2, 9)
    TouchController.update(pad, 1) // follow clamps at 1: home
    expect(pad.drawnKnob.x).toBeCloseTo(rest.x, 9)
    TouchController.setEnabled(pad, false)
    TouchController.update(pad, 0.15)
    expect(pad.fade).toBeCloseTo(0.5, 9)
    TouchController.update(pad, 0.15)
    expect(pad.fade).toBe(0)
  })

  test('draw: 13 stick quads, 5 per visible button plus twinkles, arrows when asked, nothing when faded', () => {
    const [pad] = makePad()
    const r = Quads.create()
    TouchController.draw(pad, r)
    expect(r.quadCount).toBe(13 + 4 * 5) // the wings button is hidden
    pad.layout.buttons[0].icon.twinkles = 3
    r.quadCount = 0
    TouchController.draw(pad, r)
    expect(r.quadCount).toBe(13 + 4 * 5 + 3)
    pad.showsDirections = true
    r.quadCount = 0
    TouchController.draw(pad, r)
    expect(r.quadCount).toBe(13 + 4 * 5 + 3 + 6 * 2) // no lit arrow: no arrow halos
    push(pad, 0, 50)
    TouchController.update(pad, 1)
    r.quadCount = 0
    TouchController.draw(pad, r)
    expect(r.quadCount).toBe(13 + 4 * 5 + 3 + 6 * 2 + 1) // the down arrow glows
    TouchController.setEnabled(pad, false)
    TouchController.update(pad, 1)
    r.quadCount = 0
    TouchController.draw(pad, r)
    expect(r.quadCount).toBe(0)
  })
})
