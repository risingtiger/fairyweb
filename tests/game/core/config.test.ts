// The config package: Controls (ActorsTests.swift's testTouchPadButtonsAreReachableAndHoldTheirActions and
// testKeysAndPadCoverEveryPlayAction), PhonicsSettings (ReadingTests.swift's sounds-of-"Quick" case, the
// longest match, and the settings kept in Prefs as UserDefaults kept them) and AudioMix (the sound table
// from a manifest, its fallback, and the music numbers restated from the engine, kept in step).
import { describe, expect, test } from 'bun:test'
import * as MusicPlayer from '../../../src/engine/audio/musicPlayer'
import * as AudioMixer from '../../../src/engine/audio/audioMixer'
import * as Prefs from '../../../src/engine/core/prefs'
import * as InputState from '../../../src/engine/input/inputState'
import * as TouchController from '../../../src/engine/input/touchController'
import * as AudioMix from '../../../src/game/config/audioMix'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import { installStorage } from '../../engine/audio/fakeAudio'

// Until the project-wide test preload installs a Map-backed localStorage before any module loads,
// install one here before Prefs is first used (Prefs keeps a memory fallback for good if it finds
// none, which would hide the audio tests' own fake). Remove this line once tests/preload.ts lands.
installStorage()

describe('Controls (ActorsTests)', () => {
  test('the touch pad\'s buttons are reachable and hold their actions', () => {
    const input = InputState.create(Controls.ACTION_COUNT)
    const pad = TouchController.create(Controls.touchLayout, input)
    TouchController.setScreen(pad, 1366, 1024)
    const A = Controls.Action
    const expected = [A.jump, A.capture, A.cast, A.attack, A.wings]
    expect(Controls.touchLayout.buttons.map((b) => b.action)).toEqual(expected)
    const c = { x: 0, y: 0 }
    const centre = (i: number): { x: number; y: number } => {
      TouchController.buttonCentre(pad, i, c)
      return { x: c.x, y: c.y }
    }
    const wings = centre(Controls.Button.wings)
    expect(TouchController.hitTest(pad, wings.x, wings.y)).not.toBe(Controls.Button.wings)
    TouchController.setButtonVisible(pad, Controls.Button.wings, true)
    expected.forEach((_, i) => {
      const p = centre(i)
      expect(TouchController.hitTest(pad, p.x, p.y)).toBe(i)
      for (let j = i + 1; j < expected.length; j++) {
        const q = centre(j)
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(72)
      }
      expect(p.x).toBeGreaterThan(1366 / 2)
      expect(TouchController.isInSentenceZone(pad, p.x, p.y)).toBe(false)
    })
    expected.forEach((a, i) => {
      const p = centre(i)
      expect(TouchController.began(pad, 10 + i, p.x, p.y, 1)).toBe(true)
      expect(InputState.isDown(input, a)).toBe(true)
      TouchController.ended(pad, 10 + i, 1.1)
      expect(InputState.isDown(input, a)).toBe(false)
    })
    expect(TouchController.began(pad, 1, 300, 800, 2)).toBe(true)
    TouchController.moved(pad, 1, 300 + 64, 800, 2.1)
    expect(InputState.isDown(input, A.right)).toBe(true)
    expect(InputState.isDown(input, A.run)).toBe(true)
  })

  test('keys and the pad cover every play action', () => {
    const keyed = new Set(Controls.keys.map((k) => k.action))
    for (const a of Object.values(Controls.Action)) if (a !== Controls.Action.ok) expect(keyed.has(a)).toBe(true)
    const padded = new Set(Controls.gamepad.map((g) => g.action))
    const A = Controls.Action
    for (const a of [A.left, A.right, A.down, A.jump, A.run, A.attack, A.capture, A.cast, A.wings, A.debug, A.help]) {
      expect(padded.has(a)).toBe(true)
    }
    expect(Object.keys(Controls.Action).length).toBe(Controls.ACTION_COUNT)
    expect(Object.values(Controls.Action) as number[]).toEqual([...Array(Controls.ACTION_COUNT).keys()])
  })
})

describe('PhonicsSettings', () => {
  test('sounds of a word, grouped or letter by letter (ReadingTests)', () => {
    expect(PhonicsSettings.sounds('Quick', true).map((s) => s.count)).toEqual([2, 1, 2])
    expect(PhonicsSettings.sounds('Quick', false).length).toBe(5)
    expect(PhonicsSettings.sounds('Sing', true)).toEqual([{ first: 0, count: 1 }, { first: 1, count: 3 }])
    expect(PhonicsSettings.sounds('night', true).map((s) => s.count)).toEqual([1, 3, 1])
    expect(PhonicsSettings.sounds('WHEEL', true).map((s) => s.count)).toEqual([2, 2, 1])
    expect(PhonicsSettings.sounds('', true)).toEqual([])
  })

  test('the longest match wins, any case, ASCII only', () => {
    const word = 'sIng'
    expect(PhonicsSettings.soundLength(1, 4, (i) => word[i]!)).toBe(3)
    expect(PhonicsSettings.soundLength(2, 4, (i) => word[i]!)).toBe(1) // "ng" is no group
    expect(PhonicsSettings.soundLength(0, 1, () => 's')).toBe(1)
    const accent = 'éé'
    expect(PhonicsSettings.soundLength(0, 2, (i) => accent[i]!)).toBe(1)
    expect(PhonicsSettings.groupBytes[0]!.length).toBe(3)
    expect(PhonicsSettings.groupBytes.map((g) => String.fromCharCode(...g)).sort()).toEqual([...PhonicsSettings.soundGroups].sort())
  })

  test('settings kept in Prefs read back; unkept ones never write', () => {
    for (const k of Object.values(PhonicsSettings.Key)) Prefs.remove(k)
    const fresh = PhonicsSettings.create(true)
    expect([fresh.mode, fresh.groupSounds, fresh.outlineGaps]).toEqual([null, false, true])
    PhonicsSettings.setMode(fresh, 'fillGaps')
    PhonicsSettings.setGroupSounds(fresh, true)
    PhonicsSettings.setOutlineGaps(fresh, false)
    const again = PhonicsSettings.create(true)
    expect([again.mode, again.groupSounds, again.outlineGaps]).toEqual(['fillGaps', true, false])
    expect(PhonicsSettings.modeLevelDefault(again, 'pickWord')).toBe('fillGaps')
    PhonicsSettings.setMode(again, null)
    expect(Prefs.string(PhonicsSettings.Key.mode)).toBeNull()
    expect(PhonicsSettings.modeLevelDefault(PhonicsSettings.create(true), 'pickWord')).toBe('pickWord')
    Prefs.setString(PhonicsSettings.Key.mode, 'no-such-mode')
    expect(PhonicsSettings.create(true).mode).toBeNull()
    const loose = PhonicsSettings.create()
    PhonicsSettings.setGroupSounds(loose, false)
    expect(Prefs.bool(PhonicsSettings.Key.groupSounds)).toBe(true)
    for (const k of Object.values(PhonicsSettings.Key)) Prefs.remove(k)
  })
})

describe('AudioMix', () => {
  test('the sound table: the manifest\'s takes with each sound\'s level; "<name>-1.wav" without', () => {
    const specs = AudioMix.soundSpecs(new Map([['land', ['land-1.flac', 'land-2.flac']]]))
    expect([...specs.keys()]).toEqual([...AudioMix.allSoundNames])
    expect(specs.get('land')).toEqual({ takes: ['land-1.flac', 'land-2.flac'], volume: 0.9, pitchJitter: 0.05, volumeJitter: 0,
      maxVoices: 2 })
    expect(specs.get('throw')).toEqual({ takes: ['throw-1.wav'], volume: 0.45, pitchJitter: 0.08, volumeJitter: 0.1, maxVoices: 2 })
    for (const name of AudioMix.allSoundNames) expect(AudioMix.levels.has(name)).toBe(true)
  })

  test('the music numbers restated here are the engine\'s', () => {
    expect(AudioMix.Music.volume).toBe(AudioMixer.Tuning.musicLevel)
    expect(AudioMix.Music.crossfade).toBe(MusicPlayer.Tuning.crossfade)
    expect(AudioMix.Music.muteFade).toBe(MusicPlayer.Tuning.muteFade)
    expect(AudioMix.Music.duck).toBe(MusicPlayer.Tuning.duckLevel)
  })

  test('every voice line, once', () => {
    const files = AudioMix.Voice.all.map((l) => l.file)
    expect(new Set(files).size).toBe(files.length)
    expect(files.length).toBe(14)
  })
})
