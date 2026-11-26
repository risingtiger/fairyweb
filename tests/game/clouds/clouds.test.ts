// FairyWingsTests/CloudsTests.swift: Level 3 (the clouds) and Twinkle's castle, run headless with
// scripted input (`harness.ts`). The cases about the reading package's own types (`PhonicsChallenge`,
// `GapSentence`, `MarkedSentence`, `PhonicsSettings`) are in tests/game/reading/.
import { describe, expect, spyOn, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Pointer from '../../../src/engine/input/pointer'
import type * as Camera from '../../../src/engine/render/camera'
import * as CastleTalk from '../../../src/game/clouds/castleTalk'
import * as CastleVisit from '../../../src/game/clouds/castleVisit'
import * as CloudCourse from '../../../src/game/clouds/cloudCourse'
import * as CloudsStory from '../../../src/game/clouds/cloudsStory'
import * as SkyCamera from '../../../src/game/clouds/skyCamera'
import * as SkyFrameView from '../../../src/game/clouds/skyFrameView'
import * as TalkRunner from '../../../src/game/clouds/talkRunner'
import * as WingTrophy from '../../../src/game/clouds/wingTrophy'
import * as Dragon from '../../../src/game/clouds/dragon'
import * as Controls from '../../../src/game/config/controls'
import * as Game from '../../../src/game/game'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as Player from '../../../src/game/actors/player'
import * as Wings from '../../../src/game/prizes/wings'
import * as WingStyle from '../../../src/game/prizes/wingStyle'
import * as GapSentence from '../../../src/game/reading/gapSentence'
import * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as Clouds from '../../../src/game/world/clouds'
import * as SkyDepth from '../../../src/game/clouds/skyDepth'
import * as CloudsAutopilot from '../../../src/app/cloudsAutopilot'
import { recordingVoice } from '../quest/harness'
import {
  arrive, cloudsHarness, course, hold, hop, land, reach, reachFirstReading, run, settle, step, story, until,
  type CloudsHarness,
} from './harness'

const A = Controls.Action
const dt = GameLoop.dt
const near = (a: number, b: number, eps: number): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps)
const quiet = (): ReturnType<typeof spyOn> => spyOn(console, 'log').mockImplementation(() => {})
const view = (h: CloudsHarness): Camera.CameraView => Game.view(h.game, { x: 0, y: 0, width: 0, height: 0 })
const screenY = (h: CloudsHarness): number => {
  const s = story(h)
  const sky = SkyCamera.skyNow(s.camera, 4.0 / 3.0, SkyFrameView.create(0, 0, 0))
  return SkyFrameView.screen(sky, h.game.player.x, h.game.player.y, s.depth, { x: 0, y: 0 }).y
}

describe('the level', () => {
  test('the clouds: story, flight, wings, no elf of the game\'s own (testTheCloudsFollowTheFinale)', () => {
    // (`LevelRegistry.next(treeFoot)` is checked with the finale: tests/game/quest/finale.test.ts.)
    const level = Clouds.clouds()
    expect(level.story).toBe('clouds')
    expect(level.flight).toBe(Clouds.flightAbilityClouds)
    expect(level.startWings).toEqual(['purple'])
    expect(level.hasElf).toBe(false)
  })
})

describe('the depth', () => {
  test('one row ahead is drawn at its own size and farther is smaller', () => {
    near(SkyDepth.scale(1), 1, 1e-5)
    expect(SkyDepth.scale(3)).toBeLessThan(SkyDepth.scale(2))
    expect(SkyDepth.scale(0.3)).toBeGreaterThan(1.5)
    near(SkyDepth.delta(SkyDepth.scale(2.4)), 2.4, 1e-4)
  })

  test('the projection and the world view agree', () => {
    const v = SkyFrameView.create(120, -0.7, 1440)
    for (const d of [0, 1, 2.5]) {
      const s = SkyFrameView.screen(v, -300, -60, d, { x: 0, y: 0 })
      const back = SkyFrameView.row(v, s.x, s.y, d, { x: 0, y: 0 })
      near(back.x, -300, 0.01)
      near(back.y, -60, 0.01)
      // The world view for depth d puts the point at the same screen point.
      const w = SkyFrameView.view(v, d, { x: 0, y: 0, width: 0, height: 0 })
      const k = 1080 / w.height
      near((-300 - w.x) * k, s.x, 0.01)
      near((-60 - w.y) * k, s.y, 0.01)
    }
    expect(SkyFrameView.screen(v, 0, 0, 3, { x: 0, y: 0 }).y).toBeLessThan(SkyFrameView.screen(v, 0, 0, 1, { x: 0, y: 0 }).y)
  })
})

describe('the course', () => {
  test('the clouds are stepping stones, each further on, straight or diagonally ahead', () => {
    const c = CloudCourse.create()
    expect(CloudCourse.rowCount(c)).toBe(CloudCourse.Tuning.rows)
    expect(c.clouds.length).toBe(CloudCourse.rowCount(c))
    const leans = [0, 0, 0]
    const range: CloudCourse.RowRange = { lowerBound: 0, upperBound: 0 }
    for (let i = 1; i < c.clouds.length; i++) {
      const a = c.clouds[i - 1]
      const b = c.clouds[i]
      expect(b.row).toBe(a.row + 1)
      CloudCourse.row(c, b.row, range)
      expect(range.upperBound - range.lowerBound).toBe(1)
      const dx = b.x - a.x
      if (b.lean === 0) {
        expect(Math.abs(dx)).toBeLessThanOrEqual(CloudCourse.Tuning.straight + 0.5)
      } else {
        expect(dx > 0 ? 1 : -1).toBe(b.lean)
        expect(Math.abs(dx)).toBeGreaterThanOrEqual(CloudCourse.Tuning.diagonal.lowerBound - 0.5)
        expect(Math.abs(dx)).toBeLessThanOrEqual(CloudCourse.Tuning.diagonal.upperBound + 0.5)
      }
      expect(Math.abs(b.x) + b.halfWalk).toBeLessThanOrEqual(CloudCourse.Tuning.reach + 0.5)
      leans[b.lean + 1] += 1
      if (i > 2 && b.lean === 0) expect(a.lean === 0 && c.clouds[i - 2].lean === 0).toBe(false)
    }
    expect(leans.every((n) => n >= 10)).toBe(true)
  })

  test('each challenge\'s right cloud lies one of the three ways, and the path goes on straight ahead of it', () => {
    const c = course(cloudsHarness())
    expect(CloudsStory.Tuning.challenges).toBe(5)
    const leans = new Set<number>()
    let last = 2
    for (let k = 0; k < CloudsStory.Tuning.challenges; k++) {
      const row = CloudsStory.Tuning.readFirst + k * CloudsStory.Tuning.readEvery
      const here = c.clouds[row]
      const right = c.clouds[row + 1]
      const after = c.clouds[row + 2]
      expect(Math.abs(here.x)).toBeLessThanOrEqual(CloudCourse.Tuning.challengeMid + CloudCourse.Tuning.straight + 1)
      near(right.x - here.x, right.lean * CloudCourse.Tuning.choiceStep, 0.5)
      expect(right.lean).not.toBe(last)
      expect(Math.abs(after.x - here.x)).toBeLessThanOrEqual(CloudCourse.Tuning.straight + 0.5)
      leans.add(right.lean)
      last = right.lean
    }
    expect(leans.size).toBeGreaterThanOrEqual(2)
  })
})

describe('playing', () => {
  test('they fly in and land on the first clouds', () => {
    const h = cloudsHarness()
    const s = story(h)
    expect(s.phase).toBe('arrive')
    expect(h.game.player.hidden).toBe(true)
    expect(until(h, 6, () => s.phase === 'intro')).toBe(true)
    expect(CloudsStory.talking(s)).toBe(true)
    expect(h.game.player.still).toBe(true)
    run(h, CloudsStory.Tuning.introAfterLanding + 0.1)
    expect(h.voice.lines.map((l) => l.name)).toEqual(['crystal-kingdom', 'elf-better-hurry'])
    expect(until(h, CloudsStory.Tuning.introFor + 1, () => s.phase === 'play')).toBe(true)
    expect(CloudsStory.talking(s)).toBe(false)
    expect(h.game.player.grounded).toBe(true)
    expect(h.game.player.hidden).toBe(false)
    expect([s.row, s.lastCloud]).toEqual([0, 0])
    expect(until(h, 3, () => s.pip.hop === 'none')).toBe(true)
    expect(h.hud.orbs).toBe(0)
  })

  test('pushed the way the next cloud lies, she flies on to it', () => {
    const h = cloudsHarness()
    const s = story(h)
    arrive(h)
    // Between the first two sound challenges (landing on their clouds starts one).
    const first = CloudsStory.Tuning.readFirst
    const second = first + CloudsStory.Tuning.readEvery
    for (let i = first + 1; i < second; i++) {
      const next = course(h).clouds[i + 1]
      settle(h, i)
      expect(s.pip.at).toBe(i + 1)
      hop(h, next.lean)
      expect(s.flight).toBe('forward')
      expect(s.onCourse).toBe(true)
      expect(s.lean).toBe(next.lean)
      expect(h.game.player.hidden).toBe(true)
      expect(until(h, 4, () => s.flight === 'none' && h.game.player.grounded)).toBe(true)
      expect([s.lastCloud, s.row, s.depth, s.rescue]).toEqual([i + 1, i + 1, i + 1, 'none'])
    }
    expect(s.phase).toBe('ready')
    expect(until(h, 4, () => s.pip.hop === 'none')).toBe(true)
    expect(s.pip.at).toBe(second)
  })

  test('hopping the right way all along she never falls', () => {
    const h = cloudsHarness()
    const s = story(h)
    arrive(h)
    for (let i = 0; i < CloudsStory.Tuning.readFirst + CloudsStory.Tuning.readEvery + 2; i++) {
      // A challenge on the way: the grown-up skips the reading until she's hopping again or the
      // three clouds are down (she hops to the right one: the path's own).
      if (s.phase !== 'play') {
        expect(until(h, 20, () => {
          if (CloudsStory.canSkipReading(s)) CloudsStory.skipReading(s)
          return s.phase === 'play' || CloudsStory.canChoose(s)
        })).toBe(true)
      }
      run(h, 0.4)
      expect(s.lastCloud).toBe(i)
      hop(h, course(h).clouds[i + 1].lean)
      expect(until(h, 4, () => s.flight === 'none' && h.game.player.grounded)).toBe(true)
      expect(s.rescue).toBe('none')
      expect(s.lastCloud).toBe(i + 1)
      expect(s.camera.depth).toBeLessThanOrEqual(s.depth - CloudsStory.Tuning.followBehind + 0.05)
    }
  })

  test('jumping without pushing forward stays on the cloud', () => {
    const h = cloudsHarness()
    const s = story(h)
    arrive(h)
    settle(h, 1)
    hop(h, null)
    expect(s.flight).toBe('none')
    expect(until(h, 3, () => h.game.player.grounded)).toBe(true)
    expect(s.lastCloud).toBe(1)
  })

  test('pushed the wrong way she misses, drops a little and is carried back', () => {
    const h = cloudsHarness()
    const s = story(h)
    arrive(h)
    let i = 1
    while (course(h).clouds[i + 1].lean === 0) i++
    settle(h, i)
    const next = course(h).clouds[i + 1]
    hop(h, -next.lean)
    expect(s.flight).toBe('forward')
    expect(s.onCourse).toBe(false)
    expect(until(h, 4, () => s.rescue === 'tumbling')).toBe(true)
    expect(s.lastCloud).not.toBe(next.index)
    let lowest = -Infinity
    expect(until(h, 3, () => {
      lowest = Math.max(lowest, screenY(h))
      return s.rescue === 'carried'
    })).toBe(true)
    expect(lowest).toBeLessThan(540 - 60)
    expect(h.game.player.hidden).toBe(true)
    expect(until(h, 6, () => s.rescue !== 'carried')).toBe(true)
    expect(until(h, 2, () => h.game.player.grounded)).toBe(true)
    expect([s.lastCloud, s.depth, h.game.player.hidden]).toEqual([i, i, false])
  })

  test('walking off a cloud she\'s caught before she drops out of sight', () => {
    const h = cloudsHarness()
    const s = story(h)
    arrive(h)
    settle(h, 2)
    const c = course(h).clouds[2]
    Player.reset(h.game.player, c.right + 160, c.y - 10, 1)
    let lowest = -Infinity
    expect(until(h, 4, () => {
      lowest = Math.max(lowest, screenY(h))
      return s.rescue === 'carried'
    })).toBe(true)
    expect(lowest).toBeLessThan(540 - 60)
    expect(until(h, 6, () => s.rescue !== 'carried')).toBe(true)
    expect(until(h, 2, () => h.game.player.grounded)).toBe(true)
    expect(s.lastCloud).toBe(2)
  })

  test('each challenge reads a different phrase from the pool', () => {
    const s = story(cloudsHarness())
    expect(s.picks.length).toBe(CloudsStory.Tuning.challenges)
    expect(new Set(s.picks.map((c) => c.phrase.id)).size).toBe(CloudsStory.Tuning.challenges)
    for (const c of s.picks) {
      const decoys = PhraseChoice.decoys(c)
      expect(decoys.length).toBe(2)
      for (const d of decoys) expect(d).not.toEqual(PhraseChoice.sight(c))
      expect(decoys[0]).not.toEqual(decoys[1])
      expect(MarkedSentence.piecesFrom(c.pieces, false).length).toBeLessThanOrEqual(GapSentence.Tuning.maxPieces)
      expect(c.pieces.length).toBeGreaterThan(0)
      for (const p of c.pieces) expect(c.words[p.word].slice(p.first, p.first + p.text.length)).toBe(p.text)
    }
  })

  test('each start picks its phrases afresh', () => {
    const firsts = new Set<string>()
    for (let seed = 1; seed <= 12; seed++) firsts.add(story(cloudsHarness(Clouds.clouds(), PhraseSettings.create(false, seed))).picks[0].phrase.id)
    expect(firsts.size).toBeGreaterThan(1)
  })

  test('the grown-up\'s changes count from the next challenge', () => {
    const h = cloudsHarness()
    const s = story(h)
    const first = s.picks[0]
    PhraseSettings.setUsed(h.hud.pool, false, first.phrase.id)
    expect(reachFirstReading(h)).toBe(true)
    const clue = s.clue
    expect(clue.phrase.id).not.toBe(first.phrase.id)
    expect(PhraseChoice.id(s.picks[0])).toBe(PhraseChoice.id(clue))
    PhraseSettings.setUsed(h.hud.pool, false, clue.phrase.id)
    CloudsStory.skipReading(s)
    expect(reach(h, 'fill', 4)).toBe(true)
    expect(reach(h, 'choose', 6)).toBe(true)
    expect(until(h, 3, () => CloudsStory.canChoose(s))).toBe(true)
    expect(PhraseChoice.id(s.clue)).toBe(PhraseChoice.id(clue))
    expect(s.candidates[CloudsStory.rightSlot(s)].sight).toEqual(PhraseChoice.sight(clue))
  })

  test('the camera follows her on and never pushes her', () => {
    const h = cloudsHarness()
    const s = story(h)
    arrive(h)
    run(h, 20)
    expect([s.lastCloud, s.rescue]).toEqual([0, 'none'])
    near(s.camera.depth, -CloudsStory.Tuning.followBehind, 0.05)
    settle(h, 0)
    hop(h, course(h).clouds[1].lean)
    until(h, 4, () => s.flight === 'none' && h.game.player.grounded)
    run(h, 3)
    near(s.camera.depth, 1 - CloudsStory.Tuning.followBehind, 0.05)
  })
})

describe('sounds and wings', () => {
  test('the wings fill from the orbs and are full at the goal', () => {
    const trophy = WingTrophy.create(null)
    for (let i = 0; i < WingTrophy.Tuning.goal - 1; i++) WingTrophy.send(trophy, 0, 0, 0, 0.02 * (i % 10))
    for (let i = 0; i < Math.trunc(3 / dt); i++) WingTrophy.update(trophy, dt, 1440)
    expect(WingTrophy.busy(trophy)).toBe(false)
    expect(WingTrophy.full(trophy)).toBe(false)
    expect(trophy.fill).toBeGreaterThan(0.9)
    WingTrophy.send(trophy, 0, 0, 0, 0)
    for (let i = 0; i < Math.trunc(2 / dt); i++) WingTrophy.update(trophy, dt, 1440)
    expect(WingTrophy.full(trophy)).toBe(true)
  })

  test('three clouds drop in, a wrong one dissipates under her and the right one\'s orb fills the wings', () => {
    const h = cloudsHarness()
    const s = story(h)
    arrive(h)
    const row = CloudsStory.Tuning.readFirst
    // Hopping on to the challenge's cloud, Pip never goes past it (he'd give the answer away).
    land(h, row - 1)
    until(h, 4, () => s.pip.hop === 'none' && s.pip.at === row)
    hop(h, course(h).clouds[row].lean)
    let pipAhead = false
    until(h, 4, () => {
      pipAhead = pipAhead || s.pip.at > row
      return s.flight === 'none' && h.game.player.grounded
    })
    expect(pipAhead).toBe(false)
    expect(s.phase).toBe('ready')
    expect(reach(h, 'read', 4)).toBe(true)
    CloudsStory.skipReading(s)
    expect(reach(h, 'fill', 4)).toBe(true)
    expect(GapSentence.sentenceUp(CloudsStory.gaps(s))).toBe(true)
    expect(GapSentence.gapsLeft(CloudsStory.gaps(s))).toBe(0)
    expect(CloudsStory.canSkipReading(s)).toBe(false)
    expect(s.candidates.length).toBe(0)
    expect(reach(h, 'choose', 6)).toBe(true)
    expect(s.prizeCloud).toBe(row + 1)
    expect(s.candidates.length).toBe(3)
    expect(CloudsStory.canChoose(s)).toBe(false)
    expect(until(h, 3, () => CloudsStory.canChoose(s))).toBe(true)
    const right = CloudsStory.rightSlot(s)
    expect(right).toBe(course(h).clouds[row + 1].lean + 1)
    const clue = s.clue
    expect(PhraseChoice.id(clue)).toBe(PhraseChoice.id(s.picks[0]))
    expect(s.candidates[right].sight).toEqual(PhraseChoice.sight(clue))
    s.candidates.forEach((c, k) => {
      near(c.cloud.x - course(h).clouds[row].x, (k - 1) * CloudCourse.Tuning.choiceStep, 0.5)
      if (k !== right) expect(PhraseChoice.decoys(clue)).toContainEqual(c.sight)
    })
    expect(s.pip.at).toBe(row)

    // A wrong one: it dissipates under her, she falls and the dandelion brings her back.
    const wrong = (right + 1) % 3
    run(h, 0.3)
    hop(h, wrong - 1)
    expect(s.flight).toBe('forward')
    expect(until(h, 4, () => s.rescue === 'tumbling')).toBe(true)
    expect(s.wrongChoices).toBe(1)
    expect(s.candidates[wrong].vanish).toBeGreaterThanOrEqual(0)
    expect(until(h, 8, () => s.rescue === 'none' || s.rescue === 'floatingOff')).toBe(true)
    expect(until(h, 2, () => h.game.player.grounded)).toBe(true)
    expect([s.lastCloud, s.phase]).toEqual([row, 'choose'])

    // The right one: its orb comes out of the thing and fills the wings.
    run(h, 0.3)
    hop(h, right - 1)
    expect(until(h, 5, () => s.phase === 'deliver')).toBe(true)
    expect([s.lastCloud, s.roundsDone]).toEqual([row + 1, 1])
    expect(reach(h, 'play', 6)).toBe(true)
    expect(s.trophy.arrived).toBe(CloudsStory.Tuning.prizeLights)
    expect(until(h, 2, () => s.candidates.length === 0)).toBe(true)
    expect(until(h, 4, () => s.pip.at > row + 1)).toBe(true)
  })

  test('the autopilot reads the first challenge by hand and chooses the right cloud', () => {
    const spy = quiet()
    const h = cloudsHarness()
    const s = story(h)
    const pilot = CloudsAutopilot.create(false)
    const out = Pointer.createPointerAim()
    let now = 3000
    let left = Math.trunc(150 / dt)
    while (left > 0 && !CloudsAutopilot.beatsSeen(pilot).has('deliver')) {
      now += dt
      const aimed = CloudsAutopilot.drive(pilot, h.game, h.input, dt, now, out)
      Game.step(h.game, dt, now, h.input, aimed ? out : null)
      InputState.clearEdges(h.input)
      left -= 1
    }
    spy.mockRestore()
    for (const b of ['read', 'collected', 'sentenceUp', 'wrongPiece', 'gapFilled', 'sentenceRead', 'sentenceWhole', 'cloudsDown',
      'wrongCloud', 'deliver']) {
      expect(CloudsAutopilot.beatsSeen(pilot).has(b)).toBe(true)
    }
    expect(CloudsStory.gaps(s).wrongPicks).toBe(1)
    expect(CloudsStory.gaps(s).filled).toBe(MarkedSentence.piecesFrom(s.clue.pieces, false).length)
    expect(s.wrongChoices).toBe(1)
  })
})

describe('the ending', () => {
  test('after the wings they fly away into the distance, it fades to white and the level is over', () => {
    const h = cloudsHarness()
    const s = story(h)
    CloudsStory.skipToTheWings(s)
    expect(s.phase).toBe('celebrate')
    run(h, CloudsStory.Tuning.celebrateFor + 8)
    expect(s.phase).toBe('celebrate')
    expect(CloudsStory.whiteout(s)).toBe(0)
    hold(h, A.forward, true)
    expect(reach(h, 'away', 0.2)).toBe(true)
    hold(h, A.forward, false)
    const depth = s.depth
    const pipDepth = s.pip.depth
    expect(CloudsStory.whiteout(s)).toBe(0)
    run(h, 1.5)
    expect(h.game.player.hidden).toBe(true)
    run(h, 1.5)
    expect(s.depth).toBeGreaterThan(depth + 2)
    expect(s.pip.depth).toBeGreaterThan(pipDepth + 2)
    expect(CloudsStory.whiteout(s)).toBeGreaterThan(0.2)
    expect(h.game.outcome).toBeNull()
    expect(reach(h, 'over', 4)).toBe(true)
    expect(CloudsStory.whiteout(s)).toBe(1)
    expect(h.game.outcome).toBe('completed')
    run(h, 1)
    expect(s.phase).toBe('over')
  })

  test('the controls are up while the party waits for her to set off', () => {
    const h = cloudsHarness()
    const s = story(h)
    CloudsStory.skipToTheWings(s)
    step(h)
    expect(s.phase).toBe('celebrate')
    expect(Game.padShown(h.game)).toBe(true)
    run(h, CloudsStory.Tuning.celebrateFor + 1)
    expect(Game.padShown(h.game)).toBe(true)
    const x = h.game.player.x
    hold(h, A.left, true)
    run(h, 0.5)
    hold(h, A.left, false)
    expect(h.game.player.x).toBe(x)
    expect(s.phase).toBe('celebrate')
    hold(h, A.forward, true)
    expect(reach(h, 'away', 0.2)).toBe(true)
    hold(h, A.forward, false)
    step(h)
    expect(Game.padShown(h.game)).toBe(false)
  })

  test('the jump button sets them off for the castle too', () => {
    const h = cloudsHarness()
    const s = story(h)
    CloudsStory.skipToTheWings(s)
    hold(h, A.jump, true)
    run(h, CloudsStory.Tuning.awayFrom - 0.2)
    expect(s.phase).toBe('celebrate')
    expect(reach(h, 'away', 0.4)).toBe(true)
  })
})

describe('the castle', () => {
  test('the controls are up at the castle while she flies herself', () => {
    const spy = quiet()
    const h = cloudsHarness(Clouds.castle())
    step(h)
    const castle = story(h).castle
    expect(castle.herMode).toBe('free')
    expect(Game.padShown(h.game)).toBe(true)
    expect(until(h, 60, () => castle.herMode !== 'free')).toBe(true)
    step(h)
    expect(Game.padShown(h.game)).toBe(false)
    spy.mockRestore()
  })

  test('at the castle she flies where she likes until the meeting is over', () => {
    const spy = quiet()
    const h = cloudsHarness(Clouds.castle())
    step(h)
    const castle = story(h).castle
    const rightEdge = (): number => view(h).x + view(h).width / 2
    expect(castle.herMode).toBe('free')
    near(h.game.player.x, rightEdge() - CastleVisit.Tuning.edge, 30)
    run(h, 1.5)
    near(h.game.player.x, rightEdge() - CastleVisit.Tuning.edge, 30)

    // All the way across the screen, with the talk going on as usual.
    hold(h, A.left, true)
    run(h, 1)
    expect(h.game.player.x).toBeLessThan(rightEdge() - 800)
    expect(h.game.player.facing).toBe(-1)
    run(h, 3)
    hold(h, A.left, false)
    expect(h.game.player.x).toBeLessThan(view(h).x - view(h).width / 2 + 200)
    expect(reach(h, 'meet', 3)).toBe(true)
    expect(TalkRunner.line(castle.talk)?.speaker).toBe('pip')
    hold(h, A.right, true)
    run(h, 0.8)
    hold(h, A.right, false)
    expect(h.game.player.facing).toBe(1)
    hold(h, A.forward, true)
    run(h, 0.5)
    hold(h, A.forward, false)
    expect(reach(h, 'talk', 4)).toBe(true)
    expect(castle.herMode).toBe('free')

    // The talk's over: the game takes her down to the balcony from wherever she is.
    const at = h.game.player.x
    hold(h, A.right, true)
    expect(reach(h, 'land', 22)).toBe(true)
    expect(castle.herMode).toBe('glide')
    expect(h.game.player.x).toBeGreaterThan(at)
    expect(reach(h, 'dragon', 16)).toBe(true)
    hold(h, A.right, false)
    expect(h.game.player.grounded).toBe(true)
    near(h.game.player.x, CastleVisit.layoutDeck(castle.stage, CastleVisit.Tuning.herSpot).x, 2)
    near(h.game.player.y, castle.stage.deckY, 1)
    spy.mockRestore()
  })

  test('at the castle they meet Twinkle, land on her balcony and fly at the dragon', () => {
    const spy = quiet()
    const h = cloudsHarness(Clouds.castle())
    const s = story(h)
    expect(s.startsAtCastle).toBe(true)
    expect(s.phase).toBe('castle')
    near(CloudsStory.whiteout(s), 1, 0.02)
    expect(Wings.style(h.game.wings)?.id).toBe(WingStyle.rainbow.id)
    step(h)
    const castle = s.castle
    const stage = castle.stage
    near(view(h).height, CastleVisit.Tuning.viewHeight, 0.5)
    expect(h.game.player.hidden).toBe(false)
    near(h.game.player.x, view(h).x + view(h).width / 2 - CastleVisit.Tuning.edge, 30)
    expect(castle.twinkle.flying).toBe(false)
    expect(castle.twinkle.y).toBe(stage.deckY)

    expect(reach(h, 'meet', 8)).toBe(true)
    const talkStart = h.game.time
    expect(TalkRunner.line(castle.talk)?.speaker).toBe('pip')
    expect(castle.whiteout).toBe(0)
    expect(castle.herMode).toBe('free')
    expect(h.game.player.x).toBeGreaterThan(stage.deckRight)
    expect(h.game.player.y).toBeLessThan(stage.deckY - 200)
    expect(castle.twinkle.glide).not.toBeNull()

    expect(reach(h, 'talk', 4)).toBe(true)
    expect(castle.twinkle.flying).toBe(true)
    expect(Math.abs(castle.twinkle.x - h.game.elf.x)).toBeLessThan(900)
    expect(reach(h, 'land', 22)).toBe(true)
    near(h.game.time - talkStart, CastleTalk.length(CastleTalk.meeting) + CastleTalk.gap + CastleVisit.Tuning.landAfter, 0.2)
    near(CastleTalk.length(CastleTalk.meeting), 17, 0.5)
    expect(castle.talk.said).toEqual(CastleTalk.meeting.map((l) => l.file))

    const landStart = h.game.time
    expect(reach(h, 'dragon', 16)).toBe(true)
    near(h.game.time - landStart,
      CastleVisit.Tuning.landFor + CastleTalk.length(CastleTalk.balcony) + CastleTalk.gap + CastleVisit.Tuning.dragonAfter, 0.4)
    expect(castle.talk.said.slice(-CastleTalk.balcony.length)).toEqual(CastleTalk.balcony.map((l) => l.file))
    expect(h.game.player.grounded).toBe(true)
    near(h.game.player.y, stage.deckY, 1)
    near(h.game.elf.y, stage.deckY, 1)
    expect(castle.twinkle.flying).toBe(false)
    expect(h.game.player.x > stage.deckLeft && h.game.player.x < stage.deckRight).toBe(true)
    expect(castle.twinkle.x < h.game.player.x && h.game.player.x < h.game.elf.x).toBe(true)

    run(h, 0.2)
    const dragon = castle.dragon
    expect(dragon.visible).toBe(true)
    const fromX = dragon.x
    expect(fromX).toBeGreaterThan(view(h).x + view(h).width / 2 - 200)
    expect(dragon.size).toBeLessThan(0.3)
    const dragonStart = h.game.time
    expect(until(h, 8, () => Dragon.arrived(dragon))).toBe(true)
    near(dragon.size, 1, 0.01)
    expect(dragon.x).toBeLessThan(fromX - 200)
    expect(h.game.player.facing).toBe(1)

    expect(reach(h, 'charge', 10)).toBe(true)
    expect(h.game.time - dragonStart).toBeGreaterThanOrEqual(CastleVisit.Tuning.talkAt + CastleTalk.length(CastleTalk.dragon) - 0.3)
    near(CastleTalk.length(CastleTalk.dragon), 7, 0.5)
    const y0 = h.game.player.y
    const x0 = h.game.player.x
    run(h, 1.5)
    expect(h.game.player.y).toBeLessThan(y0 - 50)
    expect(h.game.player.x).toBeGreaterThan(x0 + 100)
    expect(castle.twinkle.flying).toBe(true)

    expect(reach(h, 'end', 4)).toBe(true)
    expect(CloudsStory.whiteout(s)).toBe(1)
    expect(h.game.outcome).toBe('completed')
    spy.mockRestore()
  })

  test('the grown-up can skip the talking at the castle', () => {
    const spy = quiet()
    const h = cloudsHarness(Clouds.castle())
    const s = story(h)
    expect(reach(h, 'talk', 14)).toBe(true)
    expect(until(h, 1, () => CloudsStory.talking(s))).toBe(true)
    const start = h.game.time
    let skips = 0
    while (s.phase === 'talk' && h.game.time - start < 10) {
      if (CloudsStory.talking(s)) {
        CloudsStory.skipTalk(s)
        skips += 1
      }
      step(h)
    }
    expect(s.phase).toBe('land')
    expect(h.game.time - start).toBeLessThan(2 + CastleVisit.Tuning.landAfter)
    expect(skips).toBe(CastleTalk.meeting.length)
    spy.mockRestore()
  })

  test('the talking runs in order with its voice files', () => {
    const spy = quiet()
    const voice = recordingVoice()
    const talk = TalkRunner.create(voice)
    TalkRunner.start(talk, CastleTalk.dragon, 0)
    let t = 0
    while (!TalkRunner.done(talk) && t < 20) {
      TalkRunner.update(talk, dt, t)
      t = Math.fround(t + Math.fround(dt))
    }
    near(t, CastleTalk.length(CastleTalk.dragon) + CastleTalk.gap, 0.05)
    expect(voice.lines.map((l) => l.name)).toEqual(CastleTalk.dragon.map((l) => l.file))
    spy.mockRestore()
  })
})
