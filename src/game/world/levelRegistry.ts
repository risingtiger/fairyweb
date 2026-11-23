// Port of FairyWings/Game/World/LevelRegistry.swift
// SKELETON: signatures only (the two lists are ported in full)
import { notPorted } from '../notPorted'
import { castle, clouds } from './clouds'
import { dragonBoss, dragons } from './dragons'
import type * as Level from './level'
import { meadow } from './meadow'
import { tree } from './tree'
import { treeFoot } from './treeFoot'

// Every level in play order. The app starts with `first()` (or the `?level=<id>` launch option)
// and, once she has floated between worlds at the end of one, moves on to `next(level)`.

/**
 * All levels, first to last: the meadow (they walk off into the tall tree), then the tall
 * tree, then back at the foot of the tree for its finale (the tree's door leads there), then
 * across the clouds (the finale fades into it), then Twinkle's castle (the clouds fade into it),
 * then the dragon fights (the castle's charge fades into them).
 */
export const all: readonly Level.Level[] = [meadow, tree, treeFoot, clouds, castle, dragons]

/**
 * Places a grown-up can jump to that aren't levels of their own in play order (the last level's
 * story carries on into them). `next` doesn't know them.
 */
export const shortcuts: readonly Level.Level[] = [dragonBoss]

/** What the grown-ups panel calls a level ("Level 1: The meadow" …; its id for an unknown one). */
export function title(level: Level.Level): string {
  void level
  return notPorted('LevelRegistry.title')
}

/** Where the game starts. */
export function first(): Level.Level {
  return notPorted('LevelRegistry.first')
}

/** The level after `level`, or null when it's the last one. Swift `next(after:)`. */
export function next(level: Level.Level): Level.Level | null {
  void level
  return notPorted('LevelRegistry.next')
}

/**
 * The level after `level` in `levels` (play order), or null when it's the last one or isn't
 * there at all. Swift `next(after:in:)`.
 */
export function nextIn(level: Level.Level, levels: readonly Level.Level[]): Level.Level | null {
  void [level, levels]
  return notPorted('LevelRegistry.nextIn')
}

/** A level by id (in `all` or `shortcuts`), or null. */
export function level(id: string): Level.Level | null {
  void id
  return notPorted('LevelRegistry.level')
}
