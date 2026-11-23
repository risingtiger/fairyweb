// Port of FairyWings/Game/Battle/BattleTalk.swift (WandTier)
// SKELETON: signatures only
import * as Color from '../../engine/render/color'
import { notPorted } from '../notPorted'

/**
 * Crystal's wands (docs/level4/DESIGN.md §5): she starts with her own plain one (tier 0) and gets
 * the next after each dragon, each a new colour and a little fancier. The six new ones are painted
 * as `wand-1` … `wand-6` in the battle things atlas; until then (and her own, always) they're
 * drawn from shapes in their colours. Constants: never edit one.
 */
export type WandTier = {
  /** Its stick and its topper's colours. */
  readonly stick: Color.Color
  readonly topper: Color.Color
  /** The magic's accent (the zap's sparkles, the glow round the topper). */
  readonly glow: Color.Color
  /** The topper's shape (the star grows a point or two each time). */
  readonly points: number
}

/** How many there are: her own, then one after each dragon. */
export const count = 7

export const all: readonly WandTier[] = [
  { stick: Color.rgb(230, 230, 236), topper: Color.rgb(255, 236, 160), glow: Color.rgb(220, 160, 255), points: 5 },
  { stick: Color.rgb(236, 226, 240), topper: Color.rgb(255, 120, 200), glow: Color.rgb(255, 150, 220), points: 5 },
  { stick: Color.rgb(180, 150, 230), topper: Color.rgb(196, 140, 255), glow: Color.rgb(200, 160, 255), points: 5 },
  { stick: Color.rgb(170, 220, 250), topper: Color.rgb(110, 196, 255), glow: Color.rgb(140, 220, 255), points: 6 },
  { stick: Color.rgb(120, 200, 140), topper: Color.rgb(90, 230, 140), glow: Color.rgb(140, 255, 170), points: 6 },
  { stick: Color.rgb(250, 220, 120), topper: Color.rgb(255, 200, 60), glow: Color.rgb(255, 230, 120), points: 8 },
  { stick: Color.rgb(255, 240, 250), topper: Color.rgb(255, 255, 255), glow: Color.rgb(255, 255, 255), points: 8 },
]

/** Tier `i` (clamped). Frame path (returns a shared constant). */
export function at(_i: number): WandTier {
  return notPorted('WandTier.at')
}
