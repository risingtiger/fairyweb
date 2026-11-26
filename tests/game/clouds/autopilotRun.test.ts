// The clouds and Twinkle's castle played headlessly from their first frame to their hand-over under
// `CloudsAutopilot` (App/CloudsAutopilot.swift), the way the app plays them with `?autopilot`
// (PlayScene.step: the beat pause, the pilot's input and aim, then `Game.step`), drawing every step
// with the shipped art (headless quads: everything is built and counted, nothing drawn) — and seeing
// the story's beats in the order docs/reference/ios/README.md lists them.
import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Pointer from '../../../src/engine/input/pointer'
import * as Quads from '../../../src/engine/render/quads'
import * as Game from '../../../src/game/game'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Clouds from '../../../src/game/world/clouds'
import type * as Level from '../../../src/game/world/level'
import * as CloudsAutopilot from '../../../src/app/cloudsAutopilot'
import { levelArt } from './art'
import * as H from './harness'

let log: string[] = []
let spy: ReturnType<typeof spyOn> | null = null
beforeAll(() => {
  spy = spyOn(console, 'log').mockImplementation((...args: unknown[]) => void log.push(args.join(' ')))
})
afterAll(() => spy?.mockRestore())

type Run = { beats: string[]; outcome: string | null; maxQuads: number; dropped: number; lost: number; seconds: number; h: H.CloudsHarness }

/** Plays `level` under the autopilot for at most `limit` seconds, drawing every step. */
async function play(level: Level.Level, limit: number, mode: PhonicsSettings.ReadingMode | null = null): Promise<Run> {
  log = []
  const h = H.cloudsHarness(level, undefined, await levelArt(level))
  if (mode !== null) PhonicsSettings.setMode(h.hud.phonics, mode)
  const pilot = CloudsAutopilot.create(false)
  const r = Quads.create(null)
  const aim = Pointer.createPointerAim()
  let maxQuads = 0
  let dropped = 0
  let lost = 0
  let steps = 0
  const most = Math.round(limit / GameLoop.dt)
  while (steps < most && !CloudsAutopilot.finished(pilot)) {
    h.now += GameLoop.dt
    steps += 1
    if (!CloudsAutopilot.holding(pilot, GameLoop.dt)) {
      const aimed = CloudsAutopilot.drive(pilot, h.game, h.input, GameLoop.dt, h.now, aim)
      Game.step(h.game, GameLoop.dt, h.now, h.input, aimed ? aim : null)
      InputState.clearEdges(h.input)
    }
    Quads.beginFrame(r)
    Game.render(h.game, r, 0.5)
    Quads.endFrame(r)
    maxQuads = Math.max(maxQuads, r.quadCount)
    dropped += r.droppedQuads
    lost += r.lostQuads
  }
  const beats = log.filter((l) => l.startsWith('[beat] ')).map((l) => l.slice(7, l.indexOf(' ', 7)))
  return { beats, outcome: h.game.outcome, maxQuads, dropped, lost, seconds: steps * GameLoop.dt, h }
}

/** `want` appears in `beats` in this order (other beats may come between). */
function inOrder(beats: readonly string[], want: readonly string[]): string[] {
  const missing: string[] = []
  let at = 0
  for (const w of want) {
    const i = beats.indexOf(w, at)
    if (i < 0) missing.push(w)
    else at = i + 1
  }
  return missing
}

describe('CloudsAutopilot plays the levels through', () => {
  test('the clouds, from the fly-in to all white (the castle comes next)', async () => {
    const run = await play(Clouds.clouds(), 600)
    expect(inOrder(run.beats, ['arrive', 'intro', 'play', 'row1', 'rescued', 'ready', 'read', 'firstSound', 'picked',
      'collected', 'sound', 'fill', 'sentenceUp', 'wrongPiece', 'gapFilled', 'sentenceFilled', 'sentenceRead',
      'sentenceWhole', 'choose', 'cloudsDown', 'wrongCloud', 'deliver', 'gift', 'wings', 'celebrate', 'away', 'whiteout',
      'over', 'done'])).toEqual([])
    expect(run.outcome).toBe('completed')
    expect(H.story(run.h).roundsDone).toBe(5)
    expect(run.h.game.wings.worn).toBe(true)
    expect(run.maxQuads).toBeGreaterThan(60)
    expect([run.dropped, run.lost]).toEqual([0, 0])
    expect(run.seconds).toBeLessThan(400)
  }, 120_000)

  test('the clouds read the whole sentence when the grown-up picks that way', async () => {
    const run = await play(Clouds.clouds(), 600, 'wholeSentence')
    expect(inOrder(run.beats, ['arrive', 'intro', 'play', 'row1', 'rescued', 'ready', 'read', 'letterLit', 'wordSwiped',
      'choose', 'cloudsDown', 'wrongCloud', 'deliver', 'gift', 'wings', 'celebrate', 'away', 'whiteout', 'over',
      'done'])).toEqual([])
    expect(run.outcome).toBe('completed')
    expect([run.dropped, run.lost]).toEqual([0, 0])
  }, 120_000)

  test('Twinkle\'s castle, from white to the charge at the dragon and white again', async () => {
    const run = await play(Clouds.castle(), 120)
    expect(run.beats).toEqual(['castle', 'castleClear', 'meet', 'talk', 'land', 'landed', 'dragon', 'dragonHovers', 'roar',
      'charge', 'fading', 'end', 'done'])
    expect(run.outcome).toBe('completed')
    expect(run.maxQuads).toBeGreaterThan(10)
    expect([run.dropped, run.lost]).toEqual([0, 0])
  }, 60_000)
})
