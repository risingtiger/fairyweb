import { beforeEach, expect, test } from 'bun:test'
import * as AudioMixer from '../../../src/engine/audio/audioMixer'
import * as MusicPlayer from '../../../src/engine/audio/musicPlayer'
import * as VoiceQueue from '../../../src/engine/audio/voiceQueue'
import {
  installAssets,
  installStorage,
  makeContext,
  makeElement,
  reaches,
  settle,
  type FakeBuffer,
  type FakeContext,
  type FakeGain,
  type FakeSource,
} from './fakeAudio'

const FILES: Record<string, number> = {
  'voice/elf-hello-crystal.mp3': 10.74,
  'voice/elf-wings-stuck.mp3': 7.76,
  'voice/elf-words-clue.mp3': 2.85,
  'voice/elf-lets-go.mp3': 1.41,
  'voice/long-line.mp3': 40,
  'voice/elf-broken.mp3': -1, // in the index, the download fails
}
const DT = 0.125

let context: FakeContext
let mixer: AudioMixer.AudioMixer
let music: MusicPlayer.MusicPlayer
let voice: VoiceQueue.VoiceQueue
let fetched: string[]
let now = 0

beforeEach(async () => {
  installStorage()
  fetched = installAssets(FILES)
  context = makeContext()
  mixer = AudioMixer.create(context)
  music = MusicPlayer.create(mixer, 'tracks', 'music', 0x5eed, () => makeElement({ allowPlay: true, autoPlaying: true }))
  voice = VoiceQueue.create(mixer, music)
  AudioMixer.start(mixer)
  await settle()
  now = 100
})

function step(seconds: number): void {
  const frames = Math.round(seconds / DT)
  for (let i = 0; i < frames; i++) {
    now += DT
    context.currentTime += DT
    VoiceQueue.update(voice, DT, now)
  }
}

function lineSources(): FakeSource[] {
  return context.sources
}

function lineSeconds(source: FakeSource): number {
  return (source.buffer as FakeBuffer).duration
}

test('the tunables are the spec 12.4 numbers', () => {
  expect(VoiceQueue.Tuning.staleAfter).toBe(30)
  expect(VoiceQueue.Tuning.cutFade).toBe(0.06)
  expect(VoiceQueue.Tuning.queueCapacity).toBe(16)
})

test('preload decodes each line once', async () => {
  await VoiceQueue.preload(voice, ['elf-hello-crystal', 'elf-wings-stuck', 'elf-hello-crystal'])
  await VoiceQueue.preload(voice, ['elf-hello-crystal'])
  expect(fetched.length).toBe(2)
  expect(voice.lines.get('elf-hello-crystal')?.duration).toBe(10.74)
})

test('lines play in order, one at a time, on the voice bus; the music ducks throughout', async () => {
  await VoiceQueue.preload(voice, ['elf-hello-crystal', 'elf-wings-stuck', 'elf-words-clue'])
  VoiceQueue.say(voice, 'elf-hello-crystal', now)
  VoiceQueue.say(voice, 'elf-wings-stuck', now)
  VoiceQueue.say(voice, 'elf-words-clue', now)
  expect(voice.isTalking).toBe(false) // starts on the next update
  step(DT)
  expect(voice.isTalking).toBe(true)
  expect(voice.currentLine).toBe('elf-hello-crystal')
  expect(music.ducked).toBe(true)
  expect(lineSources().length).toBe(1)
  expect(reaches(lineSources()[0], mixer.voice as FakeGain)).toBe(true)
  expect(reaches(lineSources()[0], mixer.sfx as FakeGain)).toBe(false)

  step(10.75) // past its end
  expect(voice.currentLine).toBe('elf-wings-stuck')
  expect(music.ducked).toBe(true) // never un-ducked between lines that follow straight on
  step(7.875) // its 7.76 s in whole frames
  expect(voice.currentLine).toBe('elf-words-clue')
  step(3)
  expect(voice.isTalking).toBe(false)
  expect(voice.currentLine).toBeNull()
  expect(music.ducked).toBe(false)
  expect(lineSources().map(lineSeconds)).toEqual([10.74, 7.76, 2.85])
})

test('a line that waited more than 30 s is dropped; exactly 30 s still plays', async () => {
  await VoiceQueue.preload(voice, ['long-line', 'elf-lets-go', 'elf-words-clue'])
  VoiceQueue.say(voice, 'long-line', now)
  step(DT) // frame 1: the long line starts; it ends on frame 321
  step(9.875)
  VoiceQueue.say(voice, 'elf-lets-go', now) // frame 80: will have waited 30.125 s
  step(DT)
  VoiceQueue.say(voice, 'elf-words-clue', now) // frame 81: will have waited 30 s exactly
  step(29.875)
  expect(voice.currentLine).toBe('long-line')
  step(DT)
  expect(voice.currentLine).toBe('elf-words-clue')
  expect(lineSources().map(lineSeconds)).toEqual([40, 2.85])
})

test('skip fades the line over 0.06 s, stops it, and drops the queue', async () => {
  await VoiceQueue.preload(voice, ['elf-hello-crystal', 'elf-wings-stuck'])
  VoiceQueue.say(voice, 'elf-hello-crystal', now)
  VoiceQueue.say(voice, 'elf-wings-stuck', now)
  step(1)
  const source = lineSources()[0]
  const level = source.outputs[0] as FakeGain
  VoiceQueue.skip(voice)
  expect(voice.isTalking).toBe(true) // still fading
  const dt = 0.02
  now += dt
  context.currentTime += dt
  VoiceQueue.update(voice, dt, now)
  expect(voice.volume).toBeCloseTo(1 - 1 / 3, 9)
  expect(level.gain.value).toBeCloseTo(2 / 3, 9)
  expect(source.stoppedAt).toBeNull()
  VoiceQueue.update(voice, dt, now)
  VoiceQueue.update(voice, dt, now)
  expect(voice.volume).toBe(0)
  expect(voice.isTalking).toBe(false)
  expect(voice.currentLine).toBeNull()
  // Stopped once the smoothed gain has followed it down.
  expect(source.stoppedAt).toBeCloseTo(context.currentTime + VoiceQueue.Tuning.stopDelay, 9)
  expect(music.ducked).toBe(false)
  step(10)
  expect(lineSources().length).toBe(1) // the queued line was dropped
})

test('skip with nothing playing just empties the queue', async () => {
  await VoiceQueue.preload(voice, ['elf-lets-go'])
  AudioMixer.pause(mixer)
  VoiceQueue.say(voice, 'elf-lets-go', now)
  VoiceQueue.skip(voice)
  AudioMixer.start(mixer)
  await settle()
  step(1)
  expect(lineSources().length).toBe(0)
})

test('the queue holds 16 lines; more are dropped', async () => {
  await VoiceQueue.preload(voice, ['elf-lets-go'])
  for (let i = 0; i < 20; i++) VoiceQueue.say(voice, 'elf-lets-go', now)
  step(30)
  expect(lineSources().length).toBe(16)
})

test('lines wait while audio is not running, and the line in progress stops counting', async () => {
  await VoiceQueue.preload(voice, ['elf-lets-go', 'elf-words-clue'])
  AudioMixer.pause(mixer)
  VoiceQueue.say(voice, 'elf-lets-go', now)
  step(5)
  expect(voice.isTalking).toBe(false)
  AudioMixer.start(mixer)
  await settle()
  step(DT)
  expect(voice.currentLine).toBe('elf-lets-go')
  AudioMixer.pause(mixer)
  step(5)
  expect(voice.remaining).toBeCloseTo(1.41, 9)
})

test('a line not preloaded loads on say and plays once decoded; a missing one is dropped', async () => {
  VoiceQueue.say(voice, 'elf-broken', now)
  VoiceQueue.say(voice, 'elf-lets-go', now)
  VoiceQueue.say(voice, 'not-a-line', now)
  expect(voice.queueCount).toBe(2) // not-a-line isn't on the site at all
  step(DT)
  expect(voice.isTalking).toBe(false) // elf-broken is still downloading: the queue waits
  await settle()
  await settle()
  step(DT)
  expect(voice.currentLine).toBe('elf-lets-go') // elf-broken failed and was skipped
})

test('a line still sounding when the next starts is cut off (the Swift schedules with .interrupts)', async () => {
  await VoiceQueue.preload(voice, ['elf-lets-go', 'elf-words-clue'])
  VoiceQueue.say(voice, 'elf-lets-go', now)
  VoiceQueue.say(voice, 'elf-words-clue', now)
  step(DT)
  const first = lineSources()[0]
  step(1.5) // its count ran out; the audio thread hasn't reported it ended yet
  expect(voice.currentLine).toBe('elf-words-clue')
  expect(first.stoppedAt).toBe(context.currentTime)
})

test('a finished line lets go of its source and disconnects both nodes', async () => {
  await VoiceQueue.preload(voice, ['elf-lets-go'])
  VoiceQueue.say(voice, 'elf-lets-go', now)
  step(DT)
  const source = lineSources()[0]
  const level = source.outputs[0] as FakeGain
  step(1.5)
  expect(voice.isTalking).toBe(false)
  source.end()
  expect(voice.source).toBeNull()
  expect(source.disconnects).toBe(1)
  expect(level.disconnects).toBe(1)
})

test('skip with nothing playing does not delay the next line', async () => {
  await VoiceQueue.preload(voice, ['elf-lets-go'])
  VoiceQueue.skip(voice)
  VoiceQueue.say(voice, 'elf-lets-go', now)
  step(DT)
  expect(voice.currentLine).toBe('elf-lets-go')
})

test('the ducking reaches the music player levels', async () => {
  await VoiceQueue.preload(voice, ['elf-wings-stuck'])
  MusicPlayer.start(music)
  VoiceQueue.say(voice, 'elf-wings-stuck', now)
  for (let i = 0; i < 4; i++) {
    now += 0.1
    VoiceQueue.update(voice, 0.1, now)
    MusicPlayer.update(music, 0.1)
  }
  expect(music.duck).toBeCloseTo(0.4, 9)
})

test('with no Web Audio nothing loads or plays and nothing throws', async () => {
  const silent = AudioMixer.create(null)
  const quiet = VoiceQueue.create(silent)
  await VoiceQueue.preload(quiet, ['elf-lets-go'])
  VoiceQueue.say(quiet, 'elf-lets-go', now)
  VoiceQueue.update(quiet, DT, now)
  VoiceQueue.skip(quiet)
  expect(quiet.isTalking).toBe(false)
})
