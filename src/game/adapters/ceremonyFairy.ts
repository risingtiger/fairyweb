// Port of CeremonyFairy in FairyWings/Game/Adapters/CeremonyAdapters.swift
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as Player from '../actors/player'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import { notPorted } from '../notPorted'

/**
 * The fairy as the ceremony sees her. (A wrapper rather than the player itself because
 * `Player.backSocket` is sheet pixels and the ceremony's `backSocket` is world units.)
 */
export type CeremonyFairy = {
  readonly player: Player.Player
}

export function create(player: Player.Player): CeremonyFairy {
  void player
  return notPorted('CeremonyFairy.init')
}

export function x(fairy: CeremonyFairy): number {
  void fairy
  return notPorted('CeremonyFairy.x')
}

export function y(fairy: CeremonyFairy): number {
  void fairy
  return notPorted('CeremonyFairy.y')
}

export function facing(fairy: CeremonyFairy): number {
  void fairy
  return notPorted('CeremonyFairy.facing')
}

export function grounded(fairy: CeremonyFairy): boolean {
  void fairy
  return notPorted('CeremonyFairy.grounded')
}

/** Her back socket in the world for the frame she shows (on the sim state, no squash), into `out`. Frame path. */
export function backSocket(fairy: CeremonyFairy, out: Vec2): Vec2 {
  void [fairy, out]
  return notPorted('CeremonyFairy.backSocket')
}

export function levitate(fairy: CeremonyFairy, toY: number, x: number | null): void {
  void [fairy, toY, x]
  return notPorted('CeremonyFairy.levitate')
}

export function release(fairy: CeremonyFairy): void {
  void fairy
  return notPorted('CeremonyFairy.release')
}

/** The fairy as the ceremony's `CeremonyPlayer` (the conformance). Load time. */
export function ceremonyPlayer(fairy: CeremonyFairy): SpectacleProtocols.CeremonyPlayer {
  void fairy
  return notPorted('CeremonyFairy.ceremonyPlayer')
}
