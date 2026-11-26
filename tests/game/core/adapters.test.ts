// The adapters that glue the engine's audio and the cast to the spectacle's protocols. (No Swift test
// covers them on their own; ActorsTests and the ceremony's tests use them through the game.)
import { describe, expect, test } from 'bun:test'
import * as AudioMixer from '../../../src/engine/audio/audioMixer'
import * as SoundBank from '../../../src/engine/audio/soundBank'
import * as VoiceQueue from '../../../src/engine/audio/voiceQueue'
import * as StarFace from '../../../src/game/actors/starFace'
import * as AudioAdapters from '../../../src/game/adapters/audioAdapters'
import * as CeremonyWardrobe from '../../../src/game/adapters/ceremonyWardrobe'
import * as SoundBankPlayer from '../../../src/game/adapters/soundBankPlayer'
import * as TwinkleReactor from '../../../src/game/adapters/twinkleReactor'
import * as AudioMix from '../../../src/game/config/audioMix'
import type * as Wings from '../../../src/game/prizes/wings'
import { installStorage } from '../../engine/audio/fakeAudio'

// Until the project-wide test preload installs a Map-backed localStorage before any module loads,
// install one here before Prefs is first used (Prefs keeps a memory fallback for good if it finds
// none, which would hide the audio tests' own fake). Remove this line once tests/preload.ts lands.
installStorage()

describe('audio adapters', () => {
  test('the sound bank plays by spec name and ignores anything else', () => {
    const mixer = AudioMixer.create(null, null)
    const bank = SoundBank.create(mixer, AudioMix.soundSpecs(new Map()))
    const player = SoundBankPlayer.create(bank)
    expect(player.bank).toBe(bank)
    const sound = SoundBankPlayer.soundPlayer(player)
    expect(() => sound.play('jump', 1, 1)).not.toThrow()
    expect(() => sound.play('not-a-sound', 1, 1)).not.toThrow()
  })

  test('the voice queue as the cues\' voice', () => {
    const mixer = AudioMixer.create(null, null)
    const voice = VoiceQueue.create(mixer)
    const player = AudioAdapters.voicePlayer(voice)
    expect(player.isTalking()).toBe(false)
    expect(() => player.say('elf-lets-go', 1)).not.toThrow()
    expect(() => player.skip()).not.toThrow()
  })
})

describe('ceremony adapters', () => {
  test('the wardrobe\'s flash fades at 2 a second and the ceremony can set it', () => {
    const wardrobe = CeremonyWardrobe.create({} as Wings.Wings)
    const wings = CeremonyWardrobe.ceremonyWings(wardrobe)
    wings.setFlash(1)
    expect(wardrobe.flash).toBe(1)
    for (let i = 0; i < 60; i++) CeremonyWardrobe.update(wardrobe, 1 / 120)
    expect(wings.flash()).toBeCloseTo(0, 9)
    CeremonyWardrobe.update(wardrobe, 1)
    expect(wardrobe.flash).toBe(0)
  })

  test('Twinkle\'s reactions map onto her faces', () => {
    expect(['twinkle', 'happy', 'cheer', 'spin', 'curious', 'ouch'].map((k) => TwinkleReactor.face(k as 'twinkle'))).toEqual([
      StarFace.StarFace.twinkle, StarFace.StarFace.happy, StarFace.StarFace.cheer, StarFace.StarFace.spin,
      StarFace.StarFace.curious, StarFace.StarFace.ouch])
  })

  test.todo('the fairy, the wing charm, the keepsake and the star orbs as the ceremony sees them (needs actors/player, prizes/wingCharm, climb/pipWings, fx/starOrbs)')
})
