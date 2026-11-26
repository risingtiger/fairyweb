// An unchanged model allocates nothing in `Hud.update`. Run in a process of its own (tests/alone.test.ts):
// the measurement reads the heap's size, which other test files' garbage disturbs.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as Hud from '../../src/hud/hud'
import * as HudModel from '../../src/hud/hudModel'
import * as FakeDom from './fakeDom'
import * as Fixture from './fixture'

let root: FakeDom.FakeElement
let model: HudModel.HudModel
let hud: Hud.Hud

beforeAll(() => {
  root = FakeDom.install()
  Fixture.installAssets()
  model = Fixture.model()
  model.status = { kind: 'ready' }
  model.levels = [{ id: 'meadow', title: 'Level 1: The meadow' }, { id: 'tree', title: 'Level 2: The tall tree' }]
  model.levelId = 'meadow'
  HudModel.setStarGoal(model, 3)
  hud = Hud.mount(root as unknown as HTMLElement, model, Fixture.recordingActions([]))
  Hud.update(hud)
  FakeDom.writes()
})
afterAll(() => FakeDom.uninstall())

test('an unchanged model allocates nothing', () => {
  model.wingName = 'Purple Wings'
  model.wingsWorn = true
  model.flight = 0.5
  model.talking = true
  model.showDebug = true
  model.caption = 'Hello'
  Hud.update(hud)
  for (let i = 0; i < 1000; i++) Hud.update(hud) // warm up
  const windows: number[] = []
  for (let w = 0; w < 3; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 20_000; i++) Hud.update(hud)
    windows.push(heapStats().heapCapacity - before)
  }
  expect(Math.min(...windows)).toBe(0)
  FakeDom.writes()
})
