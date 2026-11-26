// SkyDepth.scale / delta (FairyWings/Game/Clouds/SkyDepth.swift): the clouds' fake perspective.
import { expect, test } from 'bun:test'
import * as SkyDepth from '../../../src/game/clouds/skyDepth'

test('one row ahead is drawn its own size; nearer is bigger, farther smaller', () => {
  expect(SkyDepth.scale(1)).toBeCloseTo(1, 12)
  expect(SkyDepth.scale(9)).toBeCloseTo(1.6 / 9.6, 12)
  expect(SkyDepth.scale(0.2)).toBeCloseTo(2, 12)
})

test('nothing nearer than 0.06 rows: closer is drawn as if there', () => {
  expect(SkyDepth.scale(0)).toBeCloseTo(1.6 / 0.66, 12)
  expect(SkyDepth.scale(-3)).toBe(SkyDepth.scale(SkyDepth.Tuning.nearest))
})

test('delta undoes scale, and treats a scale under 0.001 as 0.001', () => {
  for (const d of [0.06, 0.5, 1, 4, 9]) expect(SkyDepth.delta(SkyDepth.scale(d))).toBeCloseTo(d, 9)
  expect(SkyDepth.delta(0)).toBeCloseTo(1.6 / 0.001 - 0.6, 6)
})
