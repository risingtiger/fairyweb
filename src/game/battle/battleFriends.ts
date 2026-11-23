// Port of FairyWings/Game/Battle/BattleFriends.swift
// SKELETON: signatures only
// (Its classes with methods are their own modules: `BattlePip` → battlePip.ts, `SkyFall` → skyFall.ts.)
import type * as Quads from '../../engine/render/quads'
import type * as SkyAtlas from '../clouds/skyAtlas'
import { notPorted } from '../notPorted'
import type * as BattleArt from './battleArt'

/** The painted dandelion seed (`dandelion-seed` in the sky things, Levels 2 and 3's) cut in three
 *  so its stalk can be drawn any length: atlas rows from the frame's top. */
export const DandelionCut = {
  /** The fluff ends (and the bare stalk begins) on this row; the seed pod at its foot starts on
   *  this one; the pod's middle (where it's held) is on this one. */
  fluffEnd: 240,
  podTop: 500,
  podMiddle: 563,
} as const

/**
 * Draws a dandypuff (Levels 2 and 3's painted dandelion seed; the battle things' puff or shapes
 * without it) swaying as it floats, the seed pod at the foot of its stalk at `at` (what it carries
 * is held there). `reach` stretches its stalk: the fluff starts this far above `at` (world units;
 * null: as painted), so things hang well below it with the stalk running down behind them. Frame path.
 */
export function drawDandypuff(
  _r: Quads.Quads, _things: SkyAtlas.SkyAtlas | null, _battle: BattleArt.BattleThings | null, _atX: number, _atY: number,
  _scale: number, _time: number, _alpha = 1, _reach: number | null = null,
): void {
  return notPorted('drawDandypuff')
}
