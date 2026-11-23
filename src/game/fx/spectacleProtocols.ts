// Port of FairyWings/Game/FX/SpectacleProtocols.swift
// SKELETON: signatures only

// The few things the spectacle (clue things, effects, party, wing ceremony) needs from objects
// other packages own: the player, her wings, the wing charm, the star orbs, Twinkle and the sound
// bank. They are tiny on purpose. The integration package (`game/adapters/ceremonyAdapters.ts`)
// builds these records from the real objects, so nothing here depends on their code.
//
// Each protocol is a record of functions (docs/PORTING.md §3); a protocol property is a function
// of no arguments, a settable one has a `setX` beside it.

import type { Vec2 } from '../../engine/core/math'
import { notPorted } from '../notPorted'

/** The fairy, as the wing ceremony sees her. */
export type CeremonyPlayer = {
  /** Her feet, world units (y down, ground at 0). */
  x: () => number
  y: () => number
  /** +1 facing right, −1 facing left. */
  facing: () => number
  /** Standing on the ground or a platform. */
  grounded: () => boolean
  /** Her back socket (where wings attach) in world units for the frame she shows now (spec 3.2:
   *  e.g. idle (−23, −157) sheet pixels × 1.1, mirrored by facing), into `out`. Frame path. */
  backSocket: (out: Vec2) => Vec2
  /** Cutscene control (spec 4.8): float her feet toward `toY` (0.45 s damped); with `x` null she
   *  drifts to a stop horizontally. Calling it again while levitating just changes the target. */
  levitate: (toY: number, x: number | null) => void
  /** Hands control back (spec 4.8): if in the air she falls from there. */
  release: () => void
}

/** The wings she wears (spec 10.10), as the ceremony drives them. */
export type CeremonyWings = {
  /** Celebrating: the fast, joyful flutter (7.5 Hz, depth 0.5) and the stronger sheen (glee). */
  celebrate: (on: boolean) => void
  /** White-hot flash on the wings, 0...1. The ceremony sets it to 1 at contact; the wings are
   *  expected to fade it themselves (the ceremony's own screen flash fades at 1.4 per second). */
  flash: () => number
  setFlash: (value: number) => void
}

/** The wing charm being given in the ceremony (spec 10.11). */
export type CeremonyCharm = {
  /** Its centre x, world units. */
  x: () => number
  /** Its drawn and tested centre y (base y plus the bob), world units. */
  currentY: () => number
  /** 0...1: how awake it is (bigger, faster flapping, more sparkles). The ceremony raises it to 1
   *  over 0.7 s while awakening. */
  excitement: () => number
  setExcitement: (value: number) => void
  /** Start the "summoned" glide to her chest (spec 10.11: a wide lazy sway that narrows). */
  summon: (player: CeremonyPlayer) => void
  /** True when it touches her (spec 10.11's touch test, while summoned). */
  touchingPlayer: () => boolean
}

/** The earned star orbs swirling round Twinkle (spec 10.8). */
export type CeremonyOrbs = {
  /** Swirl round (x, y) instead of Twinkle, at `radius` (typical 120) and `spin` (1 = normal).
   *  Called every step while the escort lasts. */
  escort: (x: number, y: number, radius: number, spin: number) => void
  /** Back to swirling round Twinkle. */
  clearEscort: () => void
  /** Throw every orb outward from (x, y) at 0.6 to 1 × speed. */
  fling: (x: number, y: number, speed: number) => void
}

/** Twinkle's expressions that the spectacle asks for (spec 5.2 "Reactions used"). */
export type ReactionKind = 'twinkle' | 'happy' | 'cheer' | 'spin' | 'curious' | 'ouch'

/** Something that reacts with an expression for a while: Twinkle. */
export type Reactor = {
  /** Show `kind` for `seconds`; if `next` is given, show it for `nextSeconds` afterwards (spec 5.2:
   *  a reaction can queue one follow-up, e.g. spin 1.2 then cheer 1.6). */
  react: (kind: ReactionKind, seconds: number, next: ReactionKind | null, nextSeconds: number) => void
}

/** A reaction with no follow-up (the Swift protocol extension's `react(_:_:)`). */
export function react(_reactor: Reactor, _kind: ReactionKind, _seconds: number): void {
  return notPorted('Reactor.react')
}

/** Fire-and-forget sound playback by spec 12.2 name ("wings", "star", "stomp", …). The integration
 *  package adapts the sound bank to it (unknown names are ignored there, as the Swift adapter
 *  does, so the name is a plain string here as in the Swift protocol). */
export type SoundPlayer = {
  /** Plays a random take of `name` at `volume` (× its base) and `rate` (pitch). */
  play: (name: string, volume: number, rate: number) => void
}
