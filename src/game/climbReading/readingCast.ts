// Port of FairyWings/Game/ClimbReading/ClueProtocols.swift (ReadingCast)
// SKELETON: signatures only
import type * as Player from '../actors/player'
import type * as Sidekick from '../actors/sidekick'
import type * as AudioMix from '../config/audioMix'
import type * as Effects from '../fx/effects'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import { notPorted } from '../notPorted'

/**
 * The people and things a reading stop directs (every level's reading uses it: `ReadingTurn`, the
 * meadow, the clouds, the dragons). The game makes them; the reading only scripts them (it never
 * moves her: holding her still is the stage's job).
 */
export type ReadingCast = {
  /** Crystal: she points her wand at the lit letter and the wand stream flows from its tip. */
  readonly player: Player.Player
  /** Twinkle: tosses the sentence, reacts, and the earned stars swirl round her. */
  readonly star: Sidekick.Sidekick
  /** The world's effects (the toss, the star gifts, the orb's sparkles, the confirmation). */
  readonly effects: Effects.Effects
  /** Sound effects by name (null: silent). */
  readonly sound: SpectacleProtocols.SoundPlayer | null
}

/** Load time. */
export function create(
  _player: Player.Player,
  _star: Sidekick.Sidekick,
  _effects: Effects.Effects,
  _sound: SpectacleProtocols.SoundPlayer | null,
): ReadingCast {
  return notPorted('ReadingCast.create')
}

/** Plays a sound effect (nothing when there is no sound). Event time. */
export function play(_cast: ReadingCast, _name: AudioMix.SoundName, _volume = 1, _rate = 1): void {
  return notPorted('ReadingCast.play')
}
