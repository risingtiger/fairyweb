// Port of Autopilots in FairyWings/App/StoryAutopilot.swift
// SKELETON: signatures only
import { notPorted } from '../game/notPorted'
import type * as Level from '../game/world/level'
import type * as StoryAutopilot from './storyAutopilot'

/**
 * Which autopilot plays which story (by `Level.story`): "reading" → `StoryAutopilot`, "climb" →
 * `ClimbAutopilot`, "finale" → `FinaleAutopilot`, "clouds"/"castle" → `CloudsAutopilot`,
 * "dragons"/"dragonBoss" → `DragonsAutopilot`; otherwise null and the log line
 * `[autopilot] the <id> level (story "<story>") has no autopilot yet: play it by hand`.
 * A new story's script is one more case. Load time.
 */
export function make(level: Level.Level, beatPause: boolean): StoryAutopilot.LevelAutopilot | null {
  void [level, beatPause]
  return notPorted('Autopilots.make')
}
