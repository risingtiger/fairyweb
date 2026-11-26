// Level 4 played headlessly from its first frame to the end of the game under `DragonsAutopilot`
// (App/DragonsAutopilot.swift), the way the app plays it with `?autopilot` (PlayScene.step: the beat
// pause, the pilot's input and aim, then `Game.step`), drawing every step with the shipped art
// (headless quads: everything is built and counted, nothing drawn): the dragon fights through all
// six dragons, on into the final dragon and the finale to all white; `?level=dragonBoss` and
// `?level=dragonBoss&ending` the same way; and the castle handing over to the fights. The beats come
// in the order docs/reference/ios/README.md lists them.
import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Pointer from '../../../src/engine/input/pointer'
import * as Quads from '../../../src/engine/render/quads'
import * as BossScene from '../../../src/game/battle/bossScene'
import * as DragonStory from '../../../src/game/battle/dragonStory'
import * as Game from '../../../src/game/game'
import * as Clouds from '../../../src/game/world/clouds'
import * as Dragons from '../../../src/game/world/dragons'
import * as LevelRegistry from '../../../src/game/world/levelRegistry'
import type * as Level from '../../../src/game/world/level'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as CloudsAutopilot from '../../../src/app/cloudsAutopilot'
import * as DragonsAutopilot from '../../../src/app/dragonsAutopilot'
import { levelArt } from '../clouds/art'
import * as CH from '../clouds/harness'
import * as H from './harness'

let log: string[] = []
let spy: ReturnType<typeof spyOn> | null = null
beforeAll(() => {
  spy = spyOn(console, 'log').mockImplementation((...args: unknown[]) => void log.push(args.join(' ')))
})
afterAll(() => spy?.mockRestore())

type Peak = { quads: number; draws: number }
type Run = { beats: string[]; outcome: string | null; peaks: Record<string, Peak>; dropped: number; lost: number; seconds: number;
  h: H.DragonsHarness }

/** Plays `level` under the autopilot for at most `limit` seconds, drawing every step; `ending`: as `?ending`. */
async function play(level: Level.Level, limit: number, ending = false): Promise<Run> {
  log = []
  const h = H.dragonsHarness(PhraseSettings.create(false, 1), level, await levelArt(level))
  const s = H.story(h)
  if (ending) {
    if (s.startsAtBoss) BossScene.skipToTheFinale(DragonStory.boss(s))
    else DragonStory.skipToTheKnockOut(s)
  }
  const pilot = DragonsAutopilot.create(false)
  const r = Quads.create(null)
  const aim = Pointer.createPointerAim()
  const peaks: Record<string, Peak> = {}
  let dropped = 0
  let lost = 0
  let steps = 0
  const most = Math.round(limit / GameLoop.dt)
  while (steps < most && !DragonsAutopilot.finished(pilot)) {
    h.now += GameLoop.dt
    steps += 1
    if (!DragonsAutopilot.holding(pilot, GameLoop.dt)) {
      const aimed = DragonsAutopilot.drive(pilot, h.game, h.input, GameLoop.dt, h.now, aim)
      Game.step(h.game, GameLoop.dt, h.now, h.input, aimed ? aim : null)
      InputState.clearEdges(h.input)
    }
    Quads.beginFrame(r)
    Game.render(h.game, r, 0.5)
    Quads.endFrame(r)
    const part = s.phase !== 'boss' && s.phase !== 'end' ? 'dragons'
      : DragonStory.boss(s).beat === 'finale' || DragonStory.boss(s).beat === 'done' ? 'finale' : 'boss'
    const peak = peaks[part] ?? { quads: 0, draws: 0 }
    peak.quads = Math.max(peak.quads, r.quadCount)
    peak.draws = Math.max(peak.draws, r.drawCount)
    peaks[part] = peak
    dropped += r.droppedQuads
    lost += r.lostQuads
  }
  const beats = log.filter((l) => l.startsWith('[beat] ')).map((l) => l.slice(7, l.indexOf(' ', 7)))
  return { beats, outcome: h.game.outcome, peaks, dropped, lost, seconds: steps * GameLoop.dt, h }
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

// (A blast is numbered after the spell it ends has been counted, as HEAD's script prints it.)
const BOSS = ['boss-relief', 'boss-hush', 'boss-spotted', 'boss-dread', 'boss-plea', 'boss-arrival', 'boss-taunt', 'boss-spell1',
  'boss-gather', 'boss-charge', 'boss-storm', 'boss-blast2', 'boss-ouch', 'boss-breather', 'boss-spell7', 'boss-blast8',
  'boss-finale']
const FINALE = ['finale-rising', 'finale-swoop', 'finale-rally', 'finale-onThree', 'finale-count', 'finale-push', 'finale-miss',
  'finale-triumph', 'finale-kick', 'finale-flung', 'finale-huddle', 'finale-celebrate', 'finale-fade', 'done']

function report(name: string, run: Run): void {
  process.stdout.write(`[dragons run] ${name}: ${run.seconds.toFixed(1)} s of play, peaks ${JSON.stringify(run.peaks)}\n`)
}

describe('DragonsAutopilot plays Level 4 through', () => {
  test('the dragon fights: six dragons, six wands, the final dragon and the finale, to all white', async () => {
    const run = await play(Dragons.dragons(), 1200)
    report('dragons', run)
    const fights: string[] = ['firstBreath', 'herTurn']
    for (let k = 1; k <= 6; k++) {
      fights.push(`knockedOut${k}`, `gems${k}`, `reading${k}`, `choosing${k}`, `newWand${k}`)
      // HEAD's script names the approach after the cycle it has already counted: the second dragon's is
      // `nextDragon3` (ported as written).
      if (k < 6) fights.push(`nextDragon${k + 2}`)
    }
    expect(inOrder(run.beats, [...fights, 'boss', ...BOSS, ...FINALE])).toEqual([])
    const s = H.story(run.h)
    expect(s.wandTier).toBe(6)
    expect(s.phase).toBe('end')
    expect(s.whiteout).toBe(1)
    expect([run.dropped, run.lost]).toEqual([0, 0])
  }, 600_000)

  test('the final dragon (the shortcut), from the relief to all white', async () => {
    const run = await play(Dragons.dragonBoss(), 600)
    report('dragonBoss', run)
    expect(inOrder(run.beats, ['boss', ...BOSS, ...FINALE])).toEqual([])
    expect([run.dropped, run.lost]).toEqual([0, 0])
  }, 300_000)

  test('?level=dragonBoss&ending goes straight to the finale (the reference capture\'s patch 3)', async () => {
    const run = await play(Dragons.dragonBoss(), 200, true)
    report('dragonBoss ending', run)
    expect(run.beats).toEqual(['boss', 'boss-finale', ...FINALE])
    expect(DragonStory.boss(H.story(run.h)).finale.misses).toBe(1) // the autopilot misses once, then the grown-up helps
    expect([run.dropped, run.lost]).toEqual([0, 0])
  }, 120_000)

  test('the castle hands over to the dragon fights, which open from white', async () => {
    log = []
    const castle = Clouds.castle()
    const ch = CH.cloudsHarness(castle)
    const pilot = CloudsAutopilot.create(false)
    const aim = Pointer.createPointerAim()
    let steps = 0
    while (steps < 120 / GameLoop.dt && !CloudsAutopilot.finished(pilot)) {
      ch.now += GameLoop.dt
      steps += 1
      const aimed = CloudsAutopilot.drive(pilot, ch.game, ch.input, GameLoop.dt, ch.now, aim)
      Game.step(ch.game, GameLoop.dt, ch.now, ch.input, aimed ? aim : null)
      InputState.clearEdges(ch.input)
    }
    expect(ch.game.outcome).toBe('completed')
    const next = LevelRegistry.next(castle)
    expect(next?.id).toBe('dragons')
    const h = H.dragonsHarness(PhraseSettings.create(false, 1), next as Level.Level)
    const s = H.story(h)
    expect(s.phase).toBe('fadeIn')
    expect(s.whiteout).toBe(1)
    H.run(h, DragonStory.Tuning.fadeIn + 0.1)
    expect(s.phase).toBe('standoff')
    expect(s.whiteout).toBe(0)
  }, 120_000)
})
