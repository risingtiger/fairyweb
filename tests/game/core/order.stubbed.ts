// Port of LevelSeamTests.swift's testTheHooksAreCalledInTheDocumentedOrder, widened to every call:
// `Game.step` and `Game.render` make exactly Game.swift's calls in exactly its order — for a level with
// a course (the meadow's way: the left wall, the elf), a level with a playfield, its own backdrop and
// its own camera, and between worlds — and her nine moves and the course's two events become exactly
// Game.swift's effects, sounds and Twinkle's reactions. Also the pad rule and the wings button.
//
// Every module the game calls (the cast, the spectacle, the world, the renderer's view switches, the
// parallax background) is a stand-in that records its name and arguments; Game itself is real. Module
// mocks are process-wide, so this file runs in its own process (order.test.ts spawns
// `bun test ./tests/game/core/order.stubbed.ts`).
import { beforeEach, expect, mock, test } from 'bun:test'

type Entry = (string | number | boolean | null)[]
const log: Entry[] = []
const names = (): string[] => log.map((e) => e[0] as string)
const prim = (a: unknown[]): (string | number | boolean | null)[] =>
  a.filter((x): x is string | number | boolean | null => x === null || ['string', 'number', 'boolean'].includes(typeof x))
const noop = (): void => {}

/** The real module with `fns` replaced by recorders named `<tag>.<fn>` (each returning what `fns` gives). */
async function stand<T extends object>(path: string, tag: string, fns: Record<string, (...args: never[]) => unknown>): Promise<T> {
  const real = (await import(path)) as T
  const out: Record<string, unknown> = { ...(real as Record<string, unknown>) }
  for (const [name, fn] of Object.entries(fns)) {
    out[name] = (...args: never[]) => {
      if (!QUIET.has(`${tag}.${name}`)) log.push([`${tag}.${name}`, ...prim(args)])
      return fn(...args)
    }
  }
  mock.module(path, () => out)
  return real
}
/** Questions the game asks (not things it does): asked, not recorded. */
const QUIET = new Set(['exit.inBetween', 'ceremony.busy', 'ceremony.cameraY', 'wings.bodyLift', 'wings.flight', 'wings.style',
  'player.flightFraction', 'charm.currentY', 'player.create', 'player.createSheet', 'npc.create', 'npc.createSheets',
  'sidekick.create', 'wings.create', 'charm.create', 'effects.create', 'party.create', 'ceremony.create', 'objectArt.create',
  'meadowArt.create', 'skyAtlas.create', 'skySightArt.load', 'readingQuest.fromStory', 'wingStyle.named', 'story.setQuestViewCamera',
  'exit.create', 'course.create', 'leftWall.create', 'sideWalls.create', 'door.create', 'space.create', 'wardrobe.create'])

type P = { x: number; y: number; vx: number; facing: number; still: boolean; flying: boolean; levitating: boolean; idleTime: number
  hidden: boolean; flightLeft: number; grounded: boolean; ceilingY: number; events: unknown; pose: { x: number; feetY: number } }
const player = (): P => ({ x: 100, y: 0, vx: 0, facing: 1, still: false, flying: false, levitating: false, idleTime: 1, hidden: false,
  flightLeft: 3, grounded: true, ceilingY: -2160, events: null, pose: { x: 0, feetY: 0 } })
let atDoor = false
let between = false

await stand('../../../src/game/actors/player', 'player', {
  create: player, createSheet: player, reset: (p: P, x: number, y: number) => Object.assign(p, { x, y }), setFlight: noop,
  step: noop, updatePose: noop, drawShadow: noop, drawBody: noop, flightFraction: () => 1,
})
await stand('../../../src/game/actors/npc', 'npc', {
  create: (x: number) => ({ x, y: 0, herIdle: 0 }), createSheets: (x: number) => ({ x, y: 0, herIdle: 0 }), update: noop,
  drawShadow: noop, draw: noop,
})
await stand('../../../src/game/actors/sidekick', 'star', {
  create: () => ({ x: 0, y: 0, onTrail: null }), reset: noop, update: noop, updatePose: noop, draw: noop, react: noop,
})
const WingStyle = await import('../../../src/game/prizes/wingStyle')
await stand('../../../src/game/prizes/wingStyle', 'wingStyle', { named: (id: string) => WingStyle.all.find((s) => s.id === id) ?? null })
type W = { owned: unknown[]; worn: boolean; onFlap: unknown }
await stand('../../../src/game/prizes/wings', 'wings', {
  create: (): W => ({ owned: [], worn: false, onFlap: null }),
  earn: (w: W) => Object.assign(w, { owned: [WingStyle.purple], worn: true }) !== null, art: () => null, flight: () => null,
  update: noop, bodyLift: () => 0, draw: noop, celebrate: noop, cycle: (w: W) => (w.worn = !w.worn) || true, style: () => WingStyle.purple,
})
await stand('../../../src/game/prizes/wingCharm', 'charm', {
  create: (style: unknown, x: number, y: number) => ({ style, x, y, flying: false, hidden: false, collected: false, excitement: null,
    onCollected: null }),
  update: noop, draw: noop, currentY: () => 0,
})
const ParticlePool = await import('../../../src/engine/fx/particlePool')
await stand('../../../src/game/fx/effects', 'effects', {
  create: () => ({ particles: ParticlePool.create(8), time: 0, showsMotes: true }), headAt: noop, update: noop, updateMotes: noop,
  draw: noop, trail: noop, poof: noop, jumped: noop, landed: noop, stepped: noop, attacked: noop, capture: noop, cast: noop, hurt: noop,
  tookOff: noop, wingsTired: noop,
})
await stand('../../../src/game/fx/party', 'party', { create: () => ({}), update: noop, drawBehind: noop, drawFront: noop })
await stand('../../../src/game/fx/ceremony', 'ceremony', {
  create: () => ({}), busy: () => false, cameraY: () => null, update: noop, drawBehind: noop, drawFront: noop,
})
await stand('../../../src/game/fx/objectArt', 'objectArt', { create: () => null, installSkins: noop })
await stand('../../../src/game/reading/meadowArt', 'meadowArt', { create: () => null })
await stand('../../../src/game/clouds/skyAtlas', 'skyAtlas', { create: () => null })
await stand('../../../src/game/pool/skySightArt', 'skySightArt', { load: () => null })
await stand('../../../src/game/quest/readingQuest', 'readingQuest', { fromStory: () => null })
type V = { x: number; y: number; width: number; height: number }
await stand('../../../src/game/quest/story', 'story', {
  setQuestViewCamera: (out: V, v: V) => Object.assign(out, { x: v.x, y: v.y, width: v.width, height: v.height }),
})
await stand('../../../src/game/fx/starOrbs', 'orbs', { draw: noop })
await stand('../../../src/game/adapters/ceremonyWardrobe', 'wardrobe', { update: noop })
await stand('../../../src/hud/hudModel', 'hud', { setFlight: noop, setStars: noop, setStarGoal: noop })
await stand('../../../src/game/world/obstacleCourse', 'course', {
  update: noop, rescue: noop, drawBeneath: noop, drawBehind: noop, drawFront: noop,
})
await stand('../../../src/game/world/levelExit', 'exit', {
  update: noop, direct: noop, drawBehind: noop, drawFlash: noop, drawBetween: noop, inBetween: () => between,
  tryOpen: () => atDoor, appear: noop, appearAt: noop,
})
await stand('../../../src/game/fx/orbDoor', 'door', { create: () => ({ open: 0, hint: 0, glare: 0, time: 0, art: null }) })
await stand('../../../src/game/fx/betweenWorlds', 'space', { create: () => ({ time: 0 }) })
await stand('../../../src/game/world/leftWall', 'leftWall', { update: noop, draw: noop })
await stand('../../../src/game/world/sideWalls', 'sideWalls', { update: noop, draw: noop })
await stand('../../../src/engine/render/parallaxBackground', 'background', {
  draw: (_bg: unknown, r: unknown, _v: unknown, _holes: unknown, beneath: (r: unknown) => void) => beneath(r),
})
await stand('../../../src/engine/render/quads', 'quads', {
  setView: noop, setViewCamera: noop, screenWidth: () => 1440,
  shape: (_r: unknown, shape: number) => shape,
})

const Game = await import('../../../src/game/game')
const Assets = await import('../../../src/game/assets')
const Level = await import('../../../src/game/world/level')
const Meadow = await import('../../../src/game/world/meadow')
const InputState = await import('../../../src/engine/input/inputState')
const Controls = await import('../../../src/game/config/controls')
const BetweenWorlds = await import('../../../src/game/fx/betweenWorlds')
const FlightAbility = await import('../../../src/game/prizes/flightAbility')
const Color = await import('../../../src/engine/render/color')
type StoryT = import('../../../src/game/quest/story').Story
type GameT = import('../../../src/game/game').Game
type CameraTarget = import('../../../src/engine/render/camera').CameraTarget
type Quads = import('../../../src/engine/render/quads').Quads

/** A story recording every hook (as LevelSeamTests' FakeStory), with its own camera when asked. */
function fakeStory(opts: { backdrop: boolean; camera: boolean; pad?: boolean }): StoryT {
  const hook = (name: string, value?: unknown) => (...args: unknown[]) => {
    log.push([`story.${name}`, ...prim(args)])
    return value
  }
  const camera = {
    centre: (out: { x: number; y: number }) => out,
    update: (_dt: number, t: CameraTarget) => log.push(['camera.update', t.x]),
    frame: (_a: number, aspect: number, out: V) => Object.assign(out, { x: 0, y: -500, width: 1080 * aspect, height: 1080 }),
    reset: noop,
  }
  const orbs = {}
  return {
    start: hook('start') as StoryT['start'], update: hook('update') as StoryT['update'],
    makeCamera: (() => {
      log.push(['story.makeCamera'])
      return opts.camera ? camera : null
    }) as StoryT['makeCamera'],
    starSwirl: () => orbs as never, beforePlayer: hook('beforePlayer') as StoryT['beforePlayer'],
    afterPlayer: hook('afterPlayer') as StoryT['afterPlayer'],
    cameraTarget: ((base: CameraTarget, out: CameraTarget) => {
      log.push(['story.cameraTarget'])
      return Object.assign(out, base, { x: base.x + 100 })
    }) as StoryT['cameraTarget'],
    drawBackdrop: hook('drawBackdrop', opts.backdrop) as StoryT['drawBackdrop'], drawWorld: hook('drawWorld') as StoryT['drawWorld'],
    drawWorldAlpha: hook('drawWorldAlpha') as StoryT['drawWorldAlpha'], drawFront: hook('drawFront') as StoryT['drawFront'],
    drawScreen: hook('drawScreen') as StoryT['drawScreen'], phaseNames: () => ['climb', 'read'], phaseIndex: () => 1,
    phaseTime: () => 0.5, talking: () => false, skipTalk: noop, grownUpOk: noop, grownUpNo: noop, canSkipReading: () => true,
    skipReading: noop, confirmReading: noop, readingMode: () => 'wholeSentence', wantsPad: () => opts.pad ?? false,
    musicSet: () => null, musicHushed: () => false, ending: () => 0, whiteout: () => 0,
    attacked: hook('attacked') as StoryT['attacked'], captured: hook('captured') as StoryT['captured'],
  }
}

const sound = { play: (name: string, volume: number, rate: number) => log.push(['sound', name, volume, rate]) }
const r = { clearColor: Color.WHITE } as unknown as Quads

function courseGame(): GameT {
  const level = Level.create({ ...Meadow.meadow(), charms: [{ style: 'purple', x: 270, y: -740 }, { style: 'rainbow', x: 760, y: -750 }] })
  return Game.create(level, Assets.headless(), null, null, sound, null, () => fakeStory({ backdrop: false, camera: false }))
}

function playfieldGame(pad = false): GameT {
  const level = Level.create({
    id: 'seam-test', world: 'test', skyColor: Color.rgb(10, 20, 30), restY: -335, layers: [], playerStart: { x: -260, y: 0 },
    playerFacing: 1, story: 'fake', makeStory: () => { throw new Error('unused') },
    exit: Level.createExitDef({ swing: 0, period: 7, placement: 'story', arriveDrop: 300, arriveTime: 1, reach: 272 }),
    startWings: ['purple'], flight: FlightAbility.create(-20000, 2.2), worldCeiling: -20000,
    playfield: { lowerBound: -1440, upperBound: 1440 }, hasElf: false,
  })
  return Game.create(level, Assets.headless(), null, null, sound, null, () => fakeStory({ backdrop: true, camera: true, pad }))
}

beforeEach(() => {
  log.length = 0
  atDoor = false
  between = false
})

const COURSE_STEP = ['story.beforePlayer', 'course.update', 'exit.update', 'player.setFlight', 'player.step', 'course.rescue',
  'story.afterPlayer', 'leftWall.update', 'wings.update', 'wardrobe.update', 'star.update', 'charm.update', 'charm.update',
  'story.update', 'exit.direct', 'npc.update', 'effects.headAt', 'effects.update', 'story.cameraTarget', 'effects.updateMotes',
  'ceremony.update', 'party.update']

test('the documented hooks, in order (LevelSeamTests.testTheHooksAreCalledInTheDocumentedOrder)', () => {
  const game = playfieldGame()
  expect(names().filter((n) => n.startsWith('story.') && n !== 'story.setQuestViewCamera')).toEqual(['story.makeCamera', 'story.start'])
  log.length = 0
  Game.step(game, 1 / 120, 1000, null, null)
  expect(names().filter((n) => n.startsWith('story.') || n === 'camera.update')).toEqual(
    ['story.beforePlayer', 'story.afterPlayer', 'story.update', 'story.cameraTarget', 'camera.update'])
  log.length = 0
  Game.render(game, r, 0.5)
  expect(names().filter((n) => n.startsWith('story.'))).toEqual(['story.drawBackdrop', 'story.drawWorld', 'story.drawFront', 'story.drawScreen'])
})

test('a step of a level with a course: every call, in Game.swift\'s order', () => {
  const game = courseGame()
  log.length = 0
  Game.step(game, 1 / 120, 1000, null, null)
  expect(names()).toEqual(COURSE_STEP)
})

test('a step of a level with a playfield and its own camera: side walls, no course, no elf', () => {
  const game = playfieldGame()
  log.length = 0
  Game.step(game, 1 / 120, 1000, null, null)
  expect(names()).toEqual(['story.beforePlayer', 'exit.update', 'player.setFlight', 'player.step', 'story.afterPlayer',
    'sideWalls.update', 'wings.update', 'wardrobe.update', 'star.update', 'story.update', 'exit.direct', 'effects.headAt',
    'effects.update', 'story.cameraTarget', 'camera.update', 'effects.updateMotes', 'ceremony.update', 'party.update'])
  expect(log.find((e) => e[0] === 'camera.update')![1]).toBe(game.player.x + 100)
})

test('the wings button: after the walls, before the wings step, with a poof behind and above her', () => {
  const game = courseGame()
  const input = InputState.create(Controls.ACTION_COUNT)
  InputState.set(input, Controls.Action.wings, true, InputState.InputSource.script, 1, 1000)
  log.length = 0
  Game.step(game, 1 / 120, 1000, input, null)
  const n = names()
  expect(n.slice(n.indexOf('leftWall.update'), n.indexOf('wings.update') + 1)).toEqual(['leftWall.update', 'wings.cycle', 'effects.poof',
    'wings.update'])
  const p = game.player
  expect(log.find((e) => e[0] === 'effects.poof')!.slice(1)).toEqual([p.x - p.facing * 40, p.y - 150])
})

const COURSE_FRAME = ['objectArt.installSkins', 'quads.screenWidth', 'story.drawBackdrop', 'background.draw', 'course.drawBeneath', 'quads.setViewCamera',
  'course.drawBehind', 'exit.drawBehind', 'party.drawBehind', 'charm.draw', 'charm.draw', 'story.drawWorld', 'npc.drawShadow',
  'npc.draw', 'ceremony.drawBehind', 'player.updatePose', 'player.drawShadow', 'star.updatePose', 'orbs.draw', 'star.draw',
  'wings.draw', 'player.drawBody', 'course.drawFront', 'story.drawFront', 'orbs.draw', 'leftWall.draw', 'effects.draw',
  'ceremony.drawFront', 'party.drawFront', 'exit.drawFlash', 'quads.screenWidth', 'quads.setView', 'story.drawScreen']

test('a frame of a level with a course: every draw, in Game.swift\'s order (ARCHITECTURE "Draw order")', () => {
  const game = courseGame()
  log.length = 0
  Game.render(game, r, 0.5)
  expect(names()).toEqual(COURSE_FRAME)
  expect(log.filter((e) => e[0] === 'orbs.draw').map((e) => e[e.length - 1])).toEqual(['back', 'front'])
  expect(r.clearColor).toBe(game.level.skyColor)
  log.length = 0
  Game.render(game, r, 0.5)
  expect(names()[1]).toBe('story.drawBackdrop') // the skins are installed once
})

test('her flight warning: the halo and rings behind her wings, the sparkles in front of her', () => {
  const game = courseGame()
  Object.assign(game.player, { flying: true, flightLeft: 0.4 })
  game.wings.worn = true
  ;(game.level as { flight: unknown }).flight = FlightAbility.create(-720, 3)
  expect(Game.flightWarning(game)).toBeCloseTo(0.5, 9)
  log.length = 0
  Game.render(game, r, 0.5)
  const n = names()
  const between = (a: string, b: string): string[] => n.slice(n.indexOf(a) + 1, n.indexOf(b))
  expect(between('star.draw', 'wings.draw')).toEqual(['quads.shape', 'quads.shape', 'quads.shape'])
  expect(log.slice(n.indexOf('star.draw') + 1, n.indexOf('wings.draw')).map((e) => e[1])).toEqual([1, 3, 3]) // glow, ring, ring
  expect(between('player.drawBody', 'course.drawFront').length).toBe(12)
})

test('hidden (the story draws her): her wings are not drawn by the game, her body\'s own call still is', () => {
  const game = courseGame()
  game.player.hidden = true
  log.length = 0
  Game.render(game, r, 0.5)
  expect(names()).not.toContain('wings.draw')
  expect(names()).toContain('player.drawBody')
})

test('a frame of a level with its own backdrop and playfield walls', () => {
  const game = playfieldGame()
  log.length = 0
  Game.render(game, r, 0.5)
  expect(names()).toEqual(['objectArt.installSkins', 'quads.screenWidth', 'story.drawBackdrop', 'quads.setViewCamera',
    'exit.drawBehind', 'party.drawBehind', 'story.drawWorld', 'ceremony.drawBehind', 'player.updatePose', 'player.drawShadow',
    'star.updatePose', 'orbs.draw', 'star.draw', 'wings.draw', 'player.drawBody', 'story.drawFront', 'orbs.draw', 'sideWalls.draw',
    'effects.draw', 'ceremony.drawFront', 'party.drawFront', 'exit.drawFlash', 'quads.screenWidth', 'quads.setView', 'story.drawScreen'])
})

test('a frame between worlds: the space, her and her friends, the effects, the flash — none of the level', () => {
  const game = courseGame()
  Game.render(game, r, 0.5)
  between = true
  log.length = 0
  Game.render(game, r, 0.5)
  expect(names()).toEqual(['quads.screenWidth', 'quads.setViewCamera', 'exit.drawBetween', 'player.updatePose', 'star.updatePose',
    'orbs.draw', 'star.draw', 'wings.draw', 'player.drawBody', 'orbs.draw', 'effects.draw', 'exit.drawFlash'])
  expect(r.clearColor).toBe(BetweenWorlds.Tuning.space)
})

test('her nine moves and the course\'s two events: Game.swift\'s effects, sounds and Twinkle\'s reactions', () => {
  const game = courseGame()
  const p = game.player
  Object.assign(p, { x: 300, y: -20, facing: -1 })
  const ev = game.player.events!
  const course = game.course.events!
  const run = (f: () => void): Entry[] => {
    log.length = 0
    f()
    return log.filter((e) => !String(e[0]).startsWith('quads.')).map((e) => e)
  }
  const hard = (900 - 150) / 2100
  expect(run(() => ev.playerJumped(p))).toEqual([['effects.jumped', 300, -20], ['sound', 'jump', 1, 1]])
  expect(run(() => ev.playerLanded(p, 900))).toEqual([['effects.landed', 300, -20, 900], ['sound', 'landStep', 0.45 + 0.55 * hard, 1],
    ['sound', 'land', hard, 1.1 - 0.2 * hard]])
  expect(run(() => ev.playerLanded(p, 5000))).toEqual([['effects.landed', 300, -20, 5000], ['sound', 'landStep', 1, 1],
    ['sound', 'land', 1, 1.1 - 0.2]])
  expect(run(() => ev.playerStepped(p, false))).toEqual([['effects.stepped', 300, -20, -1, false], ['sound', 'step', 1, 1]])
  expect(run(() => ev.playerStepped(p, true))).toEqual([['effects.stepped', 300, -20, -1, true], ['sound', 'run', 1, 1]])
  expect(run(() => ev.playerAttacked(p, 250, -200))).toEqual([['effects.attacked', 250, -200, -1], ['sound', 'attack', 1, 1],
    ['star.react', 6, 0.5], ['story.attacked', -1]])
  expect(run(() => ev.playerCaptured(p, 250, -200))).toEqual([['effects.capture', 250, -200, -1], ['exit.tryOpen'],
    ['sound', 'toss', 0.5, 1.25], ['story.captured', -1]])
  atDoor = true
  expect(run(() => ev.playerCaptured(p, 250, -200))).toEqual([['effects.capture', 250, -200, -1], ['exit.tryOpen'],
    ['star.react', 9, 1.2, 8, 1.5]])
  expect(run(() => ev.playerCast(p, 250, -200))).toEqual([['effects.cast', 250, -200, -1], ['star.react', 8, 0.8]])
  expect(run(() => ev.playerHurt(p, 310, -400))).toEqual([['effects.hurt', 310, -400], ['sound', 'hurt', 1, 1], ['star.react', 10, 0.9]])
  expect(run(() => ev.playerTookOff(p))).toEqual([['effects.tookOff', 300, -20], ['star.react', 8, 1]])
  expect(run(() => ev.playerTookOff(p))).toEqual([['effects.tookOff', 300, -20], ['star.react', 1, 0.4]])
  expect(run(() => ev.playerTired(p))).toEqual([['effects.wingsTired', 300, -20, -1], ['star.react', 2, 0.9]])
  expect(run(() => course.courseCaught(1900, 150))).toEqual([['effects.poof', 1900, 30], ['sound', 'toss', 0.6, 0.85],
    ['star.react', 2, 1.2]])
  expect(run(() => course.courseRescueTrail(1880, -10))).toEqual([['effects.trail', 1880, -10]])
})

test('the touch pad shows while she can move, or while the story moves her by the stick', () => {
  const game = playfieldGame()
  expect(Game.padShown(game)).toBe(true)
  game.player.still = true
  expect(Game.padShown(game)).toBe(false)
  const steering = playfieldGame(true)
  steering.player.still = true
  expect(Game.padShown(steering)).toBe(true)
})
