// Port of FairyWings/Engine/Core/Math.swift (Span)

/** A horizontal stretch, world units. */
export type Span = { left: number; right: number }

export function create(left: number, right: number): Span {
  return { left, right }
}

export function width(s: Span): number {
  return s.right - s.left
}

export function middle(s: Span): number {
  return (s.left + s.right) * 0.5
}

/** True when x is inside; the edges themselves don't count. */
export function containsStrictly(s: Span, x: number): boolean {
  return x > s.left && x < s.right
}
