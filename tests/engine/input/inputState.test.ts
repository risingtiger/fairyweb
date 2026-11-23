// Cases beyond InputTests.swift: buffered presses across steps, sources, edges, typed words.
import { describe, expect, test } from 'bun:test'
import * as InputState from '../../../src/engine/input/inputState'
import { Act, ACT_COUNT } from './fixtures'

const { keyboard, gamepad, touch, script } = InputState.InputSource
const STEP = 1 / 120

function typeWord(s: InputState.InputState, word: string, start: number, gap: number): void {
  for (let i = 0; i < word.length; i++) InputState.typeLetter(s, word.charCodeAt(i), start + i * gap)
}

describe('buffered presses across steps', () => {
  test('a tap between steps is taken by the first step that asks, within the buffer', () => {
    const s = InputState.create(ACT_COUNT)
    // Pressed and released between two 120 Hz steps.
    InputState.set(s, Act.jump, true, touch, 1, 1.0)
    InputState.set(s, Act.jump, false, touch, 1, 1.004)
    // The game can't jump for the next 15 steps (125 ms) — still inside the 130 ms buffer.
    let taken = 0
    let takenAt = -1
    for (let i = 1; i <= 20; i++) {
      const now = 1.0 + i * STEP
      if (i >= 15 && InputState.take(s, Act.jump, now, 130)) {
        taken += 1
        takenAt = i
      }
    }
    expect(taken).toBe(1)
    expect(takenAt).toBe(15)
  })

  test('the window edge is inclusive and a press is not consumed by a late ask', () => {
    const s = InputState.create(ACT_COUNT)
    InputState.set(s, Act.catchIt, true, keyboard, 1, 2.0)
    expect(InputState.take(s, Act.catchIt, 2.0 + 0.151, 150)).toBe(false)
    // A late (failed) ask leaves the press untaken: an ask with a longer buffer still gets it.
    expect(InputState.take(s, Act.catchIt, 2.0 + 0.151, 250)).toBe(true)
    // Exactly on the edge counts (≤).
    InputState.set(s, Act.catchIt, false, keyboard, 1, 2.2)
    InputState.set(s, Act.catchIt, true, keyboard, 1, 3.0)
    expect(InputState.take(s, Act.catchIt, 3.125, 125)).toBe(true)
  })

  test('holding does not re-press; a new press after release does', () => {
    const s = InputState.create(ACT_COUNT)
    InputState.set(s, Act.jump, true, keyboard, 1, 1)
    expect(InputState.take(s, Act.jump, 1.01, 130)).toBe(true)
    InputState.set(s, Act.jump, true, keyboard, 1, 1.02) // still held: same press
    expect(InputState.take(s, Act.jump, 1.03, 130)).toBe(false)
    InputState.set(s, Act.jump, false, keyboard, 1, 1.5)
    InputState.set(s, Act.jump, true, keyboard, 1, 1.6)
    expect(InputState.pressedAt(s, Act.jump)).toBe(1.6)
    expect(InputState.take(s, Act.jump, 1.61, 130)).toBe(true)
  })

  test('never pressed: pressedAt is −∞ and take is false', () => {
    const s = InputState.create(ACT_COUNT)
    expect(InputState.pressedAt(s, Act.wand)).toBe(-Infinity)
    expect(InputState.take(s, Act.wand, 0, 1e9)).toBe(false)
  })
})

describe('sources, strength and edges', () => {
  test('strength is clamped and is the strongest source', () => {
    const s = InputState.create(ACT_COUNT)
    InputState.set(s, Act.right, true, gamepad, 1.7, 0)
    expect(InputState.strength(s, Act.right)).toBe(1)
    InputState.set(s, Act.right, true, gamepad, 0.4, 0)
    InputState.set(s, Act.right, true, touch, 0.6, 0)
    expect(InputState.strength(s, Act.right)).toBeCloseTo(0.6, 9)
    InputState.set(s, Act.right, true, touch, -2, 0)
    expect(InputState.strength(s, Act.right)).toBeCloseTo(0.4, 9)
    expect(InputState.strength(s, Act.left)).toBe(0)
  })

  test('pressed and released in one frame shows both edges', () => {
    const s = InputState.create(ACT_COUNT)
    InputState.set(s, Act.jump, true, touch, 1, 0)
    InputState.set(s, Act.jump, false, touch, 1, 0.001)
    expect(InputState.wasPressed(s, Act.jump)).toBe(true)
    expect(InputState.wasReleased(s, Act.jump)).toBe(true)
    expect(InputState.isDown(s, Act.jump)).toBe(false)
    InputState.clearEdges(s)
    expect(InputState.wasPressed(s, Act.jump)).toBe(false)
  })

  test('releaseAll(source) lets go of that source only; releaseAll(null) of every source', () => {
    const s = InputState.create(ACT_COUNT)
    InputState.set(s, Act.left, true, keyboard, 1, 0)
    InputState.set(s, Act.right, true, script, 1, 0)
    InputState.set(s, Act.right, true, gamepad, 0.5, 0)
    InputState.releaseAll(s, gamepad, 1)
    expect(InputState.isDown(s, Act.left)).toBe(true)
    expect(InputState.isDown(s, Act.right)).toBe(true)
    expect(InputState.strength(s, Act.right)).toBe(1)
    InputState.clearEdges(s)
    InputState.releaseAll(s, null, 2)
    expect(InputState.isDown(s, Act.left)).toBe(false)
    expect(InputState.isDown(s, Act.right)).toBe(false)
    expect(InputState.wasReleased(s, Act.left)).toBe(true)
    expect(InputState.wasReleased(s, Act.jump)).toBe(false) // never held: no edge
  })

  test('an action outside 0..<actionCount is refused at load time', () => {
    const s = InputState.create(ACT_COUNT)
    expect(() => InputState.checkAction(s, ACT_COUNT)).toThrow()
    expect(() => InputState.checkAction(s, -1)).toThrow()
    expect(() => InputState.checkAction(s, 1.5)).toThrow()
    expect(() => InputState.checkAction(s, 0)).not.toThrow()
  })
})

describe('typed words', () => {
  test('gaps: exactly gapMs apart still counts, more does not; a custom gap', () => {
    const s = InputState.create(ACT_COUNT)
    typeWord(s, 'ok', 10, 2.0)
    expect(InputState.typed(s, 'ok', 0)).toBe(true)
    typeWord(s, 'ok', 20, 2.001)
    expect(InputState.typed(s, 'ok', 0)).toBe(false)
    expect(InputState.typed(s, 'ok', 0, 2500)).toBe(true)
    typeWord(s, 'ok', 30, 0.4)
    expect(InputState.typed(s, 'ok', 0, 300)).toBe(false)
  })

  test('only the latest letters count, case-insensitively, and since is strict', () => {
    const s = InputState.create(ACT_COUNT)
    typeWord(s, 'OKa', 1, 0.1)
    expect(InputState.typed(s, 'ok', 0)).toBe(false) // the a came after
    expect(InputState.typed(s, 'OKA', 0)).toBe(true)
    expect(InputState.typed(s, 'oka', 1)).toBe(false) // the o is at exactly `since`
  })

  test('the history is a ring of 16 letters; non-letters are ignored', () => {
    const s = InputState.create(ACT_COUNT)
    typeWord(s, 'abcdefghijklmnopqrstuvwxyz', 0, 0.1)
    expect(s.typedCount).toBe(InputState.Tuning.typedCapacity)
    expect(InputState.typed(s, 'klmnopqrstuvwxyz', -1)).toBe(true)
    expect(InputState.typed(s, 'jklmnopqrstuvwxyz', -1)).toBe(false) // 17 letters: more than remembered
    InputState.typeLetter(s, '1'.charCodeAt(0), 5)
    InputState.typeLetter(s, ' '.charCodeAt(0), 5)
    InputState.typeLetter(s, '['.charCodeAt(0), 5)
    expect(InputState.typed(s, 'xyz', -1)).toBe(true)
    expect(InputState.typed(s, '', -1)).toBe(false)
  })
})
