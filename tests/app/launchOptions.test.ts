// The launch options as URL query parameters (LaunchOptions.swift; LevelSeamTests.swift's
// `testTheLevelLaunchArgument`).
import { describe, expect, test } from 'bun:test'
import * as LaunchOptions from '../../src/app/launchOptions'
import * as GameHost from '../../src/app/gameHost'
import * as LevelRegistry from '../../src/game/world/levelRegistry'

describe('LaunchOptions', () => {
  test('no query: every default', () => {
    expect(LaunchOptions.create('')).toEqual({
      level: null, sentence: null, skipTalk: false, autopilot: false, beatPause: false, logFps: false, renderScale: 1,
      renderScalePinned: false, noGlowLayer: false, touchPad: false, showGrownUps: false, showPhrases: false,
      showSounds: false, showHelp: false, showStats: false, pictures: false, picturesPage: null, ending: false,
      webgl: false, demo: null,
    })
  })

  test('the level launch argument (testTheLevelLaunchArgument, its parsing half)', () => {
    expect(LaunchOptions.create('?level=meadow&autopilot').level).toBe('meadow')
    expect(LaunchOptions.create('?level').level).toBeNull()
    expect(LaunchOptions.create('?level=').level).toBeNull()
    expect(LaunchOptions.create('').level).toBeNull()
    expect(LaunchOptions.create('level=tree').level).toBe('tree')
    expect(LaunchOptions.create('?level=tree&level=clouds').level).toBe('tree')
  })

  test('the reference runs\' options', () => {
    const o = LaunchOptions.create('?level=treeFoot&autopilot&beatPause&touchPad&skipTalk&ending&sentence=a-red-box-with-dots')
    expect([o.level, o.autopilot, o.beatPause, o.touchPad, o.skipTalk, o.ending, o.sentence])
      .toEqual(['treeFoot', true, true, true, true, true, 'a-red-box-with-dots'])
  })

  test('beatPause only with autopilot', () => {
    expect(LaunchOptions.create('?beatPause').beatPause).toBe(false)
    expect(LaunchOptions.create('?autopilot&beatPause').beatPause).toBe(true)
  })

  test('flags count whatever their value', () => {
    const o = LaunchOptions.create('?showGrownUps=0&showHelp&showStats=yes&showPhrases&showSounds&noGlowLayer&fps&webgl&demo=render')
    expect([o.showGrownUps, o.showHelp, o.showStats, o.showPhrases, o.showSounds, o.noGlowLayer, o.logFps, o.webgl])
      .toEqual([true, true, true, true, true, true, true, true])
    expect(o.demo).toBe('render')
  })

  test('the render scale is clamped to 0.5…1 and pins the governor; a non-number leaves it alone', () => {
    expect([LaunchOptions.create('?renderScale=0.75').renderScale, LaunchOptions.create('?renderScale=0.75').renderScalePinned])
      .toEqual([0.75, true])
    expect(LaunchOptions.create('?renderScale=0.2').renderScale).toBe(0.5)
    expect(LaunchOptions.create('?renderScale=3').renderScale).toBe(1)
    expect(LaunchOptions.create('?renderScale=1').renderScalePinned).toBe(true)
    expect([LaunchOptions.create('?renderScale=big').renderScale, LaunchOptions.create('?renderScale=big').renderScalePinned])
      .toEqual([1, false])
    expect(LaunchOptions.create('?renderScale').renderScalePinned).toBe(false)
    expect(LaunchOptions.renderScaleRange).toEqual({ lowerBound: 0.5, upperBound: 1 })
  })

  test('pictures, and a page (from 1; stored from 0) turns them on', () => {
    expect([LaunchOptions.create('?pictures').pictures, LaunchOptions.create('?pictures').picturesPage]).toEqual([true, null])
    const p = LaunchOptions.create('?picturesPage=2')
    expect([p.pictures, p.picturesPage]).toEqual([true, 1])
    const bad = LaunchOptions.create('?picturesPage=two')
    expect([bad.pictures, bad.picturesPage]).toEqual([false, null])
    expect(LaunchOptions.create('?picturesPage=2.5').picturesPage).toBeNull()
  })

  test.todo('the start level: the first, the asked-for one, or the first for an unknown id (needs LevelRegistry.first, level)', () => {
    expect(GameHost.startLevel(LaunchOptions.create('')).id).toBe(LevelRegistry.first().id)
    expect(GameHost.startLevel(LaunchOptions.create('?level=meadow')).id).toBe('meadow')
    expect(GameHost.startLevel(LaunchOptions.create('?level=tree')).id).toBe('tree')
    expect(GameHost.startLevel(LaunchOptions.create('?level=nowhere')).id).toBe(LevelRegistry.first().id)
  })
})
