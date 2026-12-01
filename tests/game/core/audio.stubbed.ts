// GameAudio against recording stand-ins for the engine's mixer, music player, voice queue and sound
// bank (they need a page): every voice line of the game is preloaded at boot with the playlist,
// `start` starts the mixer then the music in one synchronous call, the sound bank is made once with
// AudioMix's table, and each frame updates the music then the voice. Runs in its own process
// (assets.test.ts spawns it): module mocks are process-wide.
import { expect, mock, test } from 'bun:test'

const calls: unknown[][] = []
const rec = (name: string, value?: unknown) => (...args: unknown[]): unknown => {
  calls.push([name, ...args.filter((a) => typeof a !== 'object' || Array.isArray(a))])
  return value
}
const AudioMixerReal = await import('../../../src/engine/audio/audioMixer')
const MusicPlayerReal = await import('../../../src/engine/audio/musicPlayer')
const VoiceQueueReal = await import('../../../src/engine/audio/voiceQueue')
const SoundBankReal = await import('../../../src/engine/audio/soundBank')
const mixer = { isMuted: false, isMusicOff: false }
mock.module('../../../src/engine/audio/audioMixer', () => ({
  ...AudioMixerReal, create: rec('mixer.create', mixer), start: rec('mixer.start'),
}))
mock.module('../../../src/engine/audio/musicPlayer', () => ({
  ...MusicPlayerReal, create: rec('music.create', {}), load: rec('music.load', Promise.resolve()),
  start: rec('music.start'), update: rec('music.update'),
}))
mock.module('../../../src/engine/audio/voiceQueue', () => ({
  ...VoiceQueueReal, create: rec('voice.create', { isTalking: false }),
  preload: rec('voice.preload', Promise.resolve()), update: rec('voice.update'),
}))
const takes = new Map([['jump', ['jump-1.flac']]])
mock.module('../../../src/engine/audio/soundBank', () => ({
  ...SoundBankReal, manifest: rec('sounds.manifest', Promise.resolve(takes)),
  load: rec('sounds.load', Promise.resolve()),
}))

const GameAudio = await import('../../../src/game/gameAudio')
const AudioMix = await import('../../../src/game/config/audioMix')
const CastleTalk = await import('../../../src/game/clouds/castleTalk')
const BattleTalk = await import('../../../src/game/battle/battleTalk')
const GardenTalk = await import('../../../src/game/garden/gardenTalk')

test('boot: the music player and the voice queue made with AudioMix\'s settings', () => {
  GameAudio.create()
  expect(calls.map((c) => c[0])).toEqual(['mixer.create', 'music.create', 'voice.create'])
  expect(calls[1]!.slice(1)).toEqual([AudioMix.Music.manifest, AudioMix.Music.folder, AudioMix.Music.seed])
  expect(calls[2]!.slice(1)).toEqual([AudioMix.Voice.folder])
})

test('loadVoice preloads every line of the game — the elf\'s and Crystal\'s, the castle\'s, the fights\' and the garden\'s — and reads the playlist', async () => {
  const audio = GameAudio.create()
  calls.length = 0
  await GameAudio.loadVoice(audio)
  const lines = [...AudioMix.Voice.all, ...CastleTalk.all, ...BattleTalk.all, ...GardenTalk.all].map((l) => l.file)
  expect(calls.map((c) => c[0])).toEqual(['voice.preload', 'music.load'])
  expect(calls[0]![1]).toEqual(lines)
  expect((calls[0]![1] as string[]).length).toBe(
    AudioMix.Voice.all.length + CastleTalk.all.length + BattleTalk.all.length + GardenTalk.all.length,
  )
  expect(lines).toContain('elf-hello-crystal')
  expect(lines).toContain(CastleTalk.helloFile)
  expect(lines).toContain(GardenTalk.opening[0]!.file)
})

test('loadSounds makes the bank once from sounds.json and AudioMix\'s levels; start and update in the Swift\'s order', async () => {
  const audio = GameAudio.create()
  calls.length = 0
  await Promise.all([GameAudio.loadSounds(audio), GameAudio.loadSounds(audio)])
  await GameAudio.loadSounds(audio)
  expect(calls.map((c) => c[0])).toEqual(['sounds.manifest', 'sounds.load'])
  expect(calls[0]!.slice(1)).toEqual([AudioMix.soundsManifest, AudioMix.soundsFolder])
  expect(audio.sounds).not.toBeNull()
  expect(audio.sfx?.bank).toBe(audio.sounds!)
  calls.length = 0
  GameAudio.start(audio)
  GameAudio.update(audio, 1 / 60, 12.5)
  expect(calls).toEqual([['mixer.start'], ['music.start'], ['music.update', 1 / 60], ['voice.update', 1 / 60, 12.5]])
})
