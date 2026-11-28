// Story.swift's protocol defaults, `phaseName` and `QuestView` (no Swift test covers them directly;
// every story's tests lean on them).
import { describe, expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import type * as Camera from '../../../src/engine/render/camera'
import * as Quads from '../../../src/engine/render/quads'
import type * as Level from '../../../src/game/world/level'
import * as Story from '../../../src/game/quest/story'

const base = (): Story.Story => Story.withDefaults({ start: () => {}, update: () => {} })

describe('Story', () => {
  test('every hook a story leaves out does what the Swift extension does', () => {
    const s = base()
    expect(s.makeCamera(null as unknown as Level.Level)).toBeNull()
    expect(s.starSwirl()).toBeNull()
    expect(s.phaseNames()).toEqual(['play'])
    expect(s.phaseIndex()).toBe(0)
    expect(s.phaseTime()).toBe(0)
    expect(s.talking()).toBe(false)
    expect(s.canSkipReading()).toBe(false)
    expect(s.readingMode()).toBe('wholeSentence')
    expect(s.wantsPad()).toBe(false)
    expect(s.musicSet()).toBeNull()
    expect(s.musicHushed()).toBe(false)
    expect(s.ending()).toBe(0)
    expect(s.whiteout()).toBe(0)
    const r = Quads.create(null)
    expect(s.drawBackdrop(r, { x: 0, y: 0, width: 1440, height: 1080 }, 1)).toBe(false)
    expect(Story.phaseName(s)).toBe('play')
  })

  test('the default cameraTarget copies the game\'s target into out, field by field', () => {
    const s = base()
    const b: Camera.CameraTarget = { x: 1, y: 2, vx: 3, facing: -1, frozen: true, flying: true, ceremonyY: -400 }
    const out: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
    expect(s.cameraTarget(b, out)).toBe(out)
    expect(out).toEqual(b)
  })

  test('the default drawWorld calls the story\'s drawWorldAlpha', () => {
    const seen: number[] = []
    const s = Story.withDefaults({ start: () => {}, update: () => {}, drawWorldAlpha: (_r, alpha) => void seen.push(alpha) })
    s.drawWorld(Quads.create(null), { x: 0, y: 0, width: 1, height: 1 }, 0.25)
    expect(seen).toEqual([0.25])
  })

  test('a story\'s own hooks are kept, and phaseName is "" out of range', () => {
    let index = 1
    const s = Story.withDefaults({ start: () => {}, update: () => {}, phaseNames: () => ['a', 'b'], phaseIndex: () => index })
    expect(Story.phaseName(s)).toBe('b')
    index = 2
    expect(Story.phaseName(s)).toBe('')
    index = -1
    expect(Story.phaseName(s)).toBe('')
  })

  test('QuestView: made, set and copied from a camera view', () => {
    expect(Story.createQuestView(1, 2, 3)).toEqual({ x: 1, y: 2, width: 3, height: 1080 })
    expect(Story.createQuestViewCamera({ x: 4, y: 5, width: 6, height: 7 })).toEqual({ x: 4, y: 5, width: 6, height: 7 })
    const out = Story.createQuestView(0, 0, 0)
    expect(Story.setQuestView(out, 9, 8, 7)).toBe(out)
    expect(out).toEqual({ x: 9, y: 8, width: 7, height: 1080 })
    expect(Story.setQuestViewCamera(out, { x: 1, y: 1, width: 2, height: 3 })).toEqual({ x: 1, y: 1, width: 2, height: 3 })
  })

  test('the defaults and the QuestView setters allocate nothing per step', () => {
    const s = base()
    const b: Camera.CameraTarget = { x: 1, y: 2, vx: 3, facing: -1, frozen: true, flying: true, ceremonyY: null }
    const out: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
    const view = Story.createQuestView(0, 0, 0)
    const cam: Camera.CameraView = { x: 0, y: 0, width: 1440, height: 1080 }
    const r = Quads.create(null)
    // The least growth over five windows: in a process shared with other test files something
    // else can add a block to one window; an allocation per step grows every window.
    const windows: number[] = []
    for (let w = 0; w < 5; w++) {
      Bun.gc(true)
      const before = heapStats().heapCapacity
      for (let i = 0; i < 50000; i++) {
        s.beforePlayer(1 / 120)
        s.cameraTarget(b, out)
        s.drawWorld(r, cam, 1)
        Story.setQuestViewCamera(view, cam)
        Story.phaseName(s)
      }
      windows.push(heapStats().heapCapacity - before)
    }
    expect(Math.min(...windows)).toBe(0)
  })
})
