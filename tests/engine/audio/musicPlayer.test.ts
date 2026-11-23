import { beforeEach, expect, test } from 'bun:test'
import * as AudioMixer from '../../../src/engine/audio/audioMixer'
import * as MusicPlayer from '../../../src/engine/audio/musicPlayer'
import * as Rng from '../../../src/engine/core/rng'
import {
  installAssets,
  installStorage,
  makeContext,
  makeElement,
  reaches,
  settle,
  type ElementOptions,
  type FakeContext,
  type FakeElement,
  type FakeGain,
} from './fakeAudio'

const TRACKS = {
  tracks: [
    { file: 'a.mp3', title: 'A', author: 'x', seconds: 10 },
    { file: 'b.mp3', title: 'B', author: 'x', seconds: 12 },
    { file: 'c.mp3', title: 'C', author: 'x', seconds: 14 },
    { file: 'd.mp3', title: 'D', author: 'x', seconds: 20, set: 'dragons' },
    { file: 'e.mp3', title: 'E', author: 'x', seconds: 22, set: 'dragons' },
    { file: 'f.mp3', title: 'F', author: 'x', seconds: 30, set: 'boss' },
    { file: 'g.mp3', title: 'G (not on the site)', author: 'x', seconds: 9 },
  ],
}
const FILES = { 'music/a.mp3': 1, 'music/b.mp3': 1, 'music/c.mp3': 1, 'music/d.mp3': 1, 'music/e.mp3': 1, 'music/f.mp3': 1 }
const EVERYDAY = [0, 1, 2]
const DT = 0.125 // exact in binary, so the timeline below is exact too

let context: FakeContext
let mixer: AudioMixer.AudioMixer
let elements: FakeElement[]
let options: ElementOptions

beforeEach(() => {
  installStorage()
  installAssets(FILES, { 'music/tracks.json': TRACKS })
  context = makeContext()
  mixer = AudioMixer.create(context)
  elements = []
  options = { allowPlay: true, autoPlaying: true }
})

/** A loaded player, created before the first tap, started inside it (the boot order). */
async function startedPlayer(): Promise<MusicPlayer.MusicPlayer> {
  const player = MusicPlayer.create(mixer, 'tracks', 'music', 0x5eed, () => {
    const element = makeElement(options)
    elements.push(element)
    return element
  })
  await MusicPlayer.load(player)
  AudioMixer.start(mixer)
  MusicPlayer.start(player)
  await settle()
  return player
}

function run(player: MusicPlayer.MusicPlayer, seconds: number, dt = DT): void {
  const frames = Math.round(seconds / dt)
  for (let i = 0; i < frames; i++) MusicPlayer.update(player, dt)
}

function deckLevel(i: number): number {
  return (context.gains.filter((g) => g !== mixer.sfx && g !== mixer.music && g !== mixer.voice)[i] as FakeGain).gain.value
}

function current(player: MusicPlayer.MusicPlayer): number {
  const t = MusicPlayer.currentTrack(player)
  if (t === null) throw new Error('nothing playing')
  return t
}

/** The current track ends now: the next update ends its deck, the one after starts the next. */
function endCurrent(player: MusicPlayer.MusicPlayer): void {
  elements[player.current].emit('ended')
  MusicPlayer.update(player, DT)
  MusicPlayer.update(player, DT)
}

test('the tunables are the spec 12.3 numbers', () => {
  expect(MusicPlayer.Tuning).toEqual({
    crossfade: 2,
    muteFade: 0.25,
    duckLevel: 0.4,
    duckDown: 0.3,
    duckUp: 0.8,
    hushLevel: 0.1,
    hushDown: 1.5,
    hushUp: 1.5,
  })
})

test('two decks: an <audio> element each, through its own gain into the music bus', async () => {
  await startedPlayer()
  expect(elements.length).toBe(2)
  expect(context.mediaSources.map((m) => m.element)).toEqual(elements)
  for (const { node } of context.mediaSources) expect(reaches(node, mixer.music as FakeGain)).toBe(true)
})

test('start plays the first track at once on deck 0, its level fading in with the mute fade', async () => {
  const player = await startedPlayer()
  const t = current(player)
  expect(EVERYDAY).toContain(t)
  expect(player.current).toBe(0)
  expect(elements[0].sources.at(-1)).toBe(`./assets/music/${'abc'[t]}.mp3?v=h`)
  expect(elements[0].paused).toBe(false)
  expect(player.decks[0].gain).toBe(1) // the very first track doesn't crossfade in
  MusicPlayer.update(player, DT)
  expect(player.muteGain).toBe(0.5)
  expect(deckLevel(0)).toBe(0.5)
  MusicPlayer.update(player, DT)
  expect(deckLevel(0)).toBe(1)
  // Levels go through setTargetAtTime with the mixer's smoothing.
  const param = (context.gains[3] as FakeGain).gain
  expect(param.timeConstants.every((tc) => tc === AudioMixer.Tuning.smoothing)).toBe(true)
})

test('the crossfade timeline: the next track starts 2 s before the end and they cross linearly', async () => {
  const player = await startedPlayer()
  const first = current(player)
  const seconds = TRACKS.tracks[first].seconds
  const startsAt = seconds - 2
  run(player, startsAt - DT)
  expect(player.current).toBe(0)
  expect(player.decks[1].active).toBe(false)
  MusicPlayer.update(player, DT) // elapsed reaches duration − 2
  expect(player.current).toBe(1)
  const second = current(player)
  expect(second).not.toBe(first)
  expect(elements[1].paused).toBe(false)
  expect(player.decks[1].gain).toBe(0)
  expect(player.decks[0].target).toBe(0)

  run(player, 1) // half way
  expect(player.decks[0].gain).toBeCloseTo(0.5, 9)
  expect(player.decks[1].gain).toBeCloseTo(0.5, 9)
  expect(deckLevel(0)).toBeCloseTo(0.5, 9)
  expect(deckLevel(1)).toBeCloseTo(0.5, 9)
  run(player, 1 - DT)
  expect(player.decks[0].active).toBe(true)
  MusicPlayer.update(player, DT) // the first track's count reaches its end
  expect(player.decks[0].active).toBe(false)
  expect(elements[0].paused).toBe(true)
  expect(player.decks[1].gain).toBe(1)
  expect(player.decks[1].elapsed).toBe(2)
})

test("the element's exact length replaces the manifest's seconds", async () => {
  const player = await startedPlayer()
  elements[0].duration = 7.5
  elements[0].emit('durationchange')
  expect(player.decks[0].duration).toBe(7.5)
  run(player, 5.5 - DT)
  expect(player.decks[1].active).toBe(false)
  MusicPlayer.update(player, DT)
  expect(player.decks[1].active).toBe(true)
})

test("an 'ended' track ends its deck and the next update starts another", async () => {
  const player = await startedPlayer()
  const first = current(player)
  elements[0].emit('ended')
  MusicPlayer.update(player, DT)
  expect(MusicPlayer.currentTrack(player)).toBeNull()
  MusicPlayer.update(player, DT)
  expect(current(player)).not.toBe(first)
  expect(player.current).toBe(0) // nothing was playing: the same deck takes it
})

test('time counts only while the element plays (not while it loads, buffers or is refused)', async () => {
  options.autoPlaying = false
  const player = await startedPlayer()
  run(player, 1)
  expect(player.decks[0].elapsed).toBe(0)
  elements[0].emit('playing')
  run(player, 1)
  expect(player.decks[0].elapsed).toBe(1)
  elements[0].emit('waiting')
  run(player, 1)
  expect(player.decks[0].elapsed).toBe(1)
})

test('a refused play() waits for the next tap instead of skipping through the playlist', async () => {
  options.allowPlay = false
  const player = await startedPlayer()
  const first = current(player)
  run(player, 30)
  expect(current(player)).toBe(first)
  expect(player.decks[0].elapsed).toBe(0)
  options.allowPlay = true
  AudioMixer.gesture(mixer)
  expect(elements[0].paused).toBe(false)
  run(player, 1)
  expect(player.decks[0].elapsed).toBe(1)
})

test('the shuffle bag: every track once per round, never the same twice running', async () => {
  const player = await startedPlayer()
  const played = [current(player)]
  for (let i = 0; i < 59; i++) {
    endCurrent(player)
    played.push(current(player))
  }
  for (let round = 0; round < 20; round++) {
    expect(played.slice(round * 3, round * 3 + 3).sort()).toEqual(EVERYDAY)
  }
  for (let i = 1; i < played.length; i++) expect(played[i]).not.toBe(played[i - 1])
  expect(player.dropped[6]).toBe(true) // g isn't on the site
})

/** The Swift `nextTrack` + `startNext` written out literally (filter, swapAt, popLast). */
function swiftOrder(draws: number): number[] {
  const rng = Rng.create(0x5eed)
  const everyday = [0, 1, 2, 6]
  const dropped = new Set<number>()
  let bag: number[] = []
  let last = -1
  const order: number[] = []
  while (order.length < draws) {
    const playable = everyday.filter((t) => !dropped.has(t))
    if (bag.length === 0) {
      bag = playable
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Rng.int(rng, i + 1)
        ;[bag[i], bag[j]] = [bag[j], bag[i]]
      }
      if (bag.length > 1 && bag[bag.length - 1] === last) [bag[bag.length - 1], bag[0]] = [bag[0], bag[bag.length - 1]]
    }
    const t = bag.pop()!
    if (t === 6) {
      dropped.add(t) // not on the site
      continue
    }
    last = t
    order.push(t)
  }
  return order
}

test('the bag follows the Swift shuffle exactly (seed 0x5eed)', async () => {
  const player = await startedPlayer()
  const played = [current(player)]
  for (let i = 0; i < 29; i++) {
    endCurrent(player)
    played.push(current(player))
  }
  expect(played).toEqual(swiftOrder(30))
})

test('a track that fails to load is dropped from the bag for good', async () => {
  const player = await startedPlayer()
  const bad = current(player)
  elements[0].emit('error')
  MusicPlayer.update(player, DT)
  MusicPlayer.update(player, DT)
  expect(player.dropped[bad]).toBe(true)
  for (let i = 0; i < 20; i++) {
    expect(current(player)).not.toBe(bad)
    endCurrent(player)
  }
})

test('a set plays only its own tracks, crossfading in at once; null goes back to the everyday ones', async () => {
  const player = await startedPlayer()
  run(player, 1)
  const before = elements.map((e) => e.sources.length)
  for (let i = 0; i < 5; i++) MusicPlayer.play(player, null) // unchanged: nothing happens
  expect(elements.map((e) => e.sources.length)).toEqual(before)

  MusicPlayer.play(player, 'dragons')
  expect(player.set).toBe('dragons')
  expect(player.current).toBe(1)
  expect([3, 4]).toContain(current(player))
  expect(player.decks[0].target).toBe(0)
  expect(player.decks[1].gain).toBe(0)
  for (let i = 0; i < 60; i++) MusicPlayer.play(player, 'dragons') // every frame, as PlayScene does
  run(player, 2)
  // Faded out; as in the Swift, the deck runs on unheard until its own count ends.
  expect(player.decks[0].gain).toBe(0)
  expect(deckLevel(0)).toBe(0)
  for (let i = 0; i < 10; i++) {
    endCurrent(player)
    expect([3, 4]).toContain(current(player))
  }

  MusicPlayer.play(player, 'nothing-has-this-set')
  expect(EVERYDAY).toContain(current(player))
  MusicPlayer.play(player, 'boss')
  expect(current(player)).toBe(5)
  MusicPlayer.play(player, null)
  expect(EVERYDAY).toContain(current(player))
})

test('switching sets mid-crossfade drops the track fading out', async () => {
  const player = await startedPlayer()
  run(player, TRACKS.tracks[current(player)].seconds - 2 + 0.5)
  expect(player.decks[0].active && player.decks[1].active).toBe(true)
  MusicPlayer.play(player, 'dragons')
  // The free deck was the outgoing one: it is stopped and takes the new track.
  expect(player.current).toBe(0)
  expect([3, 4]).toContain(current(player))
  expect(player.decks[1].target).toBe(0)
})

test('sound off fades out over 0.25 s, pauses, and resumes where it was', async () => {
  const player = await startedPlayer()
  run(player, 1)
  const track = current(player)
  const src = elements[0].src
  AudioMixer.setMuted(mixer, true)
  MusicPlayer.update(player, DT)
  expect(player.muteGain).toBe(0.5)
  expect(elements[0].paused).toBe(false)
  MusicPlayer.update(player, DT)
  expect(player.muteGain).toBe(0)
  expect(elements[0].paused).toBe(true)
  expect(player.paused).toBe(true)
  const elapsed = player.decks[0].elapsed
  expect(elapsed).toBe(1.125)
  run(player, 10)
  expect(player.decks[0].elapsed).toBe(elapsed)

  AudioMixer.setMuted(mixer, false)
  MusicPlayer.update(player, DT)
  expect(player.paused).toBe(false)
  expect(elements[0].paused).toBe(false)
  expect(elements[0].src).toBe(src) // the same track, not restarted
  expect(current(player)).toBe(track)
  expect(player.decks[0].elapsed).toBe(elapsed + DT)
  expect(player.muteGain).toBe(0.5)
})

test('music off pauses the same way; a track fading out is dropped; a set changed meanwhile starts fresh', async () => {
  const player = await startedPlayer()
  run(player, TRACKS.tracks[current(player)].seconds - 1)
  expect(player.decks[0].active && player.decks[1].active).toBe(true)
  MusicPlayer.setOn(player, false)
  expect(MusicPlayer.isOn(player)).toBe(false)
  run(player, 0.25)
  expect(player.decks[0].active).toBe(false) // the outgoing one
  expect(player.decks[1].active).toBe(true)
  expect(elements[1].paused).toBe(true)
  MusicPlayer.play(player, 'dragons') // paused: nothing starts yet
  expect(elements[0].paused).toBe(true)
  MusicPlayer.setOn(player, true)
  MusicPlayer.update(player, DT)
  expect([3, 4]).toContain(current(player))
})

test('music off at launch: start plays nothing; turning it on starts a track', async () => {
  AudioMixer.setMusicOff(mixer, true)
  const player = await startedPlayer()
  expect(MusicPlayer.currentTrack(player)).toBeNull()
  run(player, 1)
  expect(MusicPlayer.currentTrack(player)).toBeNull()
  MusicPlayer.setOn(player, true)
  MusicPlayer.update(player, DT)
  expect(EVERYDAY).toContain(current(player))
  expect(player.decks[player.current].gain).toBe(1)
})

test('ducking: down to 40 % over 0.3 s, back up over 0.8 s', async () => {
  const player = await startedPlayer()
  run(player, 1, 0.1)
  MusicPlayer.setDucked(player, true)
  MusicPlayer.update(player, 0.1)
  expect(player.duck).toBeCloseTo(0.8, 9)
  MusicPlayer.update(player, 0.1)
  expect(player.duck).toBeCloseTo(0.6, 9)
  MusicPlayer.update(player, 0.1)
  expect(player.duck).toBeCloseTo(0.4, 9)
  expect(deckLevel(0)).toBeCloseTo(0.4, 9)
  MusicPlayer.update(player, 0.1)
  expect(player.duck).toBeCloseTo(0.4, 9)
  MusicPlayer.setDucked(player, false)
  run(player, 0.7, 0.1)
  expect(player.duck).toBeCloseTo(0.925, 9)
  MusicPlayer.update(player, 0.1)
  expect(player.duck).toBeCloseTo(1, 9)
})

test('hush: down to 10 % over 1.5 s and back over 1.5 s; levels multiply', async () => {
  const player = await startedPlayer()
  run(player, 1, 0.1)
  MusicPlayer.setHushed(player, true)
  MusicPlayer.setDucked(player, true)
  run(player, 1.4, 0.1)
  expect(player.hush).toBeCloseTo(0.16, 9)
  MusicPlayer.update(player, 0.1)
  expect(player.hush).toBeCloseTo(0.1, 9)
  expect(deckLevel(0)).toBeCloseTo(0.1 * 0.4, 9)
  MusicPlayer.setHushed(player, false)
  run(player, 1.5, 0.1)
  expect(player.hush).toBeCloseTo(1, 9)
})

test('nothing moves while audio is not running', async () => {
  const player = await startedPlayer()
  run(player, 1)
  AudioMixer.pause(mixer)
  expect(elements[0].paused).toBe(true)
  run(player, 5)
  expect(player.decks[0].elapsed).toBe(1)
  AudioMixer.start(mixer)
  await settle()
  expect(elements[0].paused).toBe(false) // resumed where it was
  run(player, 1)
  expect(player.decks[0].elapsed).toBe(2)
})

test('with no manifest or no Web Audio nothing plays and nothing throws', async () => {
  installAssets({})
  const player = await startedPlayer()
  run(player, 3)
  expect(player.tracks.length).toBe(0)
  expect(MusicPlayer.currentTrack(player)).toBeNull()

  const silent = AudioMixer.create(null)
  const element = makeElement(options)
  installAssets(FILES, { 'music/tracks.json': TRACKS })
  const quiet = MusicPlayer.create(silent, 'tracks', 'music', 0x5eed, () => element)
  await MusicPlayer.load(quiet)
  AudioMixer.start(silent)
  MusicPlayer.start(quiet)
  MusicPlayer.update(quiet, DT)
  expect(element.playCalls).toBe(0)
})
