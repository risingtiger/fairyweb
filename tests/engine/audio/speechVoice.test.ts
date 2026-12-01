import { beforeEach, expect, test } from 'bun:test'
import * as AudioMixer from '../../../src/engine/audio/audioMixer'
import * as MusicPlayer from '../../../src/engine/audio/musicPlayer'
import * as SpeechVoice from '../../../src/engine/audio/speechVoice'
import * as VoiceQueue from '../../../src/engine/audio/voiceQueue'
import {
  installAssets,
  installStorage,
  makeContext,
  makeElement,
  settle,
  type FakeContext,
} from './fakeAudio'

type SpokenCall = {
  readonly text: string
  readonly profile: SpeechVoice.SpeechVoiceProfile
  readonly onEnd: () => void
}

type FakeSpeechBackend = {
  readonly backend: SpeechVoice.SpeechBackend
  readonly calls: SpokenCall[]
  cancelCalls: number
  available: boolean
  finishLast: () => void
}

const ELF_PROFILE: SpeechVoice.SpeechVoiceProfile = {
  pitch: 1.25,
  rate: 1.05,
  volume: 0.9,
  voiceHint: 'Samantha',
}

const FILES: Record<string, number> = {
  'voice/elf-lets-go.mp3': 1.5,
  'voice/elf-broken.mp3': -1,
}

const DT = 0.125

function makeFakeBackend(available = true): FakeSpeechBackend {
  const calls: SpokenCall[] = []
  const fake: FakeSpeechBackend = {
    calls,
    cancelCalls: 0,
    available,
    backend: {
      speak: (text, profile, onEnd) => {
        if (!fake.available) return false
        calls.push({ text, profile, onEnd })
        return true
      },
      cancel: () => {
        fake.cancelCalls += 1
      },
    },
    finishLast: () => {
      const last = calls[calls.length - 1]
      if (last) last.onEnd()
    },
  }
  return fake
}

let context: FakeContext
let mixer: AudioMixer.AudioMixer
let music: MusicPlayer.MusicPlayer
let voice: VoiceQueue.VoiceQueue
let now = 0

beforeEach(async () => {
  installStorage()
  installAssets(FILES)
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

// MARK: - SpeechVoice unit tests

test('register, hasScript, speak and onEnd lifecycle with fake backend', () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)

  expect(SpeechVoice.hasScript(speech, 'elf-hello')).toBe(false)
  expect(SpeechVoice.speak(speech, 'elf-hello', () => {})).toBe(false)
  expect(fake.calls.length).toBe(0)

  SpeechVoice.register(speech, 'elf-hello', 'Hello crystal!', ELF_PROFILE)
  expect(SpeechVoice.hasScript(speech, 'elf-hello')).toBe(true)

  let ended = 0
  const started = SpeechVoice.speak(speech, 'elf-hello', () => {
    ended += 1
  })
  expect(started).toBe(true)
  expect(speech.speaking).toBe(true)
  expect(speech.currentName).toBe('elf-hello')
  expect(fake.calls.length).toBe(1)
  expect(fake.calls[0].text).toBe('Hello crystal!')
  expect(fake.calls[0].profile).toEqual(ELF_PROFILE)

  // Calling onEnd twice only fires the listener once.
  fake.finishLast()
  fake.finishLast()
  expect(ended).toBe(1)
  expect(speech.speaking).toBe(false)
  expect(speech.currentName).toBeNull()
})

test('cancel stops active speech and ignores late onEnd callbacks', () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'elf-hello', 'Hello crystal!', ELF_PROFILE)

  let ended = 0
  SpeechVoice.speak(speech, 'elf-hello', () => {
    ended += 1
  })
  expect(speech.speaking).toBe(true)

  SpeechVoice.cancel(speech)
  expect(fake.cancelCalls).toBe(1)
  expect(speech.speaking).toBe(false)
  expect(speech.currentName).toBeNull()

  // Stale callback fired after cancel must not trigger onEnd.
  fake.finishLast()
  expect(ended).toBe(0)
})

test('starting a new utterance ignores a stale onEnd from the previous one', () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'first', 'First line.', ELF_PROFILE)
  SpeechVoice.register(speech, 'second', 'Second line.', ELF_PROFILE)

  let firstEnded = 0
  let secondEnded = 0
  SpeechVoice.speak(speech, 'first', () => {
    firstEnded += 1
  })
  SpeechVoice.speak(speech, 'second', () => {
    secondEnded += 1
  })
  expect(speech.currentName).toBe('second')

  // First utterance fires late error/end: must not disturb the second.
  fake.calls[0].onEnd()
  expect(firstEnded).toBe(0)
  expect(speech.speaking).toBe(true)
  expect(speech.currentName).toBe('second')

  fake.calls[1].onEnd()
  expect(secondEnded).toBe(1)
  expect(speech.speaking).toBe(false)
  expect(speech.currentName).toBeNull()
})

test('headless browserBackend safely returns false and no-ops without throwing', () => {
  const backend = SpeechVoice.browserBackend()
  let ended = 0
  expect(backend.speak('Hello!', ELF_PROFILE, () => {
    ended += 1
  })).toBe(false)
  expect(() => backend.cancel()).not.toThrow()
  expect(ended).toBe(0)

  const speech = SpeechVoice.create()
  SpeechVoice.register(speech, 'elf-hello', 'Hello!', ELF_PROFILE)
  expect(SpeechVoice.speak(speech, 'elf-hello', () => {
    ended += 1
  })).toBe(false)
  expect(speech.speaking).toBe(false)
  expect(speech.currentName).toBeNull()
  expect(() => SpeechVoice.cancel(speech)).not.toThrow()
  expect(ended).toBe(0)
})

// MARK: - VoiceQueue + SpeechVoice integration tests

test('VoiceQueue plays real audio buffer over TTS when both exist', async () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'elf-lets-go', 'Let us go!', ELF_PROFILE)
  VoiceQueue.setSpeech(voice, speech)

  await VoiceQueue.preload(voice, ['elf-lets-go'])
  VoiceQueue.say(voice, 'elf-lets-go', now)
  step(DT)

  expect(voice.isTalking).toBe(true)
  expect(voice.speechActive).toBe(false)
  expect(voice.currentLine).toBe('elf-lets-go')
  expect(context.sources.length).toBe(1)
  expect(fake.calls.length).toBe(0)
})

test('VoiceQueue waits for lazy-loaded audio and prefers it over TTS', async () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'elf-lets-go', 'Let us go!', ELF_PROFILE)
  VoiceQueue.setSpeech(voice, speech)

  VoiceQueue.say(voice, 'elf-lets-go', now)
  step(DT)
  expect(voice.isTalking).toBe(false)
  expect(fake.calls.length).toBe(0)

  await settle()
  await settle()
  step(DT)
  expect(voice.isTalking).toBe(true)
  expect(voice.speechActive).toBe(false)
  expect(context.sources.length).toBe(1)
  expect(fake.calls.length).toBe(0)
})

test('VoiceQueue falls back to TTS when audio file is missing, ducks music, and ends on onEnd', () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'elf-tts-only', 'Follow the crystal light!', ELF_PROFILE)
  VoiceQueue.setSpeech(voice, speech)

  VoiceQueue.say(voice, 'elf-tts-only', now)
  expect(voice.isTalking).toBe(false)

  step(DT)
  expect(voice.isTalking).toBe(true)
  expect(voice.speechActive).toBe(true)
  expect(voice.currentLine).toBe('elf-tts-only')
  expect(music.ducked).toBe(true)
  expect(context.sources.length).toBe(0)
  expect(fake.calls.length).toBe(1)
  expect(fake.calls[0].text).toBe('Follow the crystal light!')

  fake.finishLast()
  expect(voice.isTalking).toBe(false)
  expect(voice.speechActive).toBe(false)
  expect(voice.currentLine).toBeNull()
  expect(music.ducked).toBe(false)
})

test('VoiceQueue plays multiple TTS lines in order without un-ducking between them', () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'line-one', 'First clue.', ELF_PROFILE)
  SpeechVoice.register(speech, 'line-two', 'Second clue.', ELF_PROFILE)
  VoiceQueue.setSpeech(voice, speech)

  VoiceQueue.say(voice, 'line-one', now)
  VoiceQueue.say(voice, 'line-two', now)
  step(DT)

  expect(voice.currentLine).toBe('line-one')
  expect(music.ducked).toBe(true)

  fake.finishLast()
  expect(voice.isTalking).toBe(false)
  expect(music.ducked).toBe(true) // still queued: stays ducked

  step(DT)
  expect(voice.isTalking).toBe(true)
  expect(voice.speechActive).toBe(true)
  expect(voice.currentLine).toBe('line-two')
  expect(music.ducked).toBe(true)

  fake.finishLast()
  expect(voice.isTalking).toBe(false)
  expect(voice.speechActive).toBe(false)
  expect(voice.currentLine).toBeNull()
  expect(music.ducked).toBe(false)
})

test('VoiceQueue.skip cancels active TTS immediately, clears queue, and un-ducks music', () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'line-one', 'First clue.', ELF_PROFILE)
  SpeechVoice.register(speech, 'line-two', 'Second clue.', ELF_PROFILE)
  VoiceQueue.setSpeech(voice, speech)

  VoiceQueue.say(voice, 'line-one', now)
  VoiceQueue.say(voice, 'line-two', now)
  step(DT)
  expect(voice.speechActive).toBe(true)
  expect(music.ducked).toBe(true)

  VoiceQueue.skip(voice)
  expect(fake.cancelCalls).toBe(1)
  expect(voice.speechActive).toBe(false)
  expect(voice.fading).toBe(false)
  expect(voice.remaining).toBe(0)
  expect(voice.isTalking).toBe(false)
  expect(voice.currentLine).toBeNull()
  expect(voice.queueCount).toBe(0)
  expect(music.ducked).toBe(false)

  // Queued line was dropped and does not start.
  step(1)
  expect(fake.calls.length).toBe(1)
  expect(voice.isTalking).toBe(false)
})

test('VoiceQueue falls back to TTS when an indexed audio file fails to download', async () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'elf-broken', 'Fallback line!', ELF_PROFILE)
  VoiceQueue.setSpeech(voice, speech)

  VoiceQueue.say(voice, 'elf-broken', now)
  step(DT)
  expect(voice.isTalking).toBe(false)

  await settle()
  await settle()
  step(DT)
  expect(voice.isTalking).toBe(true)
  expect(voice.speechActive).toBe(true)
  expect(voice.currentLine).toBe('elf-broken')
  expect(fake.calls.length).toBe(1)
  expect(fake.calls[0].text).toBe('Fallback line!')
})

test('VoiceQueue safety timeout ends a hung TTS line and advances the queue', () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'hung-line', 'Never fires onend.', ELF_PROFILE)
  SpeechVoice.register(speech, 'next-line', 'Next line.', ELF_PROFILE)
  VoiceQueue.setSpeech(voice, speech)

  VoiceQueue.say(voice, 'hung-line', now)
  VoiceQueue.say(voice, 'next-line', now)
  step(DT)
  expect(voice.currentLine).toBe('hung-line')

  step(VoiceQueue.Tuning.speechTimeout)
  expect(fake.cancelCalls).toBe(1)
  expect(voice.currentLine).toBe('next-line')
  expect(voice.speechActive).toBe(true)
  expect(music.ducked).toBe(true)

  fake.finishLast()
  expect(voice.isTalking).toBe(false)
  expect(music.ducked).toBe(false)
})

test('VoiceQueue does not get stuck talking or ducked when TTS backend is unavailable', async () => {
  const speech = SpeechVoice.create() // headless browserBackend() -> returns false
  SpeechVoice.register(speech, 'headless-line', 'Hello!', ELF_PROFILE)
  VoiceQueue.setSpeech(voice, speech)

  // Real audio line followed by headless TTS line verifies music also un-ducks cleanly.
  await VoiceQueue.preload(voice, ['elf-lets-go'])
  VoiceQueue.say(voice, 'elf-lets-go', now)
  VoiceQueue.say(voice, 'headless-line', now)
  step(DT)
  expect(voice.currentLine).toBe('elf-lets-go')
  expect(music.ducked).toBe(true)

  step(1.625)
  expect(voice.isTalking).toBe(false)
  expect(voice.speechActive).toBe(false)
  expect(voice.currentLine).toBeNull()
  expect(music.ducked).toBe(false)
})

test('setSpeech(voice, null) cancels an active TTS line cleanly', () => {
  const fake = makeFakeBackend()
  const speech = SpeechVoice.create(fake.backend)
  SpeechVoice.register(speech, 'line-one', 'Hello!', ELF_PROFILE)
  VoiceQueue.setSpeech(voice, speech)

  VoiceQueue.say(voice, 'line-one', now)
  step(DT)
  expect(voice.speechActive).toBe(true)

  VoiceQueue.setSpeech(voice, null)
  expect(fake.cancelCalls).toBe(1)
  expect(voice.speech).toBeNull()
  expect(voice.speechActive).toBe(false)
  expect(voice.isTalking).toBe(false)
  expect(music.ducked).toBe(false)
})
