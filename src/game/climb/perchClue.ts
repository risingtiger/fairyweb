// Port of FairyWings/Game/Climb/Perch+Clue.swift
import type * as ClueProtocols from '../climbReading/clueProtocols'
import * as Perch from './perch'

/**
 * A perch is what a reading clue points at: the color orb hovers over it, the confirmation pulse
 * washes its `glow`, and the challenge hears when she lands on it (DESIGN §6.3). Swift's
 * `extension Perch: ClueCandidate {}`: the record of functions bound to `perch` (`look`,
 * `surfaceX`, `surfaceY`, `arrived`, `gone`, `glow` / `setGlow` on `perch.glow`). `Perch.create`
 * calls it once and keeps the result in `perch.clue`; nobody else should (identity matters).
 * Event time: it makes closures.
 */
export function clueCandidate(perch: Perch.Perch): ClueProtocols.ClueCandidate {
  return {
    look: () => perch.look,
    surfaceX: () => Perch.surfaceX(perch),
    surfaceY: () => perch.surfaceY,
    arrived: () => Perch.arrived(perch),
    gone: () => Perch.gone(perch),
    glow: () => perch.glow,
    setGlow: (glow) => { perch.glow = glow },
  }
}
