// Ports of the Swift tests that drive a whole game with its real packages: LevelExitTests.swift (all
// but the island's sway, which tests/game/world/course.test.ts runs), GameAllocationTests.swift, and
// LevelSeamTests.swift's app cases. Each needs packages still being ported (the player, the elf,
// Twinkle, the wings, the effects, the stories and their harnesses), so they wait here as todos naming
// what they need. Until then, with recording stand-ins for those packages: Game's step and draw order
// and her moves' effects and sounds are checked call for call in tests/game/core/order.stubbed.ts, its
// frame path's allocation is measured in tests/game/core/allocation.stubbed.ts, and the world is
// compared with the Swift in tests/game/world/world.stubbed.ts.
import { describe, test } from 'bun:test'

const harness = 'needs the StoryHarness: quest/readingQuest, actors/player, actors/npc, actors/sidekick, prizes, fx'

describe('LevelExitTests', () => {
  test.todo(`a jump alone cannot reach it but purple wings can (needs actors/player)`)
  test.todo(`the door appears two screens ahead once the story is told (${harness})`)
  test.todo(`a catch away from the door does nothing (${harness})`)
  test.todo(`opening the door walks her through into the space between worlds (${harness})`)
  test.todo(`the elf stays behind waving (${harness})`)
})

describe('GameAllocationTests', () => {
  test.todo(`a reading frame does not allocate (${harness}, reading/*)`)
  test.todo(`a frame following the elf does not allocate (${harness})`)
  test.todo(`a frame at the door and between worlds does not allocate (${harness})`)
  test.todo('a dragon fight frame does not allocate (needs the DragonsHarness: battle/*)')
  test.todo('a final dragon frame does not allocate (needs the DragonsHarness: battle/*)')
  test.todo('a tall tree frame does not allocate (needs the ClimbHarness: climb/*, climbReading/*)')
})

describe('LevelSeamTests (the app)', () => {
  test.todo('the level launch option (needs app/launchOptions, app/gameHost)')
  test.todo('each story has its own autopilot or none (needs app/autopilots)')
  test.todo('the HUD forgets the last level (needs hud/hudModel)')
  test.todo('the scene swaps to the next level once she has floated a while (needs app/playScene and a game)')
})
