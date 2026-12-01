// Level 5 (The Castle Gardens): course, reading harvest, dialogue/TTS wiring, rainbow finale,
// and end-to-end autopilot playthrough.
import { describe, expect, test } from 'bun:test'
import * as AudioMixer from '../../../src/engine/audio/audioMixer'
import * as SpeechVoice from '../../../src/engine/audio/speechVoice'
import * as VoiceQueue from '../../../src/engine/audio/voiceQueue'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Pointer from '../../../src/engine/input/pointer'
import * as Quads from '../../../src/engine/render/quads'
import * as Autopilots from '../../../src/app/autopilots'
import * as Assets from '../../../src/game/assets'
import * as Controls from '../../../src/game/config/controls'
import * as Game from '../../../src/game/game'
import * as GameAudio from '../../../src/game/gameAudio'
import * as GardenCamera from '../../../src/game/garden/gardenCamera'
import * as GardenCourse from '../../../src/game/garden/gardenCourse'
import * as GardenStory from '../../../src/game/garden/gardenStory'
import * as GardenTalk from '../../../src/game/garden/gardenTalk'
import * as Dragons from '../../../src/game/world/dragons'
import * as Garden from '../../../src/game/world/garden'
import * as LevelRegistry from '../../../src/game/world/levelRegistry'
import * as HudModel from '../../../src/hud/hudModel'

const dt = GameLoop.dt

function makeGardenGame(): { game: Game.Game; story: GardenStory.GardenStory; hud: HudModel.HudModel } {
  const hud = HudModel.create()
  const game = Game.create(Garden.garden(), Assets.headless(), hud)
  const story = GardenStory.fromStory(game.story)
  if (story === null) throw new Error('expected GardenStory')
  return { game, story, hud }
}

describe('Level 5: The Castle Gardens', () => {
  test('level data, registry order after Level 4, and TTS voice registrations', () => {
    const level = Garden.garden()
    expect(level.id).toBe('garden')
    expect(level.story).toBe('garden')
    expect(level.hasElf).toBe(true)
    expect(level.startWings).toEqual(['purple', 'rainbow'])
    expect(level.flight?.duration).toBeNull()
    expect(level.layers.map((l) => l.image)).toEqual([
      'garden-sky', 'garden-spires', 'garden-castle', 'garden-hedges', 'garden-ground',
    ])
    expect(level.layers.filter((l) => l.isGround).length).toBe(1)
    expect(level.layers[4]!.isGround).toBe(true)
    expect(level.layers[4]!.factorX).toBe(1)
    // Gentle non-ground parallax factors so the castle feels distant and calm.
    for (const layer of level.layers.slice(0, 4)) expect(layer.factorX).toBeLessThanOrEqual(0.35)
    expect(LevelRegistry.next(Dragons.dragons())?.id).toBe('garden')
    expect(LevelRegistry.title(level)).toBe('Level 5: The castle gardens')

    // All 21 Level 5 voice lines have recorded MP3s in public/assets/voice/ and TTS registrations.
    expect(GardenTalk.all.length).toBe(21)
    const voice = VoiceQueue.create(AudioMixer.create())
    GameAudio.installGardenSpeech(voice)
    expect(voice.speech).not.toBeNull()
    for (const line of GardenTalk.all) {
      expect(SpeechVoice.hasScript(voice.speech!, line.file), line.file).toBe(true)
      expect(Bun.file(`public/assets/voice/${line.file}.mp3`).size, line.file).toBeGreaterThan(1000)
    }
  })

  test('course has floating platforms and 10 carrot patches across ground, floating, and golden tiers', () => {
    const course = GardenCourse.create()
    expect(course.platforms.length).toBe(8)
    expect(course.patches.length).toBe(10)
    expect(course.patches.filter((p) => p.tier === 'ground').length).toBe(4)
    expect(course.patches.filter((p) => p.tier === 'floating').length).toBe(3)
    expect(course.patches.filter((p) => p.tier === 'golden').length).toBe(3)
    expect(course.totalCarrots).toBe(29)

    const { game } = makeGardenGame()
    expect(game.terrain.platforms.length).toBe(course.platforms.length)
  })

  test('turning around in place does not shift camera or parallax, and double-tap jump flies indefinitely', () => {
    // 1. Turning left/right in place (vx = 0) produces zero camera movement.
    const cam = GardenCamera.create(1200, -335, -780)
    const before = { x: 0, y: 0 }
    const after = { x: 0, y: 0 }
    GardenCamera.centre(cam, before)
    const target = { x: 1200, y: 0, vx: 0, facing: -1, frozen: false, flying: false, ceremonyY: null }
    for (let i = 0; i < 120; i++) GardenCamera.update(cam, dt, target)
    target.facing = 1
    for (let i = 0; i < 120; i++) GardenCamera.update(cam, dt, target)
    GardenCamera.centre(cam, after)
    expect(after.x).toBeCloseTo(before.x, 5)
    expect(after.y).toBeCloseTo(before.y, 5)

    // 2. Double-tap jump and hold lets Crystal take off and fly indefinitely (> 5 seconds).
    const { game, story } = makeGardenGame()
    const input = InputState.create(Controls.ACTION_COUNT)
    let now = 0
    // Fast-forward through fadeIn + intro into explore.
    for (let i = 0; i < 6000 && story.phase !== 'explore'; i++) {
      if (GardenStory.talking(story)) GardenStory.skipTalk(story)
      Game.step(game, dt, now, input, null)
      now += dt
    }
    expect(story.phase).toBe('explore')
    expect(game.player.grounded).toBe(true)

    // First tap: jump off the ground.
    InputState.set(input, Controls.Action.jump, true, InputState.InputSource.keyboard, 1, now)
    for (let i = 0; i < 12; i++) {
      Game.step(game, dt, now, input, null)
      now += dt
    }
    expect(game.player.grounded).toBe(false)
    // Brief release in mid-air.
    InputState.set(input, Controls.Action.jump, false, InputState.InputSource.keyboard, 0, now)
    for (let i = 0; i < 6; i++) {
      Game.step(game, dt, now, input, null)
      now += dt
    }
    // Second tap & hold: triggers infinite flying!
    InputState.set(input, Controls.Action.jump, true, InputState.InputSource.keyboard, 1, now)
    for (let i = 0; i < 660; i++) { // 5.5 seconds of continuous flight
      Game.step(game, dt, now, input, null)
      now += dt
    }
    expect(game.player.flying).toBe(true)
    expect(game.player.flightLeft).toBe(Infinity)
    expect(game.player.y).toBeLessThan(-500)
  })

  test('skipToFinale runs the full Unicorn Rainbow Thank-You Show cleanly and draws without throwing', () => {
    const { game, story, hud } = makeGardenGame()
    const input = InputState.create(Controls.ACTION_COUNT)
    const quads = Quads.create(null)

    GardenStory.skipToFinale(story)
    expect(story.phase).toBe('finale')
    expect(story.finale.stage).toBe('arrive')

    let now = 0
    const seenStages = new Set<string>()
    for (let i = 0; i < 6000 && story.phase !== 'done'; i++) {
      seenStages.add(story.finale.stage)
      if (GardenStory.talking(story) && story.phaseTime > 0.25) GardenStory.skipTalk(story)
      Game.step(game, dt, now, input, null)
      if (i % 60 === 0) {
        Quads.beginFrame(quads)
        Game.render(game, quads, 0.5)
      }
      now += dt
    }

    expect(story.phase).toBe('done')
    expect(seenStages.has('arrive')).toBe(true)
    expect(seenStages.has('pile')).toBe(true)
    expect(seenStages.has('munch')).toBe(true)
    expect(seenStages.has('rainbow')).toBe(true)
    expect(seenStages.has('thanks')).toBe(true)
    expect(seenStages.has('hooray')).toBe(true)
    expect(seenStages.has('celebrate')).toBe(true)
    expect(story.finale.rainbow).toBe(1)
    expect(story.finale.bloom).toBe(1)
    expect(story.rhonoa.hornGlow).toBe(1)
    expect(hud.caption).toBeNull()
  })

  test('autopilot plays through Level 5 from fadeIn to rainbow finale (reading random phrases & harvesting carrots)', () => {
    const { game, story } = makeGardenGame()
    const pilot = Autopilots.make(Garden.garden(), false)
    if (pilot === null) throw new Error('expected GardenAutopilot')
    const input = InputState.create(Controls.ACTION_COUNT)
    const aim = Pointer.createPointerAim()
    const quads = Quads.create(null)

    let now = 0
    const phases = new Set<GardenStory.Phase>()
    for (let i = 0; i < 24000 && !pilot.finished(); i++) {
      phases.add(story.phase)
      if (GardenStory.talking(story) && story.phaseTime > 0.2) GardenStory.skipTalk(story)
      const hasAim = pilot.drive(game, input, dt, now, aim)
      Game.step(game, dt, now, input, hasAim ? aim : null)
      if (i % 120 === 0) {
        Quads.beginFrame(quads)
        Game.render(game, quads, 0.5)
      }
      now += dt
    }

    expect(story.phase).toBe('done')
    expect(phases.has('fadeIn')).toBe(true)
    expect(phases.has('intro')).toBe(true)
    expect(phases.has('explore')).toBe(true)
    expect(phases.has('read')).toBe(true)
    expect(phases.has('harvest')).toBe(true)
    expect(phases.has('banter')).toBe(true)
    expect(phases.has('finale')).toBe(true)
    expect(story.harvestedCount).toBeGreaterThanOrEqual(3)
    expect(story.carrots).toBeGreaterThanOrEqual(GardenCourse.Tuning.minCarrots)
    expect(story.finale.rainbow).toBe(1)
  })
})
