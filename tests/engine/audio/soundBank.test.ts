import { beforeEach, expect, test } from 'bun:test'
import * as AudioMixer from '../../../src/engine/audio/audioMixer'
import * as SoundBank from '../../../src/engine/audio/soundBank'
import * as Rng from '../../../src/engine/core/rng'
import {
  installAssets,
  installStorage,
  makeContext,
  reaches,
  settle,
  type FakeBuffer,
  type FakeContext,
  type FakeGain,
  type FakeSource,
} from './fakeAudio'

type Name = 'land' | 'jump' | 'star' | 'step' | 'quiet'

const FILES: Record<string, number> = {
  'sounds/land-1.wav': 0.31,
  'sounds/land-2.wav': 0.32,
  'sounds/land-3.wav': 0.33,
  'sounds/land-4.wav': 0.34,
  'sounds/land-5.wav': 0.35,
  'sounds/jump-1.wav': 0.5,
  'sounds/star-1.wav': 2,
  'sounds/step-1.wav': 0.1,
  'sounds/step-2.wav': 0.1,
  'sounds/step-3.wav': -1, // in the index, but the download fails
}

const SPECS = new Map<Name, SoundBank.SoundSpec>([
  ['land', SoundBank.soundSpec(['land-1.wav', 'land-2.wav', 'land-3.wav', 'land-4.wav', 'land-5.wav'], 0.9, 0.05, 0, 2)],
  ['jump', SoundBank.soundSpec(['jump-1.wav'], 0.2, 0.06, 0.1, 2)],
  ['star', SoundBank.soundSpec(['star-1.wav'], 0.6, 0, 0, 1)],
  ['step', SoundBank.soundSpec(['step-1.wav', 'step-2.wav', 'step-3.wav', 'step-4.wav'], 0.25, 0.08, 0.25, 3)],
  ['quiet', SoundBank.soundSpec(['nothing-1.wav'])],
])

let context: FakeContext
let mixer: AudioMixer.AudioMixer
let fetched: string[]

beforeEach(async () => {
  installStorage()
  fetched = installAssets(FILES)
  context = makeContext()
  mixer = AudioMixer.create(context)
  AudioMixer.start(mixer)
  await settle()
})

async function loadedBank(seed = 99): Promise<SoundBank.SoundBank<Name>> {
  const bank = SoundBank.create(mixer, SPECS, 'sounds', seed)
  await SoundBank.load(bank)
  return bank
}

/** The source a play just made, its gain node and its take's duration. */
function lastPlay(): { source: FakeSource; gain: number; rate: number; duration: number } {
  const source = context.sources[context.sources.length - 1]
  const level = source.outputs[0] as FakeGain
  return { source, gain: level.gain.value, rate: source.playbackRate.value, duration: (source.buffer as FakeBuffer).duration }
}

test('soundSpec keeps the Swift defaults', () => {
  expect(SoundBank.soundSpec(['a.wav'])).toEqual({ takes: ['a.wav'], volume: 1, pitchJitter: 0, volumeJitter: 0, maxVoices: 2 })
  expect(SoundBank.Tuning.voices).toBe(16)
})

test('load decodes every take once, in take order, and skips the missing ones', async () => {
  const bank = await loadedBank()
  expect(fetched.length).toBe(10) // step-4 and nothing-1 are not in the index; step-3 fails
  const land = bank.sounds[bank.index.get('land')!]
  expect(land.buffers.map((b) => b.duration)).toEqual([0.31, 0.32, 0.33, 0.34, 0.35])
  expect(bank.sounds[bank.index.get('step')!].buffers.length).toBe(2)
  expect(bank.sounds[bank.index.get('quiet')!].buffers.length).toBe(0)
  SoundBank.play(bank, 'quiet') // no takes: silent
  expect(context.sources.length).toBe(0)
})

test('manifest reads sounds/sounds.json, and is empty when it is missing', async () => {
  installAssets(FILES, { 'sounds/sounds.json': { land: ['land-1.wav', 'land-2.wav'], jump: ['jump-1.wav'] } })
  const list = await SoundBank.manifest()
  expect(list.get('land')).toEqual(['land-1.wav', 'land-2.wav'])
  expect(list.get('jump')).toEqual(['jump-1.wav'])
  installAssets(FILES)
  expect((await SoundBank.manifest()).size).toBe(0)
})

test('a play is a one-shot source → its own gain → the sfx bus, started now', async () => {
  const bank = await loadedBank()
  context.currentTime = 3
  SoundBank.play(bank, 'star')
  const { source } = lastPlay()
  expect(source.startedAt).toBe(3)
  expect(reaches(source, mixer.sfx as FakeGain)).toBe(true)
  expect(reaches(source, mixer.voice as FakeGain)).toBe(false)
  expect(lastPlay().gain).toBeCloseTo(0.6, 6)
  expect(lastPlay().rate).toBe(1)
})

test('plays are dropped while audio is not running', async () => {
  const bank = await loadedBank()
  AudioMixer.pause(mixer)
  SoundBank.play(bank, 'star')
  expect(context.sources.length).toBe(0)
})

test('a random take, never the same twice running, every take used', async () => {
  const bank = await loadedBank()
  const counts = [0, 0, 0, 0, 0]
  let previous = -1
  for (let i = 0; i < 500; i++) {
    context.currentTime = i // every earlier play has ended
    SoundBank.play(bank, 'land')
    const take = Math.round((lastPlay().duration - 0.31) * 100)
    expect(take).not.toBe(previous)
    counts[take]++
    previous = take
  }
  for (const count of counts) expect(count).toBeGreaterThan(60)
})

test('the take sequence follows the Swift RNG calls exactly (seed 99)', async () => {
  const bank = await loadedBank()
  const rng = Rng.create(99)
  let last = -1
  for (let i = 0; i < 40; i++) {
    context.currentTime = i
    SoundBank.play(bank, 'land')
    let take = Rng.int(rng, 5)
    if (take === last) take = (take + 1 + Rng.int(rng, 4)) % 5
    last = take
    const gain = 0.9 * 1 * (1 - Rng.next(rng) * 0)
    const rate = Math.max(0.25, 1 * (1 + Rng.spread(rng, 1) * 0.05))
    expect(lastPlay().duration).toBeCloseTo(0.31 + take / 100, 9)
    expect(lastPlay().gain).toBeCloseTo(gain, 9)
    expect(lastPlay().rate).toBeCloseTo(rate, 9)
  }
})

test('jitter: gain = base × volume × (1 − U × volumeJitter), rate = rate × (1 + U(±1) × pitchJitter)', async () => {
  const bank = await loadedBank()
  let lowGain = 1
  let highGain = 0
  let lowRate = 9
  let highRate = 0
  for (let i = 0; i < 2000; i++) {
    context.currentTime = i
    SoundBank.play(bank, 'step', 0.5, 1.2)
    const { gain, rate } = lastPlay()
    expect(gain).toBeLessThanOrEqual(0.25 * 0.5 + 1e-9)
    expect(gain).toBeGreaterThan(0.25 * 0.5 * (1 - 0.25) - 1e-9)
    expect(rate).toBeGreaterThanOrEqual(1.2 * (1 - 0.08) - 1e-9)
    expect(rate).toBeLessThanOrEqual(1.2 * (1 + 0.08) + 1e-9)
    lowGain = Math.min(lowGain, gain)
    highGain = Math.max(highGain, gain)
    lowRate = Math.min(lowRate, rate)
    highRate = Math.max(highRate, rate)
  }
  // The whole range is used.
  expect(lowGain).toBeLessThan(0.25 * 0.5 * 0.76)
  expect(highGain).toBeGreaterThan(0.25 * 0.5 * 0.99)
  expect(lowRate).toBeLessThan(1.2 * 0.925)
  expect(highRate).toBeGreaterThan(1.2 * 1.075)
})

test('the rate never goes below 0.25', async () => {
  const bank = await loadedBank()
  SoundBank.play(bank, 'star', 1, 0.1)
  expect(lastPlay().rate).toBe(0.25)
})

test('maxVoices: plays beyond it are dropped until one ends (its length ÷ its rate)', async () => {
  const bank = await loadedBank()
  context.currentTime = 10
  SoundBank.play(bank, 'jump')
  SoundBank.play(bank, 'jump')
  SoundBank.play(bank, 'jump')
  expect(context.sources.length).toBe(2)
  const ends = context.sources.map((s) => 10 + 0.5 / s.playbackRate.value)
  context.currentTime = Math.min(...ends) - 0.001
  SoundBank.play(bank, 'jump')
  expect(context.sources.length).toBe(2)
  context.currentTime = Math.min(...ends)
  SoundBank.play(bank, 'jump')
  SoundBank.play(bank, 'jump')
  expect(context.sources.length).toBe(3)
  context.currentTime = Math.max(...ends)
  SoundBank.play(bank, 'jump')
  SoundBank.play(bank, 'jump')
  expect(context.sources.length).toBe(4)
  // A different sound has its own count.
  SoundBank.play(bank, 'star')
  SoundBank.play(bank, 'star')
  expect(context.sources.length).toBe(5)
})

test('a 17th sound at once takes the oldest voice and cuts it off', async () => {
  const many = new Map<Name, SoundBank.SoundSpec>([['star', SoundBank.soundSpec(['star-1.wav'], 1, 0, 0, 99)]])
  const bank = SoundBank.create(mixer, many)
  await SoundBank.load(bank)
  for (let i = 0; i < 16; i++) {
    context.currentTime = i * 0.01
    SoundBank.play(bank, 'star')
  }
  expect(context.sources.every((s) => s.stoppedAt === null)).toBe(true)
  context.currentTime = 0.5
  SoundBank.play(bank, 'star')
  expect(context.sources.length).toBe(17)
  expect(context.sources[0].stoppedAt).toBe(0.5)
  expect(context.sources.slice(1).every((s) => s.stoppedAt === null)).toBe(true)
  // An idle voice is preferred over stealing: once the first ones end, nothing is cut.
  context.currentTime = 2.15
  SoundBank.play(bank, 'star')
  expect(context.sources.filter((s) => s.stoppedAt !== null).length).toBe(1)
})

test('sound off silences the sfx bus; the voice bus stays up', async () => {
  const bank = await loadedBank()
  AudioMixer.setMuted(mixer, true)
  SoundBank.play(bank, 'star')
  expect((mixer.sfx as FakeGain).gain.value).toBe(0)
  expect((mixer.voice as FakeGain).gain.value).toBe(1)
})

test('with no Web Audio a bank loads nothing and plays nothing', async () => {
  const silent = AudioMixer.create(null)
  const bank = SoundBank.create(silent, SPECS)
  await SoundBank.load(bank)
  SoundBank.play(bank, 'land')
  expect(bank.sounds.every((s) => s.buffers.length === 0)).toBe(true)
})

test('loading twice replaces the takes instead of doubling them (same seeded sequence)', async () => {
  const once = await loadedBank()
  const twice = SoundBank.create(mixer, SPECS, 'sounds', 99)
  await SoundBank.load(twice)
  await SoundBank.load(twice)
  expect(twice.sounds.map((s) => s.buffers.length)).toEqual(once.sounds.map((s) => s.buffers.length))
  const picks = (bank: SoundBank.SoundBank<Name>) => {
    const out: number[] = []
    for (let i = 0; i < 20; i++) {
      context.currentTime += 1
      SoundBank.play(bank, 'land')
      out.push(lastPlay().duration)
    }
    return out
  }
  expect(picks(twice)).toEqual(picks(once))
})

test('a voice whose sound ends exactly now is idle: it is reused rather than the oldest busy one', async () => {
  installAssets({ 'sounds/long-1.wav': 10, 'sounds/short-1.wav': 1 })
  const specs = new Map<'long' | 'short', SoundBank.SoundSpec>([
    ['long', SoundBank.soundSpec(['long-1.wav'], 1, 0, 0, 99)],
    ['short', SoundBank.soundSpec(['short-1.wav'], 1, 0, 0, 99)],
  ])
  const bank = SoundBank.create(mixer, specs)
  await SoundBank.load(bank)
  context.currentTime = 0
  SoundBank.play(bank, 'long') // voice 0, the oldest, busy until 10
  context.currentTime = 0.125
  SoundBank.play(bank, 'short') // voice 1, ends at 1.125
  for (let i = 2; i < 16; i++) {
    context.currentTime = i * 0.125
    SoundBank.play(bank, 'long')
  }
  context.currentTime = 1.125
  SoundBank.play(bank, 'short')
  expect(bank.voices[1].startedAt).toBe(1.125)
  expect(context.sources[0].stoppedAt).toBeNull() // the oldest busy voice was not cut off
})

test('among idle voices the least recently started one is taken', async () => {
  // Every voice gets a sound that ends quickly, voice k started at 10 + k.
  const quick = new Map<Name, SoundBank.SoundSpec>([['step', SoundBank.soundSpec(['step-1.wav'], 1, 0, 0, 99)]])
  const fresh = SoundBank.create(mixer, quick)
  await SoundBank.load(fresh)
  for (let k = 0; k < 16; k++) {
    context.currentTime = 10 + k
    SoundBank.play(fresh, 'step')
    expect(fresh.voices[k].startedAt).toBe(10 + k)
  }
  context.currentTime = 30
  SoundBank.play(fresh, 'step') // all idle: voice 0 was started longest ago
  expect(fresh.voices[0].startedAt).toBe(30)
  context.currentTime = 40
  SoundBank.play(fresh, 'step') // all idle again: now voice 1 (started at 11) is the oldest
  expect(fresh.voices[1].startedAt).toBe(40)
  expect(fresh.voices[0].startedAt).toBe(30)
})

test('a finished sound disconnects its source and gain node', async () => {
  const bank = await loadedBank()
  SoundBank.play(bank, 'star')
  const { source } = lastPlay()
  const level = source.outputs[0] as FakeGain
  expect(source.disconnects).toBe(0)
  source.end()
  expect(source.disconnects).toBe(1)
  expect(level.disconnects).toBe(1)
  expect(level.outputs.length).toBe(0)
})
