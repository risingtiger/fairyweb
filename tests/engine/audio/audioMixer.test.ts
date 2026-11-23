import { beforeEach, expect, test } from 'bun:test'
import * as AudioMixer from '../../../src/engine/audio/audioMixer'
import { installStorage, makeContext, makeElement, reaches, settle, type FakeGain } from './fakeAudio'

let store: Map<string, string>

beforeEach(() => {
  store = installStorage()
})

function buses(mixer: AudioMixer.AudioMixer): [FakeGain, FakeGain, FakeGain] {
  return [mixer.sfx as FakeGain, mixer.music as FakeGain, mixer.voice as FakeGain]
}

test('three buses into the destination at sfx 1, music 0.35, voice 1', () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  const [sfx, music, voice] = buses(mixer)
  expect(sfx.gain.value).toBe(1)
  expect(music.gain.value).toBe(0.35)
  expect(voice.gain.value).toBe(1)
  for (const bus of [sfx, music, voice]) expect(reaches(bus, context.destination)).toBe(true)
  expect(AudioMixer.Tuning.sfxLevel).toBe(1)
  expect(AudioMixer.Tuning.musicLevel).toBe(0.35)
  expect(AudioMixer.Tuning.voiceLevel).toBe(1)
})

test('sound off silences sfx only (music fades itself, voice is never muted) and is remembered', () => {
  const mixer = AudioMixer.create(makeContext())
  const [sfx, music, voice] = buses(mixer)
  AudioMixer.setMuted(mixer, true)
  expect(sfx.gain.value).toBe(0)
  expect(music.gain.value).toBe(0.35)
  expect(voice.gain.value).toBe(1)
  expect(AudioMixer.musicAudible(mixer)).toBe(false)
  expect(store.get('fairywings.muted')).toBe('true')
  AudioMixer.setMuted(mixer, false)
  expect(sfx.gain.value).toBe(1)
  expect(AudioMixer.musicAudible(mixer)).toBe(true)
})

test('music off is remembered under the iOS key and read back by the next mixer', () => {
  const first = AudioMixer.create(makeContext())
  AudioMixer.setMusicOff(first, true)
  expect(store.get('fairywings.musicOff')).toBe('true')
  expect(AudioMixer.musicAudible(first)).toBe(false)
  expect((first.sfx as FakeGain).gain.value).toBe(1)
  store.set('fairywings.muted', 'true')
  const second = AudioMixer.create(makeContext())
  expect(second.isMusicOff).toBe(true)
  expect(second.isMuted).toBe(true)
  expect((second.sfx as FakeGain).gain.value).toBe(0)
})

test('start resumes the context and calls onStart once per (re)start', async () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  let starts = 0
  mixer.onStart = () => starts++
  expect(mixer.isRunning).toBe(false)
  AudioMixer.start(mixer)
  await settle()
  expect(context.state).toBe('running')
  expect(mixer.isRunning).toBe(true)
  expect(starts).toBe(1)
  AudioMixer.start(mixer)
  await settle()
  expect(starts).toBe(1)
  expect(context.resumeCalls).toBe(1)
})

test('a refused start is retried on the next tap', async () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  context.allowResume = false
  AudioMixer.start(mixer)
  await settle()
  expect(mixer.isRunning).toBe(false)
  context.allowResume = true
  AudioMixer.gesture(mixer)
  await settle()
  expect(mixer.isRunning).toBe(true)
})

test('taps before start do nothing', async () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  AudioMixer.gesture(mixer)
  await settle()
  expect(context.resumeCalls).toBe(0)
})

test('hiding the page suspends and pauses the music elements; showing resumes them', async () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  const element = makeElement({ allowPlay: true, autoPlaying: true })
  AudioMixer.routeElement(mixer, element, mixer.music as FakeGain)
  AudioMixer.start(mixer)
  await settle()
  element.src = 'music/a.mp3'
  AudioMixer.playElement(mixer, element)
  expect(element.paused).toBe(false)

  AudioMixer.setHidden(mixer, true)
  expect(context.state).toBe('suspended')
  expect(mixer.isRunning).toBe(false)
  expect(element.paused).toBe(true)
  // Our own suspension must not resume itself.
  await settle()
  expect(context.state).toBe('suspended')

  AudioMixer.setHidden(mixer, false)
  await settle()
  expect(mixer.isRunning).toBe(true)
  expect(element.paused).toBe(false)
  expect(element.sources).toEqual([expect.stringContaining('data:audio/wav'), 'music/a.mp3'])
})

test('hiding before audio ever started does not start it on showing', async () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  AudioMixer.setHidden(mixer, true)
  AudioMixer.setHidden(mixer, false)
  await settle()
  expect(context.resumeCalls).toBe(0)
})

test('an interruption (Safari: interrupted, then suspended) recovers and replays the music', async () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  const element = makeElement({ allowPlay: true, autoPlaying: true })
  AudioMixer.routeElement(mixer, element, mixer.music as FakeGain)
  let starts = 0
  mixer.onStart = () => starts++
  AudioMixer.start(mixer)
  await settle()
  element.src = 'music/a.mp3'
  AudioMixer.playElement(mixer, element)

  context.setState('interrupted')
  element.pause() // iPadOS pauses media in an interruption
  expect(mixer.isRunning).toBe(false)
  expect(context.resumeCalls).toBe(1) // not while still interrupted

  context.setState('suspended') // the call ended
  await settle()
  expect(context.resumeCalls).toBe(2)
  expect(mixer.isRunning).toBe(true)
  expect(starts).toBe(2)
  expect(element.paused).toBe(false)
})

test('start blesses every idle routed element inside the gesture with a silent clip', async () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  const a = makeElement({ allowPlay: true, autoPlaying: true })
  const b = makeElement({ allowPlay: true, autoPlaying: true })
  AudioMixer.routeElement(mixer, a, mixer.music as FakeGain)
  AudioMixer.routeElement(mixer, b, mixer.music as FakeGain)
  expect(context.mediaSources.length).toBe(2)
  expect(reaches(context.mediaSources[0].node, mixer.music as FakeGain)).toBe(true)
  AudioMixer.start(mixer)
  expect(a.playCalls).toBe(1) // synchronously, while the gesture lasts
  expect(b.playCalls).toBe(1)
  expect(AudioMixer.isBlessing(a)).toBe(true)
  await settle()
  expect(a.paused).toBe(true) // paused again once it played
  expect(mixer.blessed).toEqual([true, true])
  AudioMixer.gesture(mixer)
  expect(a.playCalls).toBe(1) // blessed once only
})

test('an element whose blessing was refused is blessed on the next tap; a track is left alone', async () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  const options = { allowPlay: false, autoPlaying: true }
  const a = makeElement(options)
  const playing = makeElement({ allowPlay: true, autoPlaying: true })
  AudioMixer.routeElement(mixer, a, mixer.music as FakeGain)
  AudioMixer.routeElement(mixer, playing, mixer.music as FakeGain)
  playing.src = 'music/b.mp3'
  AudioMixer.start(mixer)
  await settle()
  expect(mixer.blessed[0]).toBe(false)
  expect(playing.sources).toEqual(['music/b.mp3'])
  expect(playing.playCalls).toBe(0)
  options.allowPlay = true
  AudioMixer.gesture(mixer)
  await settle()
  expect(mixer.blessed[0]).toBe(true)
})

test('a refused play() is no error: the element plays on the next tap', async () => {
  const context = makeContext()
  const mixer = AudioMixer.create(context)
  const options = { allowPlay: true, autoPlaying: true }
  const element = makeElement(options)
  AudioMixer.routeElement(mixer, element, mixer.music as FakeGain)
  AudioMixer.start(mixer)
  await settle()
  options.allowPlay = false
  element.src = 'music/a.mp3'
  AudioMixer.playElement(mixer, element)
  await settle()
  expect(element.paused).toBe(true)
  options.allowPlay = true
  AudioMixer.gesture(mixer)
  expect(element.paused).toBe(false)
  // Paused on purpose, or ended: no longer replayed.
  AudioMixer.pauseElement(mixer, element)
  AudioMixer.gesture(mixer)
  expect(element.paused).toBe(true)
  AudioMixer.playElement(mixer, element)
  element.emit('ended')
  AudioMixer.gesture(mixer)
  expect(element.paused).toBe(true)
})

test('with no Web Audio everything is silent and nothing throws', async () => {
  const mixer = AudioMixer.create(null)
  const element = makeElement({ allowPlay: true, autoPlaying: true })
  AudioMixer.routeElement(mixer, element, mixer.music as unknown as FakeGain)
  AudioMixer.start(mixer)
  AudioMixer.gesture(mixer)
  AudioMixer.playElement(mixer, element)
  AudioMixer.setMuted(mixer, true)
  AudioMixer.pause(mixer)
  expect(element.playCalls).toBe(0)
  expect(mixer.isRunning).toBe(false)
  expect(await AudioMixer.decode(mixer, './assets/x.wav')).toBeNull()
})
