// Port of FairyWings/App/StoryAutopilot.swift (Autopilots)
import type * as Level from '../game/world/level'
import * as ClimbAutopilot from './climbAutopilot'
import * as CloudsAutopilot from './cloudsAutopilot'
import * as DragonsAutopilot from './dragonsAutopilot'
import * as FinaleAutopilot from './finaleAutopilot'
import * as GardenAutopilot from './gardenAutopilot'
import * as StoryAutopilot from './storyAutopilot'

/**
 * Which autopilot plays which story (by `Level.story`): "reading" → `StoryAutopilot`, "climb" →
 * `ClimbAutopilot`, "finale" → `FinaleAutopilot`, "clouds"/"castle" → `CloudsAutopilot`,
 * "dragons"/"dragonBoss" → `DragonsAutopilot`; otherwise null and the log line
 * `[autopilot] the <id> level (story "<story>") has no autopilot yet: play it by hand`.
 * A new story's script is one more case. Load time.
 */
export function make(level: Level.Level, beatPause: boolean): StoryAutopilot.LevelAutopilot | null {
  switch (level.story) {
    case 'reading':
      return StoryAutopilot.levelAutopilot(StoryAutopilot.create(beatPause))
    case 'climb':
      return ClimbAutopilot.levelAutopilot(ClimbAutopilot.create(beatPause))
    case 'finale':
      return FinaleAutopilot.levelAutopilot(FinaleAutopilot.create(beatPause))
    case 'clouds':
    case 'castle':
      return CloudsAutopilot.levelAutopilot(CloudsAutopilot.create(beatPause))
    case 'dragons':
    case 'dragonBoss':
      return DragonsAutopilot.levelAutopilot(DragonsAutopilot.create(beatPause))
    case 'garden':
      return GardenAutopilot.levelAutopilot(GardenAutopilot.create(beatPause))
    default:
      console.log(`[autopilot] the ${level.id} level (story "${level.story}") has no autopilot yet: play it by hand`)
      return null
  }
}
