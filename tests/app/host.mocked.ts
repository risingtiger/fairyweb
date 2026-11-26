// GameHost's load and level moves, PlayScene's move-on rule and frame, the stories' timers and the
// reading fingers, run today on stand-ins for the packages whose bodies aren't on this branch yet.
// `mock.module` replaces modules for the whole process, so this file runs alone in its own `bun`
// process (tests/app/mocked.test.ts spawns it; its name keeps `bun test` from discovering it).
import { beforeEach, describe, expect, mock, test } from 'bun:test'
import * as RealFrameDriver from '../../src/engine/core/frameDriver'
import * as GameLoop from '../../src/engine/core/gameLoop'
import { f32 } from '../../src/engine/core/math'
import * as RenderScale from '../../src/engine/core/renderScale'
import * as Quads from '../../src/engine/render/quads'
import * as AudioMixer from '../../src/engine/audio/audioMixer'
import * as VoiceQueue from '../../src/engine/audio/voiceQueue'
import * as InputState from '../../src/engine/input/inputState'
import * as Pointer from '../../src/engine/input/pointer'
import * as RealLaunch from '../../src/app/launchOptions'
import * as RealHud from '../../src/hud/hudModel'
import * as RealNpc from '../../src/game/actors/npc'
import * as RealSign from '../../src/game/reading/sentenceSign'
import * as RealReadAlong from '../../src/game/reading/readAlong'
import * as RealTurn from '../../src/game/reading/readingTurn'
import * as RealLevelExit from '../../src/game/world/levelExit'
import * as RealGame from '../../src/game/game'
import * as RealPlayer from '../../src/game/actors/player'
import * as RealPipWings from '../../src/game/climb/pipWings'
import * as Story from '../../src/game/quest/story'
import * as Meadow from '../../src/game/world/meadow'
import type * as Level from '../../src/game/world/level'
import type * as Assets from '../../src/game/assets'

const dt = GameLoop.dt
const noop = (): void => {}

// MARK: - Stand-ins

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void }
function deferred<T>(): Deferred<T> {
  let resolve: (v: T) => void = noop
  let reject: (e: unknown) => void = noop
  const promise = new Promise<T>((a, b) => {
    resolve = a
    reject = b
  })
  return { promise, resolve, reject }
}

const level = (id: string): Level.Level => ({ ...Meadow.meadow(), id, story: 'stand-in' }) as Level.Level
const L1 = level('one')
const L2 = level('two')
const loads: { level: Level.Level; d: Deferred<Assets.Assets> }[] = []
const contexts: { onDeviceLost: ((reason: string) => void) | null }[] = []
const counts = { resets: 0, stats: 0, steps: 0 }

function fakeHud(): RealHud.HudModel {
  return {
    status: { kind: 'loading' }, hintSentences: [], levels: [], levelId: '', muted: false, musicOff: false, touch: true,
    showGrownUps: false, showPhrases: false, showSounds: false, showHelp: false, showDebug: false, phonics: {}, pool: {},
    onOk: noop, onNo: noop, onSound: noop, onMusic: noop, onSkip: noop, onSkipReading: noop, onStats: noop, onLevel: noop,
  } as unknown as RealHud.HudModel
}

type FakeGame = RealGame.Game & { exitState: { inBetween: boolean } }
function fakeGame(l: Level.Level): FakeGame {
  const exitState = { inBetween: false }
  return {
    level: l, story: Story.withDefaults({ start: noop, update: noop }), onOutcome: null, outcome: null,
    exit: { stateTime: 0, inBetween: exitState }, exitState, wings: { owned: [] }, effects: { particles: { count: 0 } },
    player: { state: 'idle', x: 0, y: 0 }, readingQuest: null, pictureArt: null,
  } as unknown as FakeGame
}

// The real functions the stand-ins call, taken before `mock.module` replaces their modules' exports.
const realLaunchCreate = RealLaunch.create
const realDriverCreate = RealFrameDriver.create

const fakeHost: RealFrameDriver.Host = { now: () => 0, requestFrame: () => 1, cancelFrame: noop, visibility: null }

mock.module('../../src/app/launchOptions', () => ({ ...RealLaunch, create: (search = '') => realLaunchCreate(search) }))
mock.module('../../src/game/config/phonicsSettings', () => ({ create: () => ({}) }))
mock.module('../../src/game/pool/phraseSettings', () => ({ create: () => ({}) }))
mock.module('../../src/hud/hudModel', () => ({
  ...RealHud, create: fakeHud, resetForNewLevel: () => void (counts.resets += 1), setStats: () => void (counts.stats += 1),
}))
mock.module('../../src/game/pool/phrasePool', () => ({ sentenceOptions: () => [], choiceForId: () => null, fewGaps: { lowerBound: 2, upperBound: 4 } }))
mock.module('../../src/game/world/levelRegistry', () => ({
  all: () => [L1, L2], shortcuts: () => [], title: (l: Level.Level) => l.id, first: () => L1,
  level: (id: string) => [L1, L2].find((l) => l.id === id) ?? null, next: () => null,
}))
mock.module('../../src/engine/render/metalContext', () => ({
  create: async () => {
    const c = { renderer: null, backend: 'WebGPU', onDeviceLost: null }
    contexts.push(c)
    return c
  },
}))
mock.module('../../src/game/gameAudio', () => ({
  create: () => {
    const mixer = AudioMixer.create(null, null)
    return { mixer, music: {}, voice: VoiceQueue.create(mixer), sounds: null, sfx: null }
  },
  loadVoice: () => Promise.resolve(), start: noop, update: noop,
}))
mock.module('../../src/game/assets', () => ({
  load: (l: Level.Level) => {
    const d = deferred<Assets.Assets>()
    loads.push({ level: l, d })
    return d.promise
  },
  requiredFiles: () => [], optionalFiles: () => [],
}))
mock.module('../../src/game/game', () => ({
  ...RealGame, create: (l: Level.Level) => fakeGame(l), step: () => void (counts.steps += 1), viewWidth: () => 1440,
  syncHud: noop, padShown: () => true, render: noop,
}))
mock.module('../../src/engine/core/frameDriver', () => ({
  ...RealFrameDriver, create: (r: Parameters<typeof RealFrameDriver.create>[0], h: RealFrameDriver.Host | null = null) => realDriverCreate(r, h ?? fakeHost),
}))
mock.module('../../src/game/world/levelExit', () => ({
  ...RealLevelExit, inBetween: (e: { inBetween: { inBetween: boolean } }) => e.inBetween.inBetween,
}))
mock.module('../../src/game/clouds/cloudsStory', () => ({ fromStory: () => null }))
mock.module('../../src/game/battle/dragonStory', () => ({ fromStory: () => null }))
// The meadow's and the finale's own calls.
const waves: number[] = []
mock.module('../../src/game/actors/npc', () => ({
  ...RealNpc, lookAt: noop, setGreeting: (e: { greeting: boolean }, on: boolean) => void (e.greeting = on),
  talk: (e: { talking: boolean }, on: boolean) => void (e.talking = on), wave: (_e: unknown, s: number) => void waves.push(s),
  toss: noop, handPoint: (_e: unknown, out: { x: number; y: number }) => out, backPoint: (_e: unknown, out: { x: number; y: number }) => out,
  hop: noop, airborne: () => false, stand: noop, follow: noop, lead: () => null, startLead: noop, walkTo: () => true, flyTo: () => false,
}))
mock.module('../../src/game/actors/sidekick', () => ({ react: noop }))
mock.module('../../src/game/actors/player', () => ({ ...RealPlayer, walk: noop, levitate: noop, release: noop, hurtFrom: noop }))
mock.module('../../src/game/fx/party', () => ({ Tuning: { duration: 1.85 }, start: noop, isVisible: () => false }))
mock.module('../../src/game/fx/effects', () => ({ earnBurst: noop, tookOff: noop }))
mock.module('../../src/game/prizes/wings', () => ({ celebrate: noop }))
mock.module('../../src/game/world/obstacleCourse', () => ({ start: () => 0 }))
mock.module('../../src/game/reading/clueField', () => ({
  create: () => ({ started: false, things: [], target: null }), start: noop, update: noop, draw: noop,
}))
mock.module('../../src/game/climbReading/readingCast', () => ({ create: () => ({}) }))
mock.module('../../src/game/reading/readingTurn', () => ({
  ...RealTurn,
  create: () => ({ phase: 'idle', dissolves: true, onWordRead: null, events: null, stars: 0, currentWord: 0, mode: 'wholeSentence' }),
  preparePhrase: noop, setSettings: noop, update: noop, tossFrom: noop, starGoal: () => 4, shownSign: () => null, hide: noop,
  grownUpOk: noop, skipReading: noop,
}))
mock.module('../../src/game/climb/pipWings', () => ({
  ...RealPipWings, update: noop, reachedWearer: () => false, fasten: noop, glide: noop, startAsKeepsake: noop,
}))
type FakeSign = { settledFlag: boolean; letterHeight: number; wordCount: number; highlightWord: number }
mock.module('../../src/game/reading/sentenceSign', () => ({
  ...RealSign, update: noop, toss: noop, hide: noop, excite: noop, settled: (s: FakeSign) => s.settledFlag,
  slot: (_s: FakeSign, n: number, out: { x: number; y: number }) => {
    out.x = n * 100
    out.y = -300
    return out
  },
  wordMiddle: (_s: FakeSign, w: number, out: { x: number; y: number }) => {
    out.x = w * 200
    out.y = -300
    return out
  },
  letterAt: (_s: FakeSign, x: number) => Math.round(x / 200), word: (_s: FakeSign, n: number) => n,
  firstLetter: (_s: FakeSign, w: number) => w * 3, letterCountOfWord: () => 3,
}))
mock.module('../../src/game/reading/readAlong', () => ({ ...RealReadAlong, currentLetter: (r: { letter: number }) => r.letter }))

const GameHost = await import('../../src/app/gameHost')
const PlayScene = await import('../../src/app/playScene')
const LaunchOptions = await import('../../src/app/launchOptions')
const ReadingQuest = await import('../../src/game/quest/readingQuest')
const FinaleStory = await import('../../src/game/quest/finaleStory')
const AutoReader = await import('../../src/app/autoReader')
const FinaleAutopilot = await import('../../src/app/finaleAutopilot')

beforeEach(() => {
  guardLeft = 200000
})

type Host = Awaited<ReturnType<typeof GameHost.shared>>

/** A fresh host (the page has one, `shared()`; each test here makes its own). */
function newHost(search = ''): Host {
  return {
    hud: fakeHud(), options: LaunchOptions.create(search), ready: false, context: null, driver: null, scene: null,
    audio: null, onLoadProgress: null, onFailure: null, onFrameEnded: null, failed: false, assets: null, playing: null,
    queued: null, disposeAssets: noop, started: false, loadGeneration: 0,
  }
}
const canvas = {} as HTMLCanvasElement
/** A loop that runs away fails the test instead of hanging the process. */
let guardLeft = 0
const guard = (): true => {
  if (--guardLeft < 0) throw new Error('loop ran away')
  return true
}
const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}
const fakeAssets = (name: string): Assets.Assets => ({ name }) as unknown as Assets.Assets

/** Loads a host to ready on the stand-ins; returns it and its start level's assets. */
async function ready(search = ''): Promise<{ host: Host; a: Assets.Assets }> {
  const host = newHost(search)
  
  await GameHost.prepareAudio(host)
  
  const p = GameHost.load(host, canvas)
  await flush()
  
  const a = fakeAssets('one')
  loads.at(-1)!.d.resolve(a)
  await p
  return { host, a }
}

// MARK: - GameHost.load

describe('GameHost.load', () => {
  test('loads to ready: the scene runs inside the guarded GameScene, the HUD says ready', async () => {
    
    const { host, a } = await ready()
    expect(host.ready).toBe(true)
    expect(host.hud.status).toEqual({ kind: 'ready' })
    expect(host.driver).not.toBeNull()
    expect(host.driver!.scene).not.toBe(PlayScene.gameScene(host.scene!))
    expect(host.playing).toBe(a)
    expect(host.hud.levels.map((l) => l.id)).toEqual(['one', 'two'])
  })

  test('B1: the GPU lost while the level loads: load stops there, the error stays, nothing starts', async () => {
    const host = newHost()
    const failures: [string, boolean][] = []
    host.onFailure = (m, lost) => void failures.push([m, lost])
    await GameHost.prepareAudio(host)
    const p = GameHost.load(host, canvas)
    await flush()
    contexts.at(-1)!.onDeviceLost!('test')
    loads.at(-1)!.d.resolve(fakeAssets('late'))
    await p
    expect(host.failed).toBe(true)
    expect(host.ready).toBe(false)
    expect(host.driver).toBeNull()
    expect(host.hud.status).toEqual({ kind: 'error', message: 'The graphics stopped working (test). Tap to reload.' })
    expect(failures).toEqual([['The graphics stopped working (test). Tap to reload.', true]])
  })

  test('a load that fails shows the HUD\'s error; a second load call does nothing', async () => {
    const host = newHost()
    await GameHost.prepareAudio(host)
    const p = GameHost.load(host, canvas)
    await flush()
    loads.at(-1)!.d.reject(new Error('A file the game needs is missing: x.'))
    await p
    expect(host.hud.status).toEqual({ kind: 'error', message: 'A file the game needs is missing: x.' })
    expect(host.ready).toBe(false)
    const n = loads.length
    await GameHost.load(host, canvas)
    expect(loads.length).toBe(n)
  })

  test('load needs the audio made first (prepareAudio)', async () => {
    expect(GameHost.load(newHost(), canvas)).rejects.toThrow('prepareAudio')
  })
})

// MARK: - Freeing textures across level moves (m3)

describe('level moves free the right textures', () => {
  const swap = (host: Host): void => PlayScene.frameBegan(host.scene!, GameLoop.create(), dt)

  test('normal move on (here a grown-up\'s jump, taking over at once): the playing level\'s go at the swap', async () => {
    const { host, a } = await ready()
    const freed: [unknown, unknown][] = []
    host.disposeAssets = (x, n) => void freed.push([x, n])
    host.hud.onLevel('two')
    await flush()
    const b = fakeAssets('two')
    loads.at(-1)!.d.resolve(b)
    await flush()
    expect(host.queued).toBe(b)
    expect(freed).toEqual([])
    const resets = counts.resets
    swap(host)
    expect(counts.resets).toBe(resets + 1)
    expect(host.scene!.game.level.id).toBe('two')
    expect(freed).toEqual([[a, b]])
    expect([host.playing, host.queued]).toEqual([b, null])
  })

  test('a jump while one is queued: the superseded one goes (but what the new one holds), then the playing one at the swap', async () => {
    const { host, a } = await ready()
    const freed: [unknown, unknown][] = []
    host.disposeAssets = (x, n) => void freed.push([x, n])
    host.scene!.nextLevelNow = false
    host.hud.onLevel('two')
    await flush()
    const b = fakeAssets('b')
    loads.at(-1)!.d.resolve(b)
    await flush()
    host.hud.onLevel('one')
    await flush()
    const c = fakeAssets('c')
    loads.at(-1)!.d.resolve(c)
    await flush()
    expect(freed).toEqual([[b, c]])
    swap(host)
    expect(freed).toEqual([[b, c], [a, c]])
  })

  test('two jumps in flight: the first, finishing late, is dropped and freed', async () => {
    const { host } = await ready()
    const freed: [unknown, unknown][] = []
    host.disposeAssets = (x, n) => void freed.push([x, n])
    host.hud.onLevel('two')
    await flush()
    const first = loads.at(-1)!
    host.hud.onLevel('one')
    await flush()
    const second = loads.at(-1)!
    const c = fakeAssets('c')
    second.d.resolve(c)
    await flush()
    const b = fakeAssets('b')
    first.d.resolve(b)
    await flush()
    expect(freed).toEqual([[b, c]])
    expect(host.queued).toBe(c)
  })
})

// MARK: - PlayScene's move-on rule, step and frame

describe('PlayScene', () => {
  const scene = (search = ''): ReturnType<typeof PlayScene.create> => {
    const s = PlayScene.create(fakeGame(L1), fakeHud(), null, LaunchOptions.create(search))
    PlayScene.queueNextLevel(s, false, () => fakeGame(L2))
    return s
  }

  test('she floats between worlds 3.5 s (420 steps in Float; 421 in doubles) before the next level may take over', () => {
    const s = scene()
    const g = s.game as FakeGame
    g.exitState.inBetween = true
    let t = 0
    let n = 0
    while (guard() && !PlayScene.readyToMoveOn(s)) {
      t = Math.fround(t + Math.fround(dt))
      g.exit.stateTime = t
      n += 1
    }
    expect(n).toBe(420)
  })

  test('or the story faded right out; a whiteout counts once the level has an outcome; never while nothing waits', () => {
    const s = scene()
    let ending = 0
    let whiteout = 0
    ;(s.game as { story: Story.Story }).story = Story.withDefaults({ start: noop, update: noop, ending: () => ending, whiteout: () => whiteout })
    expect(PlayScene.readyToMoveOn(s)).toBe(false)
    ending = 1
    expect(PlayScene.readyToMoveOn(s)).toBe(true)
    ending = 0
    whiteout = 1
    expect(PlayScene.readyToMoveOn(s)).toBe(false)
    s.game.outcome = 'completed'
    expect(PlayScene.readyToMoveOn(s)).toBe(true)
    s.nextLevel = null
    expect(PlayScene.readyToMoveOn(s)).toBe(false)
  })

  test('the autopilot must have finished; asked for now, it takes over wherever she is', () => {
    const s = scene()
    let done = false
    s.autopilot = { holding: () => false, drive: () => false, beatsSeen: () => new Set(), finished: () => done }
    s.game.outcome = 'completed'
    ;(s.game as { story: Story.Story }).story = Story.withDefaults({ start: noop, update: noop, whiteout: () => 1 })
    expect(PlayScene.readyToMoveOn(s)).toBe(false)
    done = true
    expect(PlayScene.readyToMoveOn(s)).toBe(true)
    const t = scene()
    expect(PlayScene.readyToMoveOn(t)).toBe(false)
    t.nextLevelNow = true
    expect(PlayScene.readyToMoveOn(t)).toBe(true)
  })

  test('at the swap the render scale starts over, paused 1 s while the new level uploads', () => {
    const s = scene()
    s.driver = realDriverCreate(Quads.create(null), fakeHost)
    s.renderScale = RenderScale.create(null)
    s.nextLevelNow = true
    for (let i = 0; i < 45; i++) RenderScale.update(s.renderScale, 0.05)
    expect(s.renderScale.scale).toBe(0.85)
    PlayScene.frameBegan(s, GameLoop.create(), dt)
    expect(s.game.level.id).toBe('two')
    expect([s.renderScale.scale, s.renderScale.paused]).toEqual([1, true])
  })

  test('a beat pause holds the step: no Game.step', () => {
    const s = scene()
    let hold = true
    s.autopilot = { holding: () => hold, drive: () => false, beatsSeen: () => new Set(), finished: () => false }
    const before = counts.steps
    PlayScene.step(s, dt, 1)
    expect(counts.steps).toBe(before)
    hold = false
    PlayScene.step(s, dt, 2)
    expect(counts.steps).toBe(before + 1)
  })

  test('the autopilot\'s aim replaces the finger\'s', () => {
    const s = scene()
    const seen: { aim: Pointer.PointerAim | null } = { aim: null }
    mock.module('../../src/game/game', () => ({
      ...RealGame, create: (l: Level.Level) => fakeGame(l), viewWidth: () => 1440, syncHud: noop, padShown: () => true,
      render: noop, step: (_g: unknown, _dt: number, _now: number, _input: unknown, aim: Pointer.PointerAim | null) => void (seen.aim = aim),
    }))
    s.autopilot = {
      holding: () => false, beatsSeen: () => new Set(), finished: () => false,
      drive: (_g, _i, _dt, _now, out) => {
        out.x = 7
        out.pressed = true
        return true
      },
    }
    PlayScene.step(s, dt, 1)
    expect(seen.aim).toBe(s.pilotAim)
    expect(s.pilotAim.x).toBe(7)
    mock.module('../../src/game/game', () => ({
      ...RealGame, create: (l: Level.Level) => fakeGame(l), step: () => void (counts.steps += 1), viewWidth: () => 1440,
      syncHud: noop, padShown: () => true, render: noop,
    }))
  })

  test('?skipTalk skips a talking phase 1 s in (121 steps in Float)', () => {
    const s = scene('?skipTalk')
    let skips = 0
    let t = 0
    ;(s.game as { story: Story.Story }).story = Story.withDefaults({
      start: noop, update: noop, talking: () => true, phaseTime: () => t, skipTalk: () => void (skips += 1),
    })
    let n = 0
    while (guard() && skips === 0) {
      t = Math.fround(t + Math.fround(dt))
      n += 1
      PlayScene.step(s, dt, n)
    }
    expect(n).toBe(121)
    const quiet = scene()
    ;(quiet.game as { story: Story.Story }).story = Story.withDefaults({
      start: noop, update: noop, talking: () => true, phaseTime: () => 5, skipTalk: () => void (skips += 1),
    })
    PlayScene.step(quiet, dt, 1)
    expect(skips).toBe(1)
  })

  test('the stats overlay refreshes every 0.25 s, only while it shows', () => {
    const s = scene()
    s.driver = realDriverCreate(Quads.create(null), fakeHost)
    const before = counts.stats
    s.statsClock = -1
    PlayScene.frameEnded(s)
    expect(counts.stats).toBe(before)
    s.hud.showDebug = true
    PlayScene.frameEnded(s)
    PlayScene.frameEnded(s)
    expect(counts.stats).toBe(before + 1)
    s.statsClock -= PlayScene.Tuning.statsEvery
    PlayScene.frameEnded(s)
    expect(counts.stats).toBe(before + 2)
  })
})

// MARK: - The meadow's timers (in Float, on the step iOS changes phase)

describe('ReadingQuest\'s timers', () => {
  const quest = (): { q: ReturnType<typeof ReadingQuest.create>; turn: { phase: string } } => {
    const player = { x: 100, y: 0, grounded: true, still: false, facing: 1 }
    const cast = {
      player, elf: { x: 100, greeting: false, talking: false }, star: {}, course: { fieldX: 0 }, wall: { wallX: 0 },
      charms: [], exit: {}, effects: {}, party: {}, sound: null, voice: null,
    } as unknown as Parameters<typeof ReadingQuest.create>[0]
    const q = ReadingQuest.create(cast, { phrase: { id: 'x' } } as never)
    return { q, turn: q.turn as unknown as { phase: string } }
  }
  const view = Story.createQuestView(0, -335, 1440)
  const stepsUntil = (q: ReturnType<typeof ReadingQuest.create>, phase: string): number => {
    let n = 0
    while (guard() && q.phase !== phase && n < 100000) {
      ReadingQuest.update(q, dt, n * dt, view, null, null)
      n += 1
    }
    return n
  }

  test('the hello lasts 23.15 s: 2779 steps; her reply 3.12 s: 375 steps', () => {
    const { q } = quest()
    ReadingQuest.update(q, dt, 0, view, null, null)
    expect(q.phase).toBe('hello')
    expect(stepsUntil(q, 'reply')).toBe(2779)
    expect(stepsUntil(q, 'toss')).toBe(375)
  })

  test('skipping the hello: he waves 15 s more and the hello is over at once', () => {
    const { q } = quest()
    ReadingQuest.update(q, dt, 0, view, null, null)
    waves.length = 0
    ReadingQuest.skipTalk(q)
    expect(waves).toEqual([ReadingQuest.Tuning.waveAfterHello])
    expect(waves[0]).toBe(15)
    expect(q.phaseTime).toBe(f32(23.15))
    ReadingQuest.update(q, dt, 1, view, null, null)
    expect(q.phase).toBe('reply')
  })

  test('the party lasts 1.85 s: 223 steps', () => {
    const { q, turn } = quest()
    q.phase = 'toss'
    turn.phase = 'allRead'
    ReadingQuest.update(q, dt, 0, view, null, null)
    expect(q.phase as string).toBe('party')
    expect(stepsUntil(q, 'lead')).toBe(223)
  })

  test('his line about the wings 4.6 s: 552 steps; her answer 6.70 s: 805 (804 in doubles); the walk off ends 624 steps in', () => {
    const { q } = quest()
    let ended = 0
    q.events = { storyStars: noop, storySentence: noop, storyWingsFound: noop, storyShowExit: noop, storyShowExitAt: noop,
      storyEnded: () => void (ended += 1) }
    q.phase = 'wingsTalk'
    q.phaseTime = 0
    q.walkedOver = true
    expect(stepsUntil(q, 'wingsReply')).toBe(552)
    expect(stepsUntil(q, 'walkOff')).toBe(805)
    let n = 0
    while (guard() && ended === 0) {
      ReadingQuest.update(q, dt, n * dt, view, null, null)
      n += 1
    }
    expect(n).toBe(624)
    expect(q.ending).toBe(1)
  })
})

// MARK: - The finale's timers

describe('FinaleStory\'s timers', () => {
  const finale = (): ReturnType<typeof FinaleStory.create> => ({
    player: { x: -80, y: 0, levitating: false, grounded: true, still: false, facing: 1 }, elf: { x: 300, y: 0, talking: false },
    star: {}, wings: {}, effects: {}, party: {}, sound: null, voice: null, camera: {}, backdrop: {}, pipWings: { excitement: 0 },
    answers: { settledFlag: false, wordCount: 2, highlightWord: -1 }, events: null, phase: 'arrive', phaseTime: 0, clock: 0,
    answer: -1, ending: 0, game: null, settledFor: 0, lineEnds: -Infinity, lastNow: 0, lastPress: -Infinity,
    herFrom: { x: 0, y: 0 }, pipFrom: { x: 0, y: 0 }, flyTime: 0, point: { x: 0, y: 0 }, levelCamera: null, storyRecord: null,
  }) as unknown as ReturnType<typeof FinaleStory.create>
  const view = Story.createQuestView(70, -470, 1440)
  const stepsUntil = (f: ReturnType<typeof FinaleStory.create>, phase: string): number => {
    let n = 0
    while (guard() && f.phase !== phase && n < 100000) {
      FinaleStory.update(f, dt, n * dt, view, null, null)
      n += 1
    }
    return n
  }

  test('his wings set off 0.5 s after she lands: 61 steps (60 in doubles); his line 1 s into the party: 121', () => {
    const f = finale()
    expect(stepsUntil(f, 'gift')).toBe(61)
    f.phase = 'party'
    f.phaseTime = 0
    expect(stepsUntil(f, 'thanks')).toBe(121)
  })

  test('the answers 0.3 s after his 6.92 s line: 867 steps; lift-off 0.8 s before her 5.64 s answer ends: 581; the end 420 steps on', () => {
    const f = finale()
    f.phase = 'thanks'
    f.clock = 0
    f.lineEnds = f32(6.92)
    expect(stepsUntil(f, 'choose')).toBe(867)
    f.phase = 'yes'
    f.clock = 0
    f.lineEnds = f32(5.64)
    expect(FinaleStory.talking(f)).toBe(true)
    expect(stepsUntil(f, 'flyOff')).toBe(581)
    expect(stepsUntil(f, 'end')).toBe(420)
    expect(f.ending).toBe(1)
  })
})

// MARK: - The reading fingers and the finale's taps

describe('AutoReader', () => {
  test('taps the letter 0.25 s in (30 steps in Float; 31 in doubles), holds 0.55 s, then the ok 0.15 s later (18)', () => {
    const auto = AutoReader.create()
    const reader = { step: 'sounds', word: 0, letter: 1, lit: -1, swipes: 0 } as unknown as RealReadAlong.ReadAlong
    const sign = { letterHeight: 100 } as unknown as RealSign.SentenceSign
    const stream = { reach: 0 } as unknown as Parameters<typeof AutoReader.read>[3]
    const out = Pointer.createPointerAim()
    let oks = 0
    const beats: string[] = []
    const ok = (): void => void (oks += 1)
    const beat = (b: string): void => void beats.push(b)
    const step = (n: number): boolean => AutoReader.read(auto, reader, sign, stream, dt, n * dt, ok, beat, out)
    let n = 1
    while (guard() && !step(n)) n += 1
    expect(n).toBe(30)
    expect([out.x, out.y, out.pressX, out.pressY, out.pressed]).toEqual([100, -285, 100, -285, true])
    let held = 1
    ;(stream as { reach: number }).reach = 1
    ;(reader as { lit: number }).lit = 1
    while (guard() && step(++n)) held += 1
    expect(new Set(beats)).toEqual(new Set(['letterLit']))
    expect(held).toBe(67)
    let wait = 0
    while (guard() && oks === 0) {
      step(++n)
      wait += 1
    }
    expect(wait).toBe(18)
  })

  test('swipes the word from its first letter to its last over 0.5 s, then the ok 0.5 s later', () => {
    const auto = AutoReader.create()
    const reader = { step: 'word', word: 1, letter: 0, lit: -1, swipes: 0 } as unknown as RealReadAlong.ReadAlong
    const sign = { letterHeight: 100 } as unknown as RealSign.SentenceSign
    const stream = { reach: 0 } as unknown as Parameters<typeof AutoReader.read>[3]
    const out = Pointer.createPointerAim()
    let oks = 0
    const xs: number[] = []
    let n = 0
    for (; n < 400 && oks === 0; n++) {
      if (AutoReader.read(auto, reader, sign, stream, dt, n * dt, () => void (oks += 1), noop, out)) xs.push(out.x)
      if (xs.length > 0 && !out.pressed) break
    }
    expect(xs[0]).toBe(300)
    expect(Math.max(...xs)).toBe(500)
  })
})

describe('FinaleAutopilot\'s taps', () => {
  test('"No" 0.8 s after the answers settle (97 steps), "Yes" at 1.6 s (193), each held 0.25 s', () => {
    const answers = { settledFlag: true, wordCount: 2, highlightWord: -1 }
    const finale = { phase: 'choose', phaseTime: 0, ending: 0, answer: -1, storyRecord: null, answers } as unknown as ReturnType<typeof FinaleStory.create>
    const game = { story: FinaleStory.story(finale), player: { x: 0, y: 0 }, time: 0 } as unknown as RealGame.Game
    const pilot = FinaleAutopilot.create(false)
    const out = Pointer.createPointerAim()
    const taps: [number, number][] = []
    let wasDown = false
    for (let n = 1; n <= 220; n++) {
      const down = FinaleAutopilot.drive(pilot, game, InputState.create(17), dt, n * dt, out)
      if (down && !wasDown) taps.push([n, out.x])
      if (down && out.x === 200) finale.answer = 1
      wasDown = down
    }
    expect(taps).toEqual([[97, 200], [193, 0]])
  })
})

