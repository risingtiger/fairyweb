// Port of FairyWings/Game/Adapters/CeremonyAdapters.swift (CeremonyFairy)
import type { Vec2 } from '../../engine/core/math'
import * as Player from '../actors/player'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'

/**
 * The fairy as the ceremony sees her. (A wrapper rather than the player itself because
 * `Player.backSocket` is sheet pixels and the ceremony's `backSocket` is world units.)
 */
export type CeremonyFairy = {
  readonly player: Player.Player
}

export function create(player: Player.Player): CeremonyFairy {
  return { player }
}

export function x(fairy: CeremonyFairy): number {
  return fairy.player.x
}

export function y(fairy: CeremonyFairy): number {
  return fairy.player.y
}

export function facing(fairy: CeremonyFairy): number {
  return fairy.player.facing
}

export function grounded(fairy: CeremonyFairy): boolean {
  return fairy.player.grounded
}

/** Her back socket in the world for the frame she shows (on the sim state, no squash), into `out`. Frame path. */
export function backSocket(fairy: CeremonyFairy, out: Vec2): Vec2 {
  return Player.backPoint(fairy.player, out)
}

export function levitate(fairy: CeremonyFairy, toY: number, x: number | null): void {
  Player.levitate(fairy.player, toY, x)
}

export function release(fairy: CeremonyFairy): void {
  Player.release(fairy.player)
}

/** The fairy as the ceremony's `CeremonyPlayer` (the conformance). Load time. */
export function ceremonyPlayer(fairy: CeremonyFairy): SpectacleProtocols.CeremonyPlayer {
  return {
    x: () => x(fairy),
    y: () => y(fairy),
    facing: () => facing(fairy),
    grounded: () => grounded(fairy),
    backSocket: (out) => backSocket(fairy, out),
    levitate: (toY, toX) => levitate(fairy, toY, toX),
    release: () => release(fairy),
  }
}
