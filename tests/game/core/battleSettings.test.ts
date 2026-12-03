import { beforeEach, expect, test } from 'bun:test'
import * as Prefs from '../../../src/engine/core/prefs'
import * as BattleSettings from '../../../src/game/config/battleSettings'
import * as BossScene from '../../../src/game/battle/bossScene'
import * as DragonStory from '../../../src/game/battle/dragonStory'

beforeEach(() => {
  Prefs.remove(BattleSettings.Key.minorDragons)
  Prefs.remove(BattleSettings.Key.bossWords)
})

test('ranges match the default dragon and boss word counts', () => {
  expect(BattleSettings.minorDragonRange).toEqual({ lowerBound: 2, upperBound: DragonStory.Tuning.cycles })
  expect(BattleSettings.bossWordRange).toEqual({ lowerBound: 2, upperBound: BossScene.Tuning.words.length })
})

test('defaults, clamping, and Prefs persistence', () => {
  const fresh = BattleSettings.create(true)
  expect(fresh.minorDragons).toBe(6)
  expect(fresh.bossWords).toBe(7)

  BattleSettings.setMinorDragons(fresh, 3)
  BattleSettings.setBossWords(fresh, 4)
  const reloaded = BattleSettings.create(true)
  expect(reloaded.minorDragons).toBe(3)
  expect(reloaded.bossWords).toBe(4)

  // Clamps out-of-range and fractional values.
  BattleSettings.setMinorDragons(reloaded, 1)
  BattleSettings.setBossWords(reloaded, 99)
  expect(reloaded.minorDragons).toBe(2)
  expect(reloaded.bossWords).toBe(7)

  BattleSettings.setMinorDragons(reloaded, 10)
  BattleSettings.setBossWords(reloaded, 0)
  expect(reloaded.minorDragons).toBe(6)
  expect(reloaded.bossWords).toBe(2)

  // Unstored settings do not touch Prefs.
  const loose = BattleSettings.create()
  BattleSettings.setMinorDragons(loose, 4)
  BattleSettings.setBossWords(loose, 5)
  expect(loose.minorDragons).toBe(4)
  expect(loose.bossWords).toBe(5)
  expect(BattleSettings.create(true).minorDragons).toBe(6)
  expect(BattleSettings.create(true).bossWords).toBe(2)
})
