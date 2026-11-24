// Port of FairyWings/Game/Adapters/CeremonyAdapters.swift (TwinkleReactor)
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'

/**
 * Twinkle as the ceremony (and the rest of the spectacle) asks for reactions. (A wrapper rather
 * than an overload on `Sidekick.react`, which takes `StarFace`s.)
 */
export type TwinkleReactor = {
  readonly star: Sidekick.Sidekick
}

export function create(star: Sidekick.Sidekick): TwinkleReactor {
  return { star }
}

/** Shows `kind` for `seconds`, then `next` (null: none) for `nextSeconds`. */
export function react(
  reactor: TwinkleReactor, kind: SpectacleProtocols.ReactionKind, seconds: number,
  next: SpectacleProtocols.ReactionKind | null, nextSeconds: number,
): void {
  Sidekick.react(reactor.star, face(kind), seconds, next === null ? null : face(next), nextSeconds)
}

/** Twinkle's face (`StarFace.StarFace`). */
type Face = StarFace.StarFace

/** The sheet expression for a reaction. */
export function face(kind: SpectacleProtocols.ReactionKind): Face {
  switch (kind) {
    case 'twinkle': return StarFace.StarFace.twinkle
    case 'happy': return StarFace.StarFace.happy
    case 'cheer': return StarFace.StarFace.cheer
    case 'spin': return StarFace.StarFace.spin
    case 'curious': return StarFace.StarFace.curious
    case 'ouch': return StarFace.StarFace.ouch
  }
}

/** Twinkle as the spectacle's `Reactor` (the conformance). Load time. */
export function reactor(twinkle: TwinkleReactor): SpectacleProtocols.Reactor {
  return { react: (kind, seconds, next, nextSeconds) => react(twinkle, kind, seconds, next, nextSeconds) }
}
