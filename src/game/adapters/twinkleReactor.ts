// Port of TwinkleReactor in FairyWings/Game/Adapters/CeremonyAdapters.swift
// SKELETON: signatures only
import type * as Sidekick from '../actors/sidekick'
import type * as StarFace from '../actors/starFace'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import { notPorted } from '../notPorted'

/**
 * Twinkle as the ceremony (and the rest of the spectacle) asks for reactions. (A wrapper rather
 * than an overload on `Sidekick.react`, which takes `StarFace`s.)
 */
export type TwinkleReactor = {
  readonly star: Sidekick.Sidekick
}

export function create(star: Sidekick.Sidekick): TwinkleReactor {
  void star
  return notPorted('TwinkleReactor.init')
}

/** Shows `kind` for `seconds`, then `next` (null: none) for `nextSeconds`. */
export function react(
  reactor: TwinkleReactor, kind: SpectacleProtocols.ReactionKind, seconds: number,
  next: SpectacleProtocols.ReactionKind | null, nextSeconds: number,
): void {
  void [reactor, kind, seconds, next, nextSeconds]
  return notPorted('TwinkleReactor.react')
}

/** The sheet expression for a reaction. */
export function face(kind: SpectacleProtocols.ReactionKind): StarFace.StarFace {
  void kind
  return notPorted('TwinkleReactor.face')
}

/** Twinkle as the spectacle's `Reactor` (the conformance). Load time. */
export function reactor(twinkle: TwinkleReactor): SpectacleProtocols.Reactor {
  void twinkle
  return notPorted('TwinkleReactor.reactor')
}
