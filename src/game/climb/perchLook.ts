// Port of FairyWings/Game/Climb/PerchLook.swift
// SKELETON: signatures only
import type * as PerchColor from './perchColor'
import type * as PerchExtra from './perchExtra'
import type * as PerchKind from './perchKind'
import { notPorted } from '../notPorted'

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
  _kind: PerchKind.PerchKind,
  _color: PerchColor.PerchColor | null = null,
  _big = false,
  _extra: PerchExtra.PerchExtra = 'none',
): PerchLook {
  return notPorted('PerchLook.create')
}

/** True if the art exists for this look (its colour and extra suit its kind). */
export function isValid(_look: PerchLook): boolean {
  return notPorted('PerchLook.isValid')
}

/** How many parts differ from `other` (kind, colour, size, extra). */
export function differences(_look: PerchLook, _other: PerchLook): number {
  return notPorted('PerchLook.differences')
}

/** "big red flower with a bug", for the grown-up's hint and for logs (load time only). */
export function name(_look: PerchLook): string {
  return notPorted('PerchLook.name')
}
