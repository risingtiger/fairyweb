// Port of FairyWings/HUD/HudShapes.swift
// NOTE: `HudStarShape` (a five-pointed star) is not ported: the star row draws it only when the
// painted `sprites/hud/star.png` is missing, and that picture ships (docs/ARCHITECTURE.md "Not
// ported": placeholder painters for art that now exists).

/**
 * A pair of fairy wings (a big upper wing and a smaller lower one each side, sweeping out from the
 * middle) filling a `width` × `height` box, as an SVG path for the wing badge. Swift `HudWingGlyph`.
 */
export function wingGlyph(width: number, height: number): string {
  let d = ''
  for (const side of [-1, 1]) {
    // x is a fraction of the width out from the middle, y a fraction of the height down.
    const p = (x: number, y: number): string => `${round(width / 2 + side * x * width)} ${round(y * height)}`
    // Upper wing: from the body up and out to a rounded tip, then back under itself.
    d += `M${p(0.03, 0.55)} C${p(0.04, 0.18)} ${p(0.3, -0.04)} ${p(0.48, 0.04)} C${p(0.6, 0.18)} ${p(0.38, 0.5)} ${p(0.03, 0.55)} Z `
    // Lower wing: a smaller lobe sweeping down and out.
    d += `M${p(0.04, 0.6)} C${p(0.22, 0.56)} ${p(0.44, 0.74)} ${p(0.36, 0.96)} C${p(0.26, 1.06)} ${p(0.06, 0.86)} ${p(0.04, 0.6)} Z `
  }
  return d.trim()
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000
}

/** `HudWingGlyph().fill(.white).frame(width:height:)`: the glyph as an inline SVG in a span. */
export function wingGlyphElement(width: number, height: number, className: string): HTMLSpanElement {
  const span = document.createElement('span')
  span.className = className
  span.setAttribute('aria-hidden', 'true')
  span.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" overflow="visible">`
    + `<path fill="currentColor" d="${wingGlyph(width, height)}"/></svg>`
  return span
}
