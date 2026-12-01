// Port of FairyWingsTests/ClimbQuestTests.swift: Level 2, the tall tree, assembled — the level builds
// and starts, Pip's intro, the story's hooks, the stop numbering between the reading and the climb,
// and a whole headless run from the ground through the five stops, the wings, the ceremony and the
// door to 'completed' (with every frame drawn), then on into the finale at the foot of the tree.
import { describe, expect, test } from 'bun:test'
import * as Bundle from '../../../src/engine/core/bundle'
import * as ClosedRange from '../../../src/engine/core/closedRange'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Pointer from '../../../src/engine/input/pointer'
import * as Camera from '../../../src/engine/render/camera'
import * as Quads from '../../../src/engine/render/quads'
import * as Npc from '../../../src/game/actors/npc'
import * as Player from '../../../src/game/actors/player'
import * as Assets from '../../../src/game/assets'
import * as ClimbAutopilot from '../../../src/app/climbAutopilot'
import * as FinaleAutopilot from '../../../src/app/finaleAutopilot'
import * as ClimbCamera from '../../../src/game/climb/climbCamera'
import * as ClimbCourse from '../../../src/game/climb/climbCourse'
import * as ClimbLayout from '../../../src/game/climb/climbLayout'
import * as Perch from '../../../src/game/climb/perch'
import * as PipWings from '../../../src/game/climb/pipWings'
import * as ClimbReading from '../../../src/game/climbReading/climbReading'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as ClueChallenge from '../../../src/game/climbReading/clueChallenge'
import * as AudioMix from '../../../src/game/config/audioMix'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Game from '../../../src/game/game'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as Phrases from '../../../src/game/pool/phrases'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as ClimbStory from '../../../src/game/quest/climbStory'
import * as FinaleStory from '../../../src/game/quest/finaleStory'
import * as Story from '../../../src/game/quest/story'
import * as WingStyle from '../../../src/game/prizes/wingStyle'
import * as Wings from '../../../src/game/prizes/wings'
import * as FlightAbility from '../../../src/game/prizes/flightAbility'
import * as Level from '../../../src/game/world/level'
import * as LevelExit from '../../../src/game/world/levelExit'
import * as LevelRegistry from '../../../src/game/world/levelRegistry'
import * as Meadow from '../../../src/game/world/meadow'
import * as Tree from '../../../src/game/world/tree'
import * as HudModel from '../../../src/hud/hudModel'
import { treeArtAssets } from '../climb/treeArtAssets'
import { autopilot, climbHarness, run, skipIntro, stand, step, until } from './climbHarness'
import type { ClimbHarness } from './climbHarness'

const near = (a: number, b: number, eps: number): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps)
const viewOf = (game: Game.Game): Camera.CameraView => Game.view(game, { x: 0, y: 0, width: 0, height: 0 })
const course = (h: ClimbHarness): ClimbCourse.ClimbCourse => h.story.course
const reading = (h: ClimbHarness): ClimbReading.ClimbReading => h.story.reading

describe('ClimbQuestTests: the level', () => {
  test('the tree level is registered after the meadow and builds', () => {
    expect(LevelRegistry.all().map((l) => l.id)).toEqual(['meadow', 'tree', 'treeFoot', 'clouds', 'castle', 'dragons', 'garden'])
    expect(LevelRegistry.next(Meadow.meadow())?.id).toBe('tree') // the meadow's door leads into the tree
    expect(LevelRegistry.next(Tree.tree())?.id).toBe('treeFoot') // and the tree's back down to the finale
    const level = Tree.tree()
    expect(level.story).toBe('climb')
    expect(level.flight).toBe(FlightAbility.tallTree)
    expect(level.startWings).toEqual(['purple'])
    expect(level.worldCeiling).toBe(-20_000)
    expect([level.playfield?.lowerBound, level.playfield?.upperBound]).toEqual([-1440, 1440])
    expect(level.cameraTopLimit).toBe(ClimbLayout.cameraTopLimit(Tree.climbLayoutTree()))
    expect(level.exit.placement).toBe('story')
    near(level.exit.reach, 272, 0.01) // half the big leaf's walkable width
    expect(level.hasElf).toBe(true)
    expect(Level.hasCourse(level)).toBe(false)
    expect(level.playerStart).toEqual({ x: -260, y: 0 })
    expect(level.elfStart).toEqual({ x: 220, y: 0 })
    expect(level.elfFacing).toBe(-1)
  })

  test('the tree starts with its story, camera, walls and wings', () => {
    const h = climbHarness()
    const game = h.game
    const story = h.story
    expect(game.camera).toBe(ClimbStory.makeCamera(story, game.level)!) // the climb's camera is the game's
    expect(story.camera.topLimit).toBe(ClimbLayout.cameraTopLimit(Tree.climbLayoutTree()))
    expect(game.sideWalls).not.toBeNull()
    expect(game.readingQuest).toBeNull()
    expect(game.story.starSwirl()).toBe(reading(h).starOrbs)
    expect(game.exit.platformDrawer).toBe(ClimbStory.exitPlatformDrawer(story)) // the door stands on the story's big leaf
    expect(h.hud.sentenceId).toBe(ClimbReading.sentence(reading(h), 0).id)
    expect(h.hud.starGoal).toBe(ClimbReading.sentence(reading(h), 0).words.length)
    expect(game.wings.owned.map((s) => s.id)).toEqual(['purple'])
    expect(game.wings.worn).toBe(true)
    expect(h.hud.wingName).toBe(WingStyle.purple.name)
    expect(game.player.ceilingY).toBe(-20_000)
    expect(game.story.phaseNames()).toEqual(ClimbStory.allPhases)
    expect(Story.phaseName(game.story)).toBe('intro')
    // Headless: no art (Swift: the placeholder perches, the stand-in tree and wings).
    expect(story.backdrop.segments).toBeNull()
    expect(story.pipWings.sheet).toBeNull()
    const standable = story.course.perches.filter((p) => Perch.standable(p)).length
    expect(game.terrain.platforms.length).toBe(standable) // every perch is in the terrain
    expect(standable).toBeGreaterThan(30)
    step(h)
    expect(game.player.flight).toBe(FlightAbility.tallTree)
    near(Game.flightGauge(game), 1, 0.001)
    expect(game.elf.x).toBeLessThan(Camera.left(viewOf(game))) // Pip walks in with her
    near(game.story.ending(), 1, 0.01) // it clears from the meadow's blur
  })

  test('the phase indexes match the names', () => {
    ClimbStory.allPhases.forEach((p, i) => {
      expect(ClimbStory.index(p)).toBe(i)
      expect(ClimbStory.phaseNames[ClimbStory.index(p)]).toBe(p)
    })
  })
})

describe('ClimbQuestTests: Pip', () => {
  test('she and Pip walk in from the left and stop in the middle at the foot of the tree', () => {
    const h = climbHarness()
    const view = viewOf(h.game)
    const player = h.game.player
    expect(player.x).toBeLessThan(Camera.left(view) - 150) // she starts off the left of the view
    expect(h.game.elf.x).toBeLessThan(Camera.left(view) - 150) // and so does Pip, ahead of her
    expect(h.game.elf.x).toBeGreaterThan(player.x)
    step(h)
    expect(player.still).toBe(true) // the controls wait
    expect(player.vx).toBeGreaterThan(0) // walking in
    run(h, 1)
    expect(h.game.elf.x).toBeGreaterThan(Camera.left(view) - 150) // Pip walks in too
    expect(until(h, 6, () => h.story.walkedIn)).toBe(true)
    run(h, 0.2)
    const v = viewOf(h.game)
    near(player.x, -260, ClimbStory.Tuning.walkInNear)
    near(h.game.elf.x, 220, Npc.Tuning.arrive) // Pip stops at his spot at the same time
    near((player.x + h.game.elf.x) / 2, v.x, 30) // the two of them in the middle of the view
    // At the foot of the trunk (Swift: `TreeBackdrop.Tuning.trunkBase` 620, the stand-in's, not ported).
    expect(Math.abs(player.x)).toBeLessThan(620 / 2)
    expect(Math.abs(h.game.elf.x)).toBeLessThan(620 / 2)
    near(v.x, view.x, 1) // the view held still while they walked in
    expect(ClimbStory.ending(h.story)).toBe(0) // the meadow's blur has cleared
  })

  test('Pip says his wings are stuck and waves while she listens', () => {
    const h = climbHarness()
    const story = h.story
    const player = h.game.player
    expect(ClimbStory.talking(story)).toBe(true)
    step(h)
    expect(player.still).toBe(true) // she listens
    expect(until(h, 6, () => story.walkedIn)).toBe(true)
    run(h, ClimbStory.Tuning.introLineAfter + 0.1)
    // Said only when its recording is in the bundle (it is once another test has read the index).
    const file = AudioMix.Voice.wingsUpTree.file
    expect(h.voice.lines.map((l) => l.name)).toEqual(Bundle.hasAudio(`${AudioMix.Voice.folder}/${file}`) ? [file] : [])
    expect(ClimbStory.pipSpeaking(story)).toBe(true)
    expect(h.game.elf.talking).toBe(true) // his mouth moves
    Game.syncHud(h.game)
    expect(h.hud.talking).toBe(true) // the HUD offers to skip the talking
    // She can't walk off while he talks.
    const x = player.x
    InputState.set(h.input, Controls.Action.right, true, InputState.InputSource.script, 1, h.now)
    run(h, 1)
    near(player.x, x, 0.5)
    InputState.set(h.input, Controls.Action.right, false, InputState.InputSource.script, 1, h.now)
    expect(until(h, AudioMix.Voice.wingsUpTree.seconds + 2, () => story.phase === 'climb')).toBe(true)
    expect(player.still).toBe(false) // off she goes
    expect(ClimbStory.talking(story)).toBe(false)
    expect(h.game.elf.talking).toBe(false)
    // He stays on the ground by the trunk.
    Player.reset(player, -200, -400, 1)
    const pipX = h.game.elf.x
    run(h, 1)
    near(h.game.elf.x, 220, Npc.Tuning.arrive)
    expect(h.game.elf.x).toBe(pipX)
    expect(h.game.elf.y).toBe(0)
  })

  test('the tree reads phrases from the grown-up\'s pool', () => {
    const pool = PhraseSettings.create(false, 2)
    for (const p of Phrases.all) if (p.id !== 'hop-on-the-pink-flower') PhraseSettings.setUsed(pool, false, p.id)
    const h = climbHarness(pool)
    const ids = ['hop-on-the-pink-flower', 'hop-on-the-flower-that-is-pink']
    expect(ids).toContain(h.hud.sentenceId)
    expect(reading(h).picks.every((c) => c.phrase.id === 'hop-on-the-pink-flower')).toBe(true) // the only phrase switched on
    skipIntro(h)
    stand(h, ClimbCourse.stopPerch(course(h), 1))
    expect(reading(h).activeStop).toBe(0)
    const read = ClimbReading.active(reading(h))!.sentence
    expect(ids).toContain(read.id)
    expect(h.hud.sentenceId).toBe(read.id)
    expect(h.hud.starGoal).toBe(read.words.length) // a star for each of its words
    expect(read.namedColor).toBe('pink')
  })

  test('a grown-up can skip Pip\'s talk', () => {
    const h = climbHarness()
    run(h, 1.2)
    expect(h.story.phase).toBe('intro')
    skipIntro(h)
    expect(h.story.phase).toBe('climb')
    expect(h.voice.skips).toBe(1)
    expect(ClimbStory.talking(h.story)).toBe(false)
    expect(h.game.player.still).toBe(false)
    ClimbStory.skipTalk(h.story)
    expect(h.voice.skips).toBe(1) // nothing more to skip
  })
})

describe('ClimbQuestTests: the hooks', () => {
  test('the story\'s hooks are called', () => {
    const h = climbHarness()
    skipIntro(h)
    const story = h.story
    const c = course(h)
    // beforePlayer: the perches drift.
    const perch = ClimbCourse.perch(c, 0)
    const before = perch.time
    step(h, 10)
    near(perch.time - before, 10 * GameLoop.dt, 0.0001) // perches move every step
    // afterPlayer: her landings are watched.
    stand(h, perch)
    expect(c.standingOn).toBe(perch)
    expect(c.fallback.history.includes(perch)).toBe(true)
    // The camera follows her up.
    run(h, 2)
    expect(viewOf(h.game).y).toBeLessThan(-335) // the climb's camera rose with her
    near(viewOf(h.game).y, ClimbCamera.framing(h.game.player.y, 0.72, 0), 30)
    // The draw slots: the backdrop replaces the parallax layers; the rest draw without trouble.
    const r = Quads.create(null)
    Quads.beginFrame(r)
    const view = viewOf(h.game)
    const drew = h.game.story.drawBackdrop(r, view, 1)
    h.game.story.drawWorld(r, view, 1)
    h.game.story.drawFront(r, view, 1)
    h.game.story.drawScreen(r, 1)
    Quads.endFrame(r)
    expect(drew).toBe(true) // the tree is drawn instead of the parallax layers
    Quads.beginFrame(r)
    Game.render(h.game, r, 1)
    Quads.endFrame(r)
    expect(r.droppedQuads + r.lostQuads).toBe(0)
    // update: the reading runs (landing on stop 1 begins it).
    stand(h, ClimbCourse.stopPerch(c, 1))
    expect(reading(h).activeStop).toBe(0)
    step(h)
    expect(h.game.player.still).toBe(true) // held for reading
    expect(story.camera.reading).toBe(true) // the reading framing
  })
})

describe('ClimbQuestTests: stop numbering', () => {
  test('stop one\'s candidates come in at the first fork', () => {
    const h = climbHarness()
    skipIntro(h)
    const layout = h.story.layout
    const c = course(h)
    stand(h, ClimbCourse.stopPerch(c, 1))
    expect(reading(h).activeStop).toBe(0) // landing on stop 1 begins reading stop 0
    expect(h.story.phase).toBe('stop')
    ClimbStory.skipReading(h.story)
    expect(until(h, 8, () => c.candidates[0].length > 0)).toBe(true)
    const brought = c.candidates[0]
    const sentence = ClimbReading.sentence(reading(h), 0)
    expect(brought.map((p) => p.look)).toEqual([...sentence.looks])
    expect(brought.map((p) => p.look)).toEqual([...ClimbSentences.stops[0].looks])
    expect(c.targets[0]).toBe(sentence.target)
    expect(brought.map((p) => p.picture)).toEqual([...sentence.pictures]) // each carries its picture
    expect(brought[sentence.target ?? 0].picture).toEqual(PhraseChoice.sight(reading(h).picks[0]))
    brought.forEach((p, i) => {
      expect(p.role).toEqual({ kind: 'candidate', stop: 1, slot: i })
      near(p.homeX, layout.stops[0].slots[i].x, 0.01)
      near(p.homeY, layout.stops[0].slots[i].y, 0.01)
      expect(p.stability).toBe(i === sentence.target ? 'stable' : 'crumbly')
    })
    expect(c.candidates[1].length).toBe(0) // nothing came in at the second fork
    expect(h.story.camera.lookUp).toBe(ClueChallenge.Tuning.lookUp) // the view looks up at them
    expect(h.game.player.still).toBe(false) // she's let go
    // The right one: the decoys of the first fork go.
    expect(until(h, 4, () => ClimbReading.phase(reading(h)) === 'choose')).toBe(true)
    const target = brought[sentence.target ?? 0]
    stand(h, target)
    expect(ClimbReading.phase(reading(h))).toBe('resolve')
    expect(h.story.rightPicks).toBe(1)
    brought.forEach((p, i) => {
      if (i !== sentence.target) expect(p.dismissed).toBe(true) // decoy i went away
    })
    expect(until(h, 3, () => h.story.stopsFinished === 1)).toBe(true)
    expect(h.story.camera.lookUp).toBe(0)
    expect(reading(h).activeStop).toBeNull()
  })

  test('every fork\'s candidates are all on screen while she chooses', () => {
    const h = climbHarness()
    skipIntro(h)
    const c = course(h)
    const camera = h.story.camera
    const span = ClosedRange.closed(0, 0)
    const show = ClosedRange.closed(0, 0)
    for (let n = 1; n <= 4; n++) {
      stand(h, ClimbCourse.stopPerch(c, n))
      ClimbStory.skipReading(h.story)
      expect(until(h, 10, () => ClimbReading.phase(reading(h)) === 'choose')).toBe(true) // stop n: she chooses
      run(h, 2.5)
      expect(h.story.phase).toBe('pick')
      expect(ClimbCourse.candidateSpan(c, n, span)).toBe(true)
      expect(camera.hasShow).toBe(true)
      expect([camera.show.lowerBound, camera.show.upperBound]).toEqual([span.lowerBound, span.upperBound])
      const v = viewOf(h.game)
      for (const p of c.candidates[n - 1]) {
        Perch.showSpan(p, show)
        expect(show.lowerBound).toBeGreaterThanOrEqual(Camera.left(v) - 0.5)
        expect(show.upperBound).toBeLessThanOrEqual(Camera.right(v) + 0.5)
        expect(p.homeY).toBeGreaterThan(Camera.top(v))
      }
      expect(h.game.player.x).toBeGreaterThanOrEqual(Camera.left(v)) // she's in view
      expect(h.game.player.x).toBeLessThanOrEqual(Camera.right(v))
      expect(v.height).toBeLessThanOrEqual(1080 * ClimbCamera.Tuning.maxZoom + 0.5)
      stand(h, c.candidates[n - 1][c.targets[n - 1] ?? 0])
      expect(until(h, 4, () => h.story.stopsFinished === n)).toBe(true) // stop n done
      expect(camera.hasShow).toBe(false) // back to following her
    }
    run(h, 3)
    near(viewOf(h.game).height, 1080, 1) // zoomed back in
  })

  test('a wrong candidate crumbles and floats her back', () => {
    const h = climbHarness()
    skipIntro(h)
    const c = course(h)
    // Climb the path for real so the landing history is what it would be.
    for (let k = 0; k < h.story.layout.stops[0].perch; k++) stand(h, ClimbCourse.perch(c, k))
    stand(h, ClimbCourse.stopPerch(c, 1))
    ClimbStory.skipReading(h.story)
    expect(until(h, 8, () => ClimbReading.phase(reading(h)) === 'choose')).toBe(true)
    const target = c.targets[0] ?? 0
    const wrong = c.candidates[0][target === 1 ? 0 : 1]
    stand(h, wrong)
    expect(h.story.wrongPicks).toBe(1)
    expect(until(h, 1, () => Perch.gone(wrong))).toBe(true) // it crumbles
    expect(until(h, 1, () => c.fallback.phase !== 'idle')).toBe(true) // and she's floated back
    expect(until(h, 4, () => c.fallback.phase === 'idle' && h.game.player.grounded)).toBe(true)
    const landed = c.standingOn
    expect(landed).not.toBeNull()
    expect(landed!.surfaceY).toBeGreaterThan(ClimbCourse.stopPerch(c, 1).surfaceY) // below the stop again
    expect(reading(h).activeStop).toBe(0) // the stop waits for the right pick
    expect(ClimbReading.phase(reading(h))).toBe('choose') // she can still choose the right one
  })
})

/** The beats the tall tree's autopilot logs, in the order the seeded run sees them. */
const TREE_BEATS = [
  'start', 'pipTalks', 'setOff', 'midClimb', 'sentenceTossed', 'sentenceUp', 'letterLit', 'wordSwiped', 'candidatesIn',
  'wrongPick', 'fallBack', 'rightPick', 'colorOrb', 'stop2', 'readingSkipped', 'stop3', 'stop4', 'stop5', 'wingsPerch',
  'onWingsPerch', 'wingsCaught', 'ceremonyAwaken', 'keepsake', 'ceremonyLift', 'doorSeen', 'onDoorLeaf', 'doorOpening',
  'walkingIn', 'flash', 'betweenWorlds', 'done',
]

describe('ClimbQuestTests: the whole level', () => {
  const kinds: [string, () => Assets.Assets][] = [['headless', () => Assets.headless()], ['with the tree\'s art', treeArtAssets]]
  test.each(kinds)('the autopilot plays the whole tree to the end, every frame drawn, then the finale (%s)', (_kind, assets) => {
    const logged: string[] = []
    const log = console.log
    console.log = (...args: unknown[]) => void logged.push(args.join(' '))
    try {
      const h = climbHarness(PhraseSettings.create(false, 1), assets())
      const pilot = ClimbAutopilot.create(false)
      const goals = new Set([0, 1, 2, 3, 4].map((n) => ClimbReading.sentence(reading(h), n).words.length))
      const starGoals = new Set<number>()
      const r = Quads.create(null)
      let frames = 0
      let quads = 0
      let lost = 0
      const draw = (game: Game.Game): void => {
        Quads.beginFrame(r)
        Game.render(game, r, 0.5)
        Quads.endFrame(r)
        frames += 1
        quads += r.quadCount
        lost += r.droppedQuads + r.lostQuads
      }
      // (Swift stops at 'completed'; this plays on to the autopilot's last beat, 4 s between worlds.)
      const finished = autopilot(h, pilot, 900, () => {
        starGoals.add(h.hud.starGoal)
        return ClimbAutopilot.finished(pilot)
      }, () => draw(h.game))
      const story = h.story
      expect(finished).toBe(true)
      expect(h.game.outcome).toBe('completed')
      expect(story.stopsFinished).toBe(5)
      expect(story.rightPicks).toBe(4)
      expect(story.wrongPicks).toBe(1)
      expect(course(h).fallback.breaks).toBeGreaterThanOrEqual(1) // the wrong one crumbled under her
      expect(story.wingsCaught).toBe(true)
      expect(story.ceremonyFinished).toBe(true)
      expect(story.pipWings.state).toBe(PipWings.State.keepsake) // Pip's wings float beside Twinkle
      expect(Wings.style(h.game.wings)?.id).toBe('purple') // she still wears her own
      expect(LevelExit.inBetween(h.game.exit)).toBe(true)
      for (const g of goals) expect(starGoals.has(g)).toBe(true) // a star per word at each stop
      expect([...ClimbAutopilot.beatsSeen(pilot)]).toEqual(TREE_BEATS)
      // Swift's own test allows 600 s; with the door patch (climbAutopilot.ts's NOTE) the whole tree,
      // 4 s between worlds included, takes about 155 s: hovering round the door again would not.
      expect(h.game.time).toBeLessThan(200)
      expect(lost).toBe(0)
      expect(quads / frames).toBeGreaterThan(20)

      // The hand-over: the finale at the foot of the tree, under its own autopilot.
      const next = LevelRegistry.next(h.game.level)!
      expect(next.id).toBe('treeFoot')
      const hud = HudModel.create(PhonicsSettings.create(), PhraseSettings.create(false, 1))
      const game = Game.create(next, assets(), hud, null, h.sound, h.voice)
      const finale = FinaleAutopilot.create(false)
      const out = Pointer.createPointerAim()
      let now = h.now
      let left = Math.trunc(120 / GameLoop.dt)
      while (left > 0 && !FinaleAutopilot.finished(finale)) {
        now += GameLoop.dt
        const aimed = FinaleAutopilot.drive(finale, game, h.input, GameLoop.dt, now, out)
        Game.step(game, GameLoop.dt, now, h.input, aimed ? out : null)
        InputState.clearEdges(h.input)
        draw(game)
        left -= 1
      }
      expect(FinaleAutopilot.finished(finale)).toBe(true)
      expect(FinaleStory.fromStory(game.story)!.phase).toBe('end')
      expect(lost).toBe(0)
      log(`[climb] the autopilot played the tall tree in ${h.game.time.toFixed(1)} s of game time, the finale in `
        + `${game.time.toFixed(1)} s; ${frames} frames drawn, ${Math.round(quads / frames)} quads a frame`)
    } finally {
      console.log = log
    }
  }, 120_000)
})
