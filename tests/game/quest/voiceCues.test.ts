// VoiceCues (spec 12.4) on its own, driven by a fake clock and a recording voice, with no elf (the
// mouth is the elf's business; `QuestTests`' "the elf's mouth follows the line" checks it in play).
// The Swift checks the schedule through the whole meadow (`testTheVoiceCueSchedule`, ported in
// quest.test.ts, todo); these run the same timings against the module directly.
import { describe, expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as AudioMix from '../../../src/game/config/audioMix'
import type * as ReadingQuest from '../../../src/game/quest/readingQuest'
import * as VoiceCues from '../../../src/game/quest/voiceCues'
import { recordingVoice } from './harness'

/** Runs `phase` for `seconds` from `phaseTime` 0, stepping at 120 Hz on the shared clock. */
function play(cues: VoiceCues.VoiceCues, clock: { now: number }, phase: ReadingQuest.Phase, seconds: number): void {
  let t = 0
  for (let i = 0; i < Math.round(seconds / GameLoop.dt); i++) {
    VoiceCues.update(cues, phase, t, clock.now, null)
    t += GameLoop.dt
    clock.now += GameLoop.dt
  }
}

describe('VoiceCues', () => {
  test('the schedule is spec 12.4, in order', () => {
    const s = VoiceCues.schedule()
    expect(s.map((c) => [c.phase, c.at, c.line.file, c.oncePerSession])).toEqual([
      ['hello', 0, 'elf-hello-crystal', true],
      ['hello', 11.35, 'elf-wings-stuck', true],
      ['hello', 19.7, 'elf-words-clue', true],
      ['reply', 0, 'crystal-intro-accept', true],
      ['party', 1.0, 'elf-all-words', false],
      ['lead', 0, 'elf-lets-go', true],
      ['wingsTalk', 0, 'elf-found-wings', false],
      ['wingsReply', 0, 'crystal-wings-accept', true],
    ])
    expect(VoiceCues.schedule()).toBe(s)
  })

  test('the hello\'s three lines at 0, 11.35 and 19.7 s, then her reply', () => {
    const voice = recordingVoice()
    const cues = VoiceCues.create(voice)
    const clock = { now: 1000 }
    play(cues, clock, 'hello', 23.15)
    play(cues, clock, 'reply', 1)
    expect(voice.lines.map((l) => l.name)).toEqual(['elf-hello-crystal', 'elf-wings-stuck', 'elf-words-clue', 'crystal-intro-accept'])
    const at = voice.lines.map((l) => l.at - 1000)
    expect(Math.abs(at[0]! - 0)).toBeLessThan(0.01)
    expect(Math.abs(at[1]! - 11.35)).toBeLessThan(0.01)
    expect(Math.abs(at[2]! - 19.7)).toBeLessThan(0.01)
    expect(Math.abs(at[3]! - 23.15)).toBeLessThan(0.01)
    expect(cues.said).toEqual(voice.lines.map((l) => l.name))
    expect(cues.lastLine).toBe(AudioMix.Voice.crystalAccept)
  })

  test('hello and reply lines play once a session; the party\'s and wingsTalk\'s every time', () => {
    const voice = recordingVoice()
    const cues = VoiceCues.create(voice)
    const clock = { now: 0 }
    play(cues, clock, 'hello', 5)
    play(cues, clock, 'greet', 1)
    play(cues, clock, 'hello', 5)                 // back for another hello: not repeated
    expect(voice.lines.map((l) => l.name)).toEqual(['elf-hello-crystal'])
    play(cues, clock, 'party', 2)
    play(cues, clock, 'wingsTalk', 1)
    play(cues, clock, 'party', 2)
    play(cues, clock, 'wingsTalk', 1)
    expect(voice.lines.map((l) => l.name).slice(1)).toEqual(['elf-all-words', 'elf-found-wings', 'elf-all-words', 'elf-found-wings'])
  })

  test('re-entering the same phase (its time dips) re-arms its cues', () => {
    const voice = recordingVoice()
    const cues = VoiceCues.create(voice)
    const clock = { now: 0 }
    play(cues, clock, 'wingsTalk', 1)
    play(cues, clock, 'wingsTalk', 1)
    expect(voice.lines.map((l) => l.name)).toEqual(['elf-found-wings', 'elf-found-wings'])
  })

  test('a skip stops the voice and drops the rest of the phase\'s cues (for the session, where once)', () => {
    const voice = recordingVoice()
    const cues = VoiceCues.create(voice)
    const clock = { now: 0 }
    play(cues, clock, 'hello', 2)
    VoiceCues.skip(cues)
    expect(voice.skips).toBe(1)
    expect(VoiceCues.speaking(cues)).toBe(false)
    let t = 2
    for (let i = 0; i < Math.round(25 / GameLoop.dt); i++) {
      VoiceCues.update(cues, 'hello', t, clock.now, null)
      t += GameLoop.dt
      clock.now += GameLoop.dt
    }
    play(cues, clock, 'greet', 1)
    play(cues, clock, 'hello', 25)
    expect(voice.lines.map((l) => l.name)).toEqual(['elf-hello-crystal'])
  })

  test('the elf is speaking while his line runs its length, not while Crystal speaks', () => {
    const cues = VoiceCues.create(null)
    const clock = { now: 50 }
    play(cues, clock, 'hello', 1)
    expect(VoiceCues.speaking(cues)).toBe(true)
    play(cues, clock, 'greet', 10)               // 11 s since the line began: it is 10.74 s long
    expect(VoiceCues.speaking(cues)).toBe(false)
    play(cues, clock, 'reply', 0.5)
    expect(cues.lastLine?.speaker).toBe('crystal')
    expect(VoiceCues.speaking(cues)).toBe(false)
  })

  test('a line cued while another runs ends after it (they queue)', () => {
    const cues = VoiceCues.create(null)
    const clock = { now: 0 }
    play(cues, clock, 'party', 1.05)              // "You found all the words!" (elf)
    play(cues, clock, 'lead', 0.05)               // "Let's go…" queued after it
    const allWords = AudioMix.Voice.allWords.seconds
    const letsGo = AudioMix.Voice.letsGo.seconds
    expect(cues.speakingUntil).toBeCloseTo(1.0 + allWords + letsGo, 1)
  })

  test('a step with nothing due allocates nothing', () => {
    const cues = VoiceCues.create(recordingVoice())
    const clock = { now: 0 }
    play(cues, clock, 'read', 1)
    // The least growth over five windows: in a process shared with other test files something
    // else can add a block to one window; an allocation per step grows every window.
    const windows: number[] = []
    let t = 1
    for (let w = 0; w < 5; w++) {
      Bun.gc(true)
      const before = heapStats().heapCapacity
      for (let i = 0; i < 20000; i++) {
        VoiceCues.update(cues, 'read', t, clock.now, null)
        VoiceCues.speaking(cues)
        t += GameLoop.dt
        clock.now += GameLoop.dt
      }
      windows.push(heapStats().heapCapacity - before)
    }
    expect(Math.min(...windows)).toBe(0)
  })
})
