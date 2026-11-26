// Port of FairyWings/Game/Climb/PerchLook.swift
import * as PerchColor from './perchColor'
import * as PerchExtra from './perchExtra'
import * as PerchKind from './perchKind'

/**
 * Everything that makes a perch look the way it does. The reading clues name parts of it ("A Big
 * Leaf", "A Red Flower", "A Branch With A Nest"). A Swift value type: copy it field by field, never
 * share one record where Swift made a copy (the layout's and the reading's constants are shared and
 * read only).
 */
export type PerchLook = {
  kind: PerchKind.PerchKind
  color: PerchColor.PerchColor
  /** Drawn (and walkable) 1.3 × bigger. */
  big: boolean
  extra: PerchExtra.PerchExtra
}

/** A look; `color` null takes the kind's first colour (`PerchColor.choices(kind)[0]`). Load time. */
export function create(
  kind: PerchKind.PerchKind,
  color: PerchColor.PerchColor | null = null,
  big = false,
  extra: PerchExtra.PerchExtra = 'none',
): PerchLook {
  return { kind, color: color ?? PerchColor.choices(kind)[0], big, extra }
}

/** True if the art exists for this look (its colour and extra suit its kind). */
export function isValid(look: PerchLook): boolean {
  return PerchColor.choices(look.kind).includes(look.color) && PerchExtra.fits(look.extra, look.kind)
}

/** How many parts differ from `other` (kind, colour, size, extra). */
export function differences(look: PerchLook, other: PerchLook): number {
  return (look.kind !== other.kind ? 1 : 0) + (look.color !== other.color ? 1 : 0) + (look.big !== other.big ? 1 : 0)
    + (look.extra !== other.extra ? 1 : 0)
}

/** "big red flower with a bug", for the grown-up's hint and for logs (load time only). */
export function name(look: PerchLook): string {
  let s = (look.big ? 'big ' : '') + (look.kind === 'branch' || look.kind === 'puff' ? '' : PerchColor.word(look.color) + ' ')
    + PerchKind.word(look.kind)
  if (look.extra !== 'none') s += ' with a ' + PerchExtra.word(look.extra)
  return s
}

/** Swift's synthesised `==` (`Hashable`): every field. */
export function equals(a: PerchLook, b: PerchLook): boolean {
  return a.kind === b.kind && a.color === b.color && a.big === b.big && a.extra === b.extra
}
