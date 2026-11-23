// Port of FairyWingsTests/WorldTests.swift (testAnimatorLoopsAndOneShotsFinish), plus a play/update
// script run through the Swift Animator (golden.json).
import { describe, expect, test } from 'bun:test'
import * as Animator from '../../../src/engine/anim/animator'
import { makeClip } from '../../../src/engine/anim/spriteSheet'
import { near } from '../core/near'
import golden from './golden.json'

describe('WorldTests', () => {
  test('animator loops and one-shots finish', () => {
    const loop = makeClip('walk', [10, 11, 12, 13], 8, true)
    const once = makeClip('attack', [20, 21], 10, false)
    const a = Animator.create(loop)
    Animator.update(a, 0.13) // step 1
    expect(Animator.frame(a)).toBe(11)
    Animator.update(a, 0.5) // 0.63 s → step 5 → index 1
    expect(Animator.frame(a)).toBe(11)
    Animator.play(a, loop)
    expect(Animator.frame(a)).toBe(11) // playing the same clip doesn't restart it
    Animator.play(a, once)
    expect(Animator.frame(a)).toBe(20)
    Animator.update(a, 0.15)
    expect(Animator.frame(a)).toBe(21)
    expect(Animator.isFinished(a)).toBe(false)
    Animator.update(a, 0.1)
    expect(Animator.frame(a)).toBe(21)
    expect(Animator.isFinished(a)).toBe(true)
    Animator.play(a, once, true)
    expect(Animator.frame(a)).toBe(20)
  })
})

describe('Animator against the Swift engine', () => {
  test('the same script gives the same time, step, index, frame, finished and changed flags', () => {
    const walk = makeClip('walk', [10, 11, 12, 13], 8, true)
    const once = makeClip('attack', [20, 21, 22], 10, false)
    const empty = makeClip('none', [], 5, false)
    const a = Animator.create(walk)
    const rows: number[][] = []
    const rec = (op: number): void => {
      rows.push([op, a.time, Animator.step(a), Animator.index(a), Animator.frame(a), Animator.isFinished(a) ? 1 : 0, a.frameChanged ? 1 : 0])
    }
    ;[0.05, 0.07, 0.01, 0.13, 0.5, 0.02, 0.3].forEach((dt, i) => {
      a.rate = i === 4 ? 1.5 : 1
      Animator.update(a, dt)
      rec(1)
    })
    Animator.play(a, walk)
    rec(2)
    Animator.play(a, makeClip('walk', [10, 11, 12, 13], 8, true)) // an equal clip (Swift's ==) doesn't restart either
    rec(2)
    Animator.play(a, once)
    rec(3)
    for (const dt of [0.04, 0.07, 0.1, 0.09, 0.2]) {
      Animator.update(a, dt)
      rec(1)
    }
    Animator.play(a, once, true)
    rec(4)
    Animator.play(a, empty)
    rec(5)
    Animator.update(a, 1)
    rec(1)
    expect(rows.length).toBe(golden.animator.length)
    rows.forEach((row, i) => {
      const g = golden.animator[i]
      near(row[1], g[1], 1e-6, `time ${i}`)
      expect([row[0], ...row.slice(2)]).toEqual([g[0], ...g.slice(2)])
    })
  })

  test('a clip differing in any field is a different clip', () => {
    const base = makeClip('walk', [1, 2], 8, true)
    const a = Animator.create(base)
    Animator.update(a, 0.2)
    for (const other of [makeClip('run', [1, 2], 8, true), makeClip('walk', [1, 3], 8, true), makeClip('walk', [1, 2, 3], 8, true),
      makeClip('walk', [1, 2], 9, true), makeClip('walk', [1, 2], 8, false)]) {
      Animator.play(a, base)
      Animator.update(a, 0.2)
      Animator.play(a, other)
      expect(a.time).toBe(0)
      expect(a.frameChanged).toBe(true)
      Animator.play(a, base, true)
    }
  })

  test('defaults and copy', () => {
    const a = Animator.create(makeClip('idle', [0], 1, true))
    expect([a.time, a.rate, a.flip, a.frameChanged]).toEqual([0, 1, false, false])
    a.flip = true
    a.rate = 2
    Animator.update(a, 0.3)
    const b = Animator.copy(a, Animator.create(makeClip('x', [], 1, false)))
    expect(b).toEqual(a)
    expect(b).not.toBe(a)
  })
})
