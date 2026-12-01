// Port of FairyWings/Game/World/LevelRegistry.swift
import * as Clouds from './clouds'
import * as Dragons from './dragons'
import * as Garden from './garden'
import type * as Level from './level'
import * as Meadow from './meadow'
import * as Tree from './tree'
import * as TreeFoot from './treeFoot'

// Every level in play order. The app starts with `first()` (or the `?level=<id>` launch option)
// and, once she has floated between worlds at the end of one, moves on to `next(level)`.

/**
 * All levels, first to last: the meadow (they walk off into the tall tree), then the tall
 * tree, then back at the foot of the tree for its finale (the tree's door leads there), then
 * across the clouds (the finale fades into it), then Twinkle's castle (the clouds fade into it),
 * then the dragon fights (the castle's charge fades into them). Made on first use, like the
 * levels it lists (Swift's lazy `static let`). (Ported: level data.)
 */
export function all(): readonly Level.Level[] {
  if (allMade === null) {
    allMade = [
      Meadow.meadow(), Tree.tree(), TreeFoot.treeFoot(), Clouds.clouds(), Clouds.castle(), Dragons.dragons(),
      Garden.garden(),
    ]
  }
  return allMade
}

let allMade: readonly Level.Level[] | null = null

/**
 * Places a grown-up can jump to that aren't levels of their own in play order (the last level's
 * story carries on into them). `next` doesn't know them. Made on first use. (Ported: level data.)
 */
export function shortcuts(): readonly Level.Level[] {
  if (shortcutsMade === null) shortcutsMade = [Dragons.dragonBoss()]
  return shortcutsMade
}

let shortcutsMade: readonly Level.Level[] | null = null

/** What the grown-ups panel calls a level ("Level 1: The meadow" …; its id for an unknown one). */
export function title(level: Level.Level): string {
  switch (level.id) {
    case 'meadow': return 'Level 1: The meadow'
    case 'tree': return 'Level 2: The tall tree'
    case 'treeFoot': return 'Level 2: Pip gets his wings'
    case 'clouds': return 'Level 3: Across the clouds'
    case 'castle': return "Level 4: Twinkle's castle"
    case 'dragons': return 'Level 4: The dragon fights'
    case 'dragonBoss': return 'Level 4: The final dragon'
    case 'garden': return 'Level 5: The castle gardens'
    default: return level.id
  }
}

/** Where the game starts. */
export function first(): Level.Level {
  return all()[0]!
}

/** The level after `level`, or null when it's the last one. Swift `next(after:)`. */
export function next(level: Level.Level): Level.Level | null {
  return nextIn(level, all())
}

/**
 * The level after `level` in `levels` (play order), or null when it's the last one or isn't
 * there at all. Swift `next(after:in:)`.
 */
export function nextIn(level: Level.Level, levels: readonly Level.Level[]): Level.Level | null {
  const i = levels.findIndex((l) => l.id === level.id)
  if (i < 0 || i + 1 >= levels.length) return null
  return levels[i + 1]!
}

/** A level by id (in `all` or `shortcuts`), or null. */
export function level(id: string): Level.Level | null {
  return [...all(), ...shortcuts()].find((l) => l.id === id) ?? null
}
