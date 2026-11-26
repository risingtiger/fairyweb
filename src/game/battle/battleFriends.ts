// Port of FairyWings/Game/Battle/BattleFriends.swift
// (Its classes with methods are their own modules: `BattlePip` → battlePip.ts, `SkyFall` → skyFall.ts.)
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import * as SkyAtlas from '../clouds/skyAtlas'
import type * as SkyFrame from '../clouds/skyFrame'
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

const PUFF_GLOW = Color.rgba(255, 255, 240, 1)
const STALK = Color.rgba(220, 200, 150, 1)

/**
 * Draws a dandypuff (Levels 2 and 3's painted dandelion seed; the battle things' puff or shapes
 * without it) swaying as it floats, the seed pod at the foot of its stalk at `at` (what it carries
 * is held there). `reach` stretches its stalk: the fluff starts this far above `at` (world units;
 * null: as painted), so things hang well below it with the stalk running down behind them. Frame path.
 */
export function drawDandypuff(
  r: Quads.Quads, things: SkyAtlas.SkyAtlas | null, battle: BattleArt.BattleThings | null, atX: number, atY: number,
  scale: number, time: number, alpha = 1, reach: number | null = null,
): void {
  const sway = 0.1 * Math.sin(2.1 * time)
  const seed = things !== null ? SkyAtlas.frame(things, 'dandelion-seed') : null
  if (things !== null && seed !== null) {
    drawPaintedSeed(r, things, seed, atX, atY, scale, sway, alpha, reach)
    return
  }
  Quads.shape(r, Shape.glow, atX, atY - 330 * scale, 520 * scale, 440 * scale, PUFF_GLOW, 0.3 * alpha, Blend.additive, 0.4)
  if (battle !== null && battle.puffs.length > 0) {
    const f = battle.puffs[Math.trunc(Math.fround(time * 2.5)) % battle.puffs.length]
    CloudsArt.atlasPart(r, battle.texture, f, atX, atY, 380 * scale, null, sway, Color.WHITE, alpha)
    return
  }
  const topX = atX
  const topY = atY - 320 * scale
  Quads.shape(r, Shape.disc, (topX + atX) / 2, (topY + atY) / 2, 8 * scale, 320 * scale, STALK, alpha, Blend.alpha, 0.85)
  Quads.shape(r, Shape.glow, topX, topY, 360 * scale, 320 * scale, Color.WHITE, 0.9 * alpha, Blend.alpha, 0.8)
}

/** The painted seed in three cuts: the stalk stretched to `reach`, the pod at `at`, the fluff on top. */
function drawPaintedSeed(
  r: Quads.Quads, things: SkyAtlas.SkyAtlas, f: SkyFrame.SkyFrame, atX: number, atY: number, scale: number,
  sway: number, alpha: number, reach: number | null,
): void {
  const painted = (DandelionCut.podMiddle - DandelionCut.fluffEnd) * scale
  const fluffAt = Math.max(reach ?? painted, painted * 0.5)
  // Up the stalk (turned with the sway, about the pod).
  const upX = Math.sin(sway)
  const upY = -Math.cos(sway)
  const w = f.w * scale
  const v = f.v1 - f.v0
  const fluffK = fluffAt + (DandelionCut.fluffEnd / 2) * scale
  const fluffX = atX + upX * fluffK
  const fluffY = atY + upY * fluffK
  Quads.shape(r, Shape.glow, fluffX, fluffY, 520 * scale, 440 * scale, PUFF_GLOW, 0.3 * alpha, Blend.additive, 0.4)
  const podBelow = (DandelionCut.podMiddle - DandelionCut.podTop) * scale
  const stalk = fluffAt - podBelow
  const stalkK = podBelow + stalk / 2
  Quads.image(r, things.texture, atX + upX * stalkK, atY + upY * stalkK, w, stalk + 2,
    f.u0, f.v0 + (v * DandelionCut.fluffEnd) / f.h, f.u1, f.v0 + (v * DandelionCut.podTop) / f.h, Color.WHITE, alpha,
    Blend.alpha, sway)
  const podK = (DandelionCut.podMiddle - (DandelionCut.podTop + f.h) / 2) * scale
  Quads.image(r, things.texture, atX + upX * podK, atY + upY * podK, w, (f.h - DandelionCut.podTop) * scale,
    f.u0, f.v0 + (v * DandelionCut.podTop) / f.h, f.u1, f.v0 + (v * f.h) / f.h, Color.WHITE, alpha, Blend.alpha, sway)
  Quads.image(r, things.texture, fluffX, fluffY, w, DandelionCut.fluffEnd * scale,
    f.u0, f.v0, f.u1, f.v0 + (v * DandelionCut.fluffEnd) / f.h, Color.WHITE, alpha, Blend.alpha, sway)
}
