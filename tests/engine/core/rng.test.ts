// Port of FairyWingsTests/CoreTests.swift (the Rng cases), plus each seed's first outputs as the
// Swift engine computes them (golden.json, made by swift-golden/ from Math.swift itself).
import { describe, expect, test } from 'bun:test'
import * as Rng from '../../../src/engine/core/rng'
import golden from './golden.json'

describe('CoreTests', () => {
  test('rng is mulberry32', () => {
    const rng = Rng.create(1234)
    expect(Math.abs(Rng.nextDouble(rng) - 0.07329497812315822)).toBeLessThanOrEqual(1e-15)
    expect(Math.abs(Rng.nextDouble(rng) - 0.7034119898453355)).toBeLessThanOrEqual(1e-15)
    expect(Math.abs(Rng.nextDouble(rng) - 0.9028560190927237)).toBeLessThanOrEqual(1e-15)
    const s31 = Rng.create(31)
    expect(Math.abs(Rng.nextDouble(s31) - 0.6722561160568148)).toBeLessThanOrEqual(1e-15)
  })

  test('rng ranges stay in bounds', () => {
    const rng = Rng.create(9)
    for (let i = 0; i < 10_000; i++) {
      const v = Rng.next(rng)
      expect(v >= 0 && v < 1).toBe(true)
      const r = Rng.range(rng, 3, 5)
      expect(r >= 3 && r <= 5).toBe(true)
      const n = Rng.int(rng, 7)
      expect(n >= 0 && n < 7 && Number.isInteger(n)).toBe(true)
    }
  })
})

describe('Rng reproduces the Swift sequences exactly', () => {
  for (const g of golden.rng) {
    test(`seed ${g.seed}`, () => {
      const a = Rng.create(g.seed)
      expect(g.u32.map(() => Rng.nextUInt32(a))).toEqual(g.u32)
      const b = Rng.create(g.seed)
      // next() is exactly a 32-bit float; the golden file keeps 9 digits, which round-trip one.
      expect(g.next.map(() => Rng.next(b))).toEqual(g.next.map(Math.fround))
      const c = Rng.create(g.seed)
      expect([1, 2, 3, 7, 10, 100, 1000, 12345].map((n) => Rng.int(c, n))).toEqual(g.int)
      const e = Rng.create(g.seed)
      expect(g.nextDouble.map(() => Rng.nextDouble(e))).toEqual(g.nextDouble)
      const f = Rng.create(g.seed)
      const mixed = [Rng.range(f, 3, 5), Rng.spread(f, 2.5), Rng.chance(f, 0.3) ? 1 : 0, Rng.sign(f),
        Rng.spawnCount(2.7, f), Rng.spawnCount(0.25, f), Rng.spawnCount(3, f)]
      // range and spread are Float arithmetic in Swift: equal to 1e-6, the rest exactly.
      expect(Math.abs(mixed[0] - g.mixed[0])).toBeLessThan(1e-6)
      expect(Math.abs(mixed[1] - g.mixed[1])).toBeLessThan(1e-6)
      expect(mixed.slice(2)).toEqual(g.mixed.slice(2))
    })
  }

  test('seed 1234 pinned', () => {
    const rng = Rng.create(1234)
    expect([1, 2, 3].map(() => Rng.nextUInt32(rng))).toEqual([314799534, 3021131492, 3877737075])
    const f = Rng.create(1234)
    expect(Rng.next(f)).toBe(Math.fround(0.0732949376))
    const i = Rng.create(1234)
    expect([1, 2, 3, 7, 10, 100, 1000, 12345].map((n) => Rng.int(i, n))).toEqual([0, 1, 2, 6, 0, 11, 161, 9910])
  })

  test('matches a BigInt transcription of the Swift algorithm for 10 000 outputs', () => {
    for (const seed of [0, 1, 1234, 0x9e3779b9, 0xffffffff]) {
      const rng = Rng.create(seed)
      let state = BigInt(seed)
      for (let n = 0; n < 10_000; n++) {
        const [next, out] = swiftNextUInt32(state)
        state = next
        const got = Rng.nextUInt32(rng)
        if (BigInt(got) !== out) expect(`seed ${seed} output ${n}: ${got}`).toBe(`seed ${seed} output ${n}: ${out}`)
      }
    }
  })

  test('a state past 2^31 stays unsigned', () => {
    const rng = Rng.create(4294967295)
    for (let i = 0; i < 100; i++) {
      const u = Rng.nextUInt32(rng)
      expect(u >= 0 && u <= 0xffffffff && Number.isInteger(u)).toBe(true)
      expect(rng.state >= 0 && rng.state <= 0xffffffff).toBe(true)
    }
  })

  test('seed restarts a generator in place, as create would', () => {
    const scratch = Rng.create(1)
    Rng.next(scratch)
    for (const g of golden.rng) {
      expect(Rng.seed(scratch, g.seed)).toBe(scratch)
      expect(g.u32.map(() => Rng.nextUInt32(scratch))).toEqual(g.u32)
    }
    expect(Rng.seed(scratch, -1).state).toBe(0xffffffff)
  })

  test('copy forks the sequence', () => {
    const a = Rng.create(77)
    Rng.next(a)
    const b = Rng.copy(a)
    expect(Rng.nextUInt32(b)).toBe(Rng.nextUInt32(a))
    expect(b).not.toBe(a)
  })
})

/** Swift's `nextUInt32` word for word, with `&+`/`&*` as BigInt arithmetic masked to 32 bits. */
function swiftNextUInt32(state: bigint): [bigint, bigint] {
  const M = 0xffffffffn
  const s = (state + 0x6d2b79f5n) & M
  let t = ((s ^ (s >> 15n)) * (s | 1n)) & M
  t = ((t + (((t ^ (t >> 7n)) * (t | 61n)) & M)) & M) ^ t
  return [s, t ^ (t >> 14n)]
}
