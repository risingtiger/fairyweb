// Port of PlayerState in FairyWings/Game/Actors/Player.swift
// SKELETON: signatures only
import { notPorted } from '../notPorted'

/** What she's doing (spec 4.3). The string is for the stats overlay (Swift's raw value). */
export type PlayerState =
  | 'idle' | 'walk' | 'run' | 'crouch' | 'jump' | 'fall' | 'fly' | 'land' | 'hurt' | 'point' | 'attack' | 'capture'
  | 'cast'

/** The one-shot moves (wand wave, catch, spell). */
export function isMove(state: PlayerState): boolean {
  void state
  return notPorted('PlayerState.isMove')
}
