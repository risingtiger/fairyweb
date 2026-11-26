// The config tables against the Swift's literal values (AudioMix.swift, Controls.swift), row by row, so
// a changed volume, take count, key, button, buffer or touch metric fails here.
import { describe, expect, test } from 'bun:test'
import * as GamepadInput from '../../../src/engine/input/gamepadInput'
import * as Color from '../../../src/engine/render/color'
import { Shape } from '../../../src/engine/render/shape'
import * as AudioMix from '../../../src/game/config/audioMix'
import * as Controls from '../../../src/game/config/controls'

describe('AudioMix.swift', () => {
  test('every sound\'s level (spec 12.2): volume, pitch jitter, volume jitter, voices', () => {
    const swift: [AudioMix.SoundName, number, number, number, number][] = [
      ['jump', 0.20, 0.06, 0.10, 2], ['land', 0.90, 0.05, 0, 2], ['landStep', 0.32, 0.10, 0.30, 3], ['step', 0.25, 0.08, 0.25, 3],
      ['run', 0.30, 0.08, 0.25, 3], ['attack', 0.40, 0.06, 0.10, 3], ['star', 0.60, 0, 0, 1], ['wings', 0.80, 0, 0, 1],
      ['hurt', 0.50, 0.05, 0, 1], ['stomp', 0.55, 0.08, 0.10, 2], ['toss', 0.45, 0.05, 0, 2], ['collect', 0.35, 0.03, 0, 2],
      ['zap', 0.55, 0.05, 0.05, 2], ['fizzle', 0.4, 0.08, 0.1, 2], ['boom', 0.55, 0.05, 0, 2], ['roar', 0.5, 0.04, 0, 1],
      ['inhale', 0.5, 0.03, 0, 1], ['fire', 0.5, 0.04, 0, 1], ['flap', 0.4, 0.08, 0.15, 2], ['dragonHurt', 0.5, 0.06, 0, 1],
      ['fall', 0.4, 0.06, 0, 2], ['victory', 0.6, 0, 0, 1], ['gem', 0.45, 0.03, 0.05, 3], ['potion', 0.35, 0.08, 0.1, 2],
      ['whoosh', 0.5, 0.05, 0, 2], ['wind', 0.5, 0.04, 0, 1], ['magic', 0.5, 0, 0, 2], ['throw', 0.45, 0.08, 0.1, 2],
      ['suspense', 0.55, 0, 0, 1],
    ]
    expect(AudioMix.allSoundNames).toEqual(swift.map((row) => row[0]))
    expect([...AudioMix.levels.entries()].map(([n, l]) => [n, l.volume, l.pitchJitter, l.volumeJitter, l.maxVoices])).toEqual(swift)
    expect([AudioMix.soundsFolder, AudioMix.soundsManifest]).toEqual(['sounds', 'sounds'])
  })

  test('the voice lines (spec 12.4): who, which file, how long', () => {
    expect(AudioMix.Voice.folder).toBe('voice')
    expect(AudioMix.Voice.all.map((l) => [l.speaker, l.file, l.seconds])).toEqual([
      ['elf', 'elf-hello-crystal', 10.74], ['elf', 'elf-wings-stuck', 7.76], ['elf', 'elf-words-clue', 2.85],
      ['elf', 'elf-all-words', 3.58], ['elf', 'elf-lets-go', 1.41], ['elf', 'elf-found-wings', 4.52], ['elf', 'elf-found-it', 2.95],
      ['elf', 'elf-you-did-it', 6.92], ['elf', 'elf-wings-up-tree', 6.03], ['elf', 'elf-better-hurry', 1.88],
      ['crystal', 'crystal-intro-accept', 2.77], ['crystal', 'crystal-wings-accept', 6.35], ['crystal', 'crystal-little-scary', 5.64],
      ['crystal', 'crystal-kingdom', 6.92],
    ])
    const V = AudioMix.Voice
    expect([V.helloCrystal, V.wingsStuck, V.wordsClue, V.allWords, V.letsGo, V.foundWings, V.foundIt, V.youDidIt, V.wingsUpTree,
      V.betterHurry, V.crystalAccept, V.crystalWings, V.crystalScary, V.crystalKingdom]).toEqual([...V.all])
  })

  test('the music (spec 12.3)', () => {
    const M = AudioMix.Music
    expect([M.folder, M.manifest, M.volume, M.crossfade, M.muteFade, M.duck, M.seed]).toEqual(['music', 'tracks', 0.35, 2, 0.25, 0.4, 0x5eed])
    expect(M.files).toEqual(['sunflower-valley.mp3', 'minstrel-dance.mp3', 'rejoicing.mp3', 'treasure-hunter.mp3', 'choco-birds-run.mp3',
      'superhero.mp3', 'knights-challenge.mp3', 'dragon-fight.mp3', 'dragon-fight-2.mp3'])
  })
})

describe('Controls.swift', () => {
  const A = Controls.Action
  test('the actions and the press buffers', () => {
    expect(Object.keys(A)).toEqual(['left', 'right', 'down', 'jump', 'forward', 'run', 'attack', 'capture', 'cast', 'wings', 'hurt',
      'mute', 'music', 'debug', 'help', 'ok', 'skip'])
    expect(Controls.Buffer).toEqual({ jump: 130, action: 150, wings: 150, toggle: 250 })
    expect(Controls.Button).toEqual({ jump: 0, capture: 1, cast: 2, attack: 3, wings: 4 })
  })

  test('every key (KeyboardEvent.code for each UIKeyboardHIDUsage, docs/engine/input.md)', () => {
    expect(Controls.keys.map((k) => [k.key, k.action])).toEqual([
      ['ArrowLeft', A.left], ['KeyA', A.left], ['ArrowRight', A.right], ['KeyD', A.right], ['ArrowDown', A.down], ['KeyS', A.down],
      ['Space', A.jump], ['ArrowUp', A.jump], ['KeyW', A.jump], ['KeyF', A.forward], ['KeyR', A.forward],
      ['ShiftLeft', A.run], ['ShiftRight', A.run], ['KeyJ', A.attack], ['KeyZ', A.attack], ['KeyL', A.capture],
      ['KeyK', A.cast], ['KeyX', A.cast], ['KeyE', A.wings], ['KeyC', A.wings], ['KeyH', A.hurt], ['KeyM', A.mute], ['KeyN', A.music],
      ['Backquote', A.debug], ['F3', A.debug], ['Slash', A.help], ['F1', A.help], ['Enter', A.skip], ['NumpadEnter', A.skip],
    ])
  })

  test('every gamepad button (standard mapping)', () => {
    const B = GamepadInput.GamepadButton
    expect(Controls.gamepad.map((g) => [g.button, g.action])).toEqual([
      [B.dpadLeft, A.left], [B.leftStickLeft, A.left], [B.dpadRight, A.right], [B.leftStickRight, A.right], [B.dpadDown, A.down],
      [B.leftStickDown, A.down], [B.dpadUp, A.forward], [B.leftStickUp, A.forward], [B.a, A.jump], [B.rightShoulder, A.run],
      [B.rightTrigger, A.run], [B.x, A.attack], [B.y, A.capture], [B.b, A.cast], [B.leftShoulder, A.wings], [B.options, A.debug],
      [B.menu, A.help],
    ])
  })

  test('the touch pad: the stick, its actions and every button\'s size, place, colours and icon', () => {
    const layout = Controls.touchLayout
    expect(layout.stickActions).toEqual({ left: A.left, right: A.right, down: A.down, run: A.run, up: A.forward })
    const s = layout.stick
    expect([s.zoneWidth, s.diameter, s.knobDiameter, s.reach, s.deadZone, s.runAt, s.downAt, s.upAt, s.restLeft, s.restBottom,
      s.returnTime]).toEqual([0.5, 136, 66, 64, 12, 0.55, 0.6, 0.6, 140, 140, 0.25])
    expect([layout.sentenceZoneHeight, layout.minTarget, layout.hitSlop, layout.fadeTime]).toEqual([300, 72, 16, 0.3])
    expect(layout.buttons.map((b) => [b.action, b.size, b.right, b.bottom, b.ring, b.glow, b.icon.shape, b.icon.scale, b.isVisible]))
      .toEqual([
        [A.jump, 112, 30, 30, Color.hex(0xff9fe6), Color.rgba(255, 140, 225, 0.55), Shape.arrow, 0.46, true],
        [A.capture, 84, 194, 70, Color.hex(0xffd36e), Color.rgba(255, 205, 90, 0.5), Shape.hand, 0.6, true],
        [A.cast, 76, 158, 176, Color.hex(0x9fd8ff), Color.rgba(140, 205, 255, 0.5), Shape.twinkles, 0.62, true],
        [A.attack, 84, 58, 198, Color.hex(0xc9a2ff), Color.rgba(190, 140, 255, 0.5), Shape.wand, 0.62, true],
        [A.wings, 64, 78, 330, Color.hex(0xe8b8ff), Color.rgba(225, 170, 255, 0.5), Shape.butterfly, 0.62, false],
      ])
  })
})
