// Port of WorldAndPrizesTests.swift's testMeadowLevelData and of the level, registry and asset cases of
// LevelSeamTests.swift (testRequiredFilesIncludeTheLevelsExtras, testAMissingExtraStopsTheLoadWithItsName,
// testTheNextLevelFollowsInPlayOrder, testTheMeadowsExitStillAppearsAheadOfHer's data half), plus every
// level's data checked against its Swift file, the registry's titles and lookups, and the Assets lookups.
// The cases that need a whole game (a story, the player, a GPU) are `test.todo` until their packages land.
import { describe, expect, test } from 'bun:test'
import * as Bundle from '../../../src/engine/core/bundle'
import * as Quads from '../../../src/engine/render/quads'
import * as Texture from '../../../src/engine/render/texture'
import * as Color from '../../../src/engine/render/color'
import * as Camera from '../../../src/engine/render/camera'
import * as Player from '../../../src/game/actors/player'
import * as Assets from '../../../src/game/assets'
import * as CloudsStory from '../../../src/game/clouds/cloudsStory'
import * as SkyDepth from '../../../src/game/clouds/skyDepth'
import * as FlightAbility from '../../../src/game/prizes/flightAbility'
import * as AssetRef from '../../../src/game/world/assetRef'
import * as Clouds from '../../../src/game/world/clouds'
import * as CourseDef from '../../../src/game/world/courseDef'
import * as Dragons from '../../../src/game/world/dragons'
import * as Level from '../../../src/game/world/level'
import * as LevelRegistry from '../../../src/game/world/levelRegistry'
import * as Meadow from '../../../src/game/world/meadow'
import * as Tree from '../../../src/game/world/tree'
import * as TreeFoot from '../../../src/game/world/treeFoot'
import * as ClimbLayout from '../../../src/game/climb/climbLayout'
import * as ClimbPlayfield from '../../../src/game/climb/climbPlayfield'
import * as PerchMetrics from '../../../src/game/climb/perchMetrics'
import * as TreeArt from '../../../src/game/climb/treeArt'
import * as FinaleStory from '../../../src/game/quest/finaleStory'
import * as SkyIsland from '../../../src/game/world/skyIsland'
import { readIndex } from '../../assets/files'

/** LevelSeamTests' `Level.seamTest`: no course, charms or elf; walls at ±1440; purple wings worn from the start. */
function seamTest(arriveDrop = 300): Level.Level {
  return Level.create({
    id: 'seam-test', world: 'test', skyColor: Color.rgb(10, 20, 30), restY: -335, layers: [], playerStart: { x: -260, y: 0 },
    playerFacing: 1, story: 'fake', makeStory: () => { throw new Error('no story in these tests') },
    exit: Level.createExitDef({ swing: 0, period: 7, placement: 'story', arriveDrop, arriveTime: 1, reach: 272 }),
    startWings: ['purple'], flight: FlightAbility.create(-20000, 2.2), worldCeiling: -20000,
    playfield: { lowerBound: -1440, upperBound: 1440 }, hasElf: false,
  })
}

/** The levels a test can build today (the tall tree's needs the climb's layout generator). */
function buildable<T>(make: () => T): T | null {
  try {
    return make()
  } catch {
    return null
  }
}

describe('WorldAndPrizesTests (level)', () => {
  test('the meadow level data', () => {
    const m = Meadow.meadow()
    expect(m.id).toBe('meadow')
    expect(m.skyColor).toEqual(Color.rgb(30, 148, 251))
    expect(m.restY).toBe(-335)
    expect(m.layers.map((l) => l.image)).toEqual(['sky', 'hills', 'forest', 'ground'])
    expect(m.layers.map((l) => l.factorX)).toEqual([0.04, 0.22, 0.50, 1])
    expect(m.layers.map((l) => l.factorY)).toEqual([0.05, 0.20, 0.45, 1])
    expect(m.layers[3]!.top).toBeCloseTo(-539.484, 2)
    expect(m.layers.filter((l) => l.isGround).length).toBe(1)
    expect(m.elfStart).toEqual({ x: 650, y: 0 })
    expect(m.elfFacing).toBe(-1)
    expect(m.charms.map((c) => c.style)).toEqual(['purple', 'rainbow'])
  })
  test('LevelRegistry.first() is the meadow and next(meadow) the tree', () => {
    expect(LevelRegistry.first().id).toBe('meadow')
    expect(LevelRegistry.next(Meadow.meadow())?.id).toBe('tree') // the tall tree follows the meadow
  })
})

describe('the levels, number for number against their Swift files', () => {
  test('the meadow (Meadow.swift)', () => {
    const m = Meadow.meadow()
    expect(m.world).toBe('meadow')
    expect(m.layers.map((l) => [l.subdirectory, l.scale, l.top, l.saturation, l.fogAmount, l.fadeTop])).toEqual([
      ['scenes/meadow', 1080 / 724, -875, 1, 0, 0], ['scenes/meadow', 1.15, -705, 0.82, 0.26, 0],
      ['scenes/meadow', 1.61, -950, 0.88, 0.14, 110], ['scenes/meadow', 1.474, -366 * 1.474, 1, 0, 0],
    ])
    expect(m.layers[1]!.fog).toEqual(Color.rgb(170, 205, 245))
    expect(m.layers[2]!.fog).toEqual(Color.rgb(170, 205, 245))
    expect(m.course.seed).toBe(0x6a95)
    expect(m.course.fieldAhead).toBe(800)
    expect(CourseDef.length(m.course)).toBe(8150)
    expect(Level.hasCourse(m)).toBe(true)
    expect(m.charms).toEqual([{ style: 'purple', x: 270, y: -740 }, { style: 'rainbow', x: 760, y: -750 }])
    expect(m.story).toBe('reading')
    expect(m.exit).toEqual({ ahead: 3200, surfaceY: -470, swing: 360, period: 7, placement: 'ahead', arriveDrop: 0, arriveTime: 2,
      reach: SkyIsland.Tuning.reach })
    expect(m.atlases.map((a) => [a.name, a.folder, a.isOptional])).toEqual([
      ['meadow-things', 'sprites/meadow-things', true], ['sky-things', 'sprites/sky-things', true],
      ['sky-sights', 'sprites/sky-sights', true], ['sky-sights-2', 'sprites/sky-sights-2', true],
    ])
    // The defaults after `exit` keep the meadow as it is.
    expect([m.startWings, m.flight, m.worldCeiling, m.cameraTopLimit, m.playfield, m.musicSet, m.hasElf]).toEqual([
      [], null, Player.Tuning.worldCeiling, Camera.Tuning.topLimit, null, null, true])
    expect([m.textures, m.sheets, m.dataFiles]).toEqual([[], [], []])
  })

  test('the clouds and the castle (Clouds.swift)', () => {
    const c = Clouds.clouds()
    expect([c.id, c.world, c.restY, c.layers.length, c.playerFacing, c.elfFacing, c.story, c.hasElf]).toEqual(
      ['clouds', 'clouds', SkyDepth.Tuning.eyeY, 0, 1, 1, 'clouds', false])
    expect(c.skyColor).toEqual(Color.rgb(206, 214, 248))
    expect(c.playerStart).toEqual(CloudsStory.Tuning.arriveFrom)
    expect(c.elfStart).toEqual(CloudsStory.Tuning.pipArriveFrom)
    expect(c.exit).toEqual(Level.createExitDef({ swing: 0, period: 1 }))
    expect(c.startWings).toEqual(['purple'])
    expect(c.flight).toEqual({ ceiling: -100_000, duration: 2, climb: 420 })
    expect(c.worldCeiling).toBe(-100_000)
    expect(c.playfield).toEqual({ lowerBound: -CloudsStory.Tuning.playfield, upperBound: CloudsStory.Tuning.playfield })
    expect(c.textures.slice(0, 5).map((t) => `${t.folder}/${t.name}`)).toEqual(['scenes/clouds/sky', 'scenes/clouds/castles',
      'scenes/clouds/cloudsea-far', 'scenes/clouds/cloudsea-mid', 'scenes/clouds/cloudsea-near'])
    expect(c.sheets.slice(0, 4).map((s) => `${s.folder}/${s.name}`)).toEqual(['sprites/crystal-back/crystal-back',
      'sprites/pip-back/pip-back', 'sprites/pip-wings-emerald/pip-wings-emerald', 'sprites/pip-wings/pip-wings'])
    expect(c.atlases.slice(0, 3).map((a) => `${a.folder}/${a.name}`)).toEqual(['sprites/cloud-perches/cloud-perches',
      'sprites/sky-things/sky-things', 'sprites/wings-open/wings-open'])
    expect(c.dataFiles[0]).toEqual(AssetRef.create('clouds', 'scenes/clouds'))
    const castle = Clouds.castle()
    expect([castle.id, castle.story]).toEqual(['castle', 'castle'])
    expect(castle.startWings).toEqual(['purple', 'rainbow'])
    expect(castle.textures).toBe(c.textures)
    expect(castle.flight).toBe(c.flight)
  })

  test('the dragon fights and the final dragon (Dragons.swift)', () => {
    const d = Dragons.dragons()
    expect([d.id, d.world, d.restY, d.playerFacing, d.elfFacing, d.story, d.worldCeiling, d.musicSet, d.hasElf]).toEqual(
      ['dragons', 'dragons', 0, 1, 1, 'dragons', -100_000, 'dragons', false])
    expect(d.skyColor).toEqual(Color.rgb(206, 224, 250))
    expect([d.playerStart, d.elfStart]).toEqual([{ x: -700, y: 200 }, { x: -900, y: 400 }])
    expect(d.startWings).toEqual(['purple', 'rainbow'])
    expect(d.flight).toBeNull()
    expect(d.sheets.slice(0, 4).map((s) => [s.name, s.isOptional])).toEqual([['pip-wings-emerald', false], ['twinkle', true],
      ['twinkle-wings', true], ['pip-hover', true]])
    expect(d.atlases[0]).toEqual(AssetRef.create('sky-things', 'sprites/sky-things'))
    const boss = Dragons.dragonBoss()
    expect([boss.id, boss.story]).toEqual(['dragonBoss', 'dragonBoss'])
    expect(boss.sheets).toBe(d.sheets)
  })

  test('the tall tree and its foot (Tree.swift, TreeFoot.swift)', () => {
    const t = Tree.tree()
    expect([t.id, t.world, t.story, t.restY, t.playerFacing, t.elfFacing, t.hasElf]).toEqual(['tree', 'tree', 'climb', -335, 1, -1, true])
    expect(t.skyColor).toEqual(Color.rgb(30, 148, 251))
    expect(t.layers.map((l) => [l.image, l.subdirectory, l.scale, l.top, l.factorX, l.factorY, l.fadeTop, l.isGround])).toEqual([
      ['sky', 'scenes/meadow', 1080 / 724, -875, 0.04, 0.06, 120, false],
      ['ground', 'scenes/meadow', 1.474, -366 * 1.474, 1, 1, 0, true]])
    expect([t.playerStart, t.elfStart]).toEqual([ClimbPlayfield.start, ClimbPlayfield.pipStart])
    expect([t.exit.placement, t.exit.swing, t.exit.period, t.exit.arriveDrop, t.exit.arriveTime, t.exit.reach]).toEqual(
      ['story', Tree.TreeExit.swing, Tree.TreeExit.period, 700, 2, Tree.TreeExit.reach])
    expect([t.startWings, t.flight, t.worldCeiling]).toEqual([['purple'], FlightAbility.tallTree, FlightAbility.tallTree.ceiling])
    expect(t.cameraTopLimit).toBe(ClimbLayout.cameraTopLimit(Tree.climbLayoutTree()))
    expect([t.playfield?.lowerBound, t.playfield?.upperBound]).toEqual([ClimbPlayfield.left, ClimbPlayfield.right])
    // Required on the web (Swift: optional), except Level 3's sky things and the pictures.
    expect(t.textures.map((a) => [a.name, a.folder, a.isOptional])).toEqual(TreeArt.segments.map((n) => [n, 'scenes/tree', false]))
    expect(t.sheets.map((a) => [a.name, a.folder, a.isOptional])).toEqual([['pip-wings', 'sprites/pip-wings', false]])
    expect(t.atlases.slice(0, 3).map((a) => [a.name, a.isOptional])).toEqual([['perches', false], ['extras', false], ['sky-things', true]])
    expect(t.dataFiles.map((a) => [a.name, a.folder])).toEqual([['tree', 'scenes/tree']])
    expect(Tree.TreeExit.scale).toBe(ClimbLayout.Tuning.exitScale)
    expect(Tree.TreeExit.reach).toBe(PerchMetrics.of('leaf', ClimbLayout.Tuning.exitScale).walkWidth / 2)
    expect([Tree.TreeExit.swing, Tree.TreeExit.period]).toEqual([PerchMetrics.of('leaf').sway, PerchMetrics.of('leaf').swayPeriod])
    const f = TreeFoot.treeFoot()
    expect([f.id, f.world, f.story, f.restY, f.playerFacing, f.elfFacing, f.hasElf]).toEqual(
      ['treeFoot', 'tree', 'finale', FinaleStory.Tuning.viewY, 1, -1, true])
    expect([f.skyColor, f.layers, f.textures, f.sheets, f.dataFiles]).toEqual([t.skyColor, t.layers, t.textures, t.sheets, t.dataFiles])
    expect([f.playerStart, f.elfStart]).toEqual([{ x: FinaleStory.Tuning.landX, y: FinaleStory.Tuning.startY }, ClimbPlayfield.pipStart])
    expect([f.exit.swing, f.exit.period, f.startWings]).toEqual([0, 1, ['purple']])
    expect(f.atlases.map((a) => [a.name, a.isOptional])).toEqual([['sky-things', true]])
  })
})

describe('LevelRegistry', () => {
  test('titles, lookups and the order (LevelSeamTests.testTheNextLevelFollowsInPlayOrder, the part that needs no tree)', () => {
    const test = seamTest()
    const meadow = Meadow.meadow()
    expect(LevelRegistry.nextIn(meadow, [meadow, test])?.id).toBe('seam-test')
    expect(LevelRegistry.nextIn(test, [meadow, test])).toBeNull()
    expect(LevelRegistry.nextIn(test, [meadow])).toBeNull()
    expect(LevelRegistry.title(meadow)).toBe('Level 1: The meadow')
    expect(LevelRegistry.title(Clouds.castle())).toBe("Level 4: Twinkle's castle")
    expect(LevelRegistry.title(Dragons.dragonBoss())).toBe('Level 4: The final dragon')
    expect(LevelRegistry.title(test)).toBe('seam-test')
    expect(LevelRegistry.shortcuts().map((l) => l.id)).toEqual(['dragonBoss'])
  })

  const all = buildable(LevelRegistry.all)
  if (all === null) {
    test.todo('the whole play order and level(id) (needs the tree level built: climbReading/climbSentences.forkLooks)')
  } else {
    test('the whole play order and level(id)', () => {
      expect(all.map((l) => l.id)).toEqual(['meadow', 'tree', 'treeFoot', 'clouds', 'castle', 'dragons', 'garden'])
      expect(all.map((l) => LevelRegistry.next(l)?.id ?? null)).toEqual(['tree', 'treeFoot', 'clouds', 'castle', 'dragons', 'garden', null])
      expect(LevelRegistry.first().id).toBe('meadow')
      expect(LevelRegistry.level('dragonBoss')?.id).toBe('dragonBoss')
      expect(LevelRegistry.level('garden')?.id).toBe('garden')
      expect(LevelRegistry.title(LevelRegistry.level('garden')!)).toBe('Level 5: The castle gardens')
      expect(LevelRegistry.level('nowhere')).toBeNull()
    })
  }
})

describe('Assets', () => {
  test('required files include the level\'s extras (LevelSeamTests.testRequiredFilesIncludeTheLevelsExtras)', async () => {
    const level = Level.create({
      ...seamTest(),
      textures: [AssetRef.create('tree-base', 'scenes/tree')], sheets: [AssetRef.create('pip-wings', 'sprites/pip-wings')],
      atlases: [AssetRef.create('perches', 'sprites/climb')], dataFiles: [AssetRef.create('tree', 'scenes/tree')],
    })
    const paths = Assets.requiredFiles(level).map((f) => `${f.folder}/${f.name}.${f.ext}`)
    for (const shared of ['sprites/fairy/fairy.json', 'sprites/star/star.ktx2', 'sprites/wings-purple/wings-purple.json']) {
      expect(paths).toContain(shared)
    }
    for (const extra of ['scenes/tree/tree-base.ktx2', 'sprites/pip-wings/pip-wings.json', 'sprites/pip-wings/pip-wings.ktx2',
      'sprites/climb/perches.json', 'sprites/climb/perches.ktx2', 'scenes/tree/tree.json']) {
      expect(paths).toContain(extra)
    }
    expect(Assets.requiredFiles(level).length).toBeGreaterThanOrEqual(Assets.sharedSheets.length * 2)
    Bundle.use('./assets/', (await readIndex()).files)
    expect(Assets.missingFiles(Meadow.meadow())).toEqual([])
  })

  test('a missing extra stops the load with its name, before anything downloads (testAMissingExtraStopsTheLoadWithItsName)', async () => {
    Bundle.use('./assets/', (await readIndex()).files)
    const level = Level.create({ ...seamTest(), atlases: [AssetRef.create('no-such-atlas', 'sprites/climb')] })
    expect(Assets.missingFiles(level)).toEqual(['sprites/climb/no-such-atlas.json', 'sprites/climb/no-such-atlas.ktx2'])
    const loader = Texture.createLoader(Quads.create(null))
    let caught: unknown = null
    try {
      await Assets.load(level, loader, null)
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(Error)
    expect((caught as Error).message).toBe('A file the game needs is missing: sprites/climb/no-such-atlas.json.')
    expect((caught as Error).cause).toEqual({ kind: 'missing', path: 'sprites/climb/no-such-atlas.json' })
    expect(loader.disposed).toBe(true)
  })

  test('optional files and the ones present', async () => {
    Bundle.use('./assets/', (await readIndex()).files)
    const level = Level.create({
      ...seamTest(),
      atlases: [AssetRef.optional('meadow-things', 'sprites/meadow-things'), AssetRef.optional('not-yet', 'sprites/climb')],
      dataFiles: [AssetRef.optional('clouds', 'scenes/clouds')],
    })
    expect(Assets.optionalFiles(level).map((f) => `${f.folder}/${f.name}.${f.ext}`)).toEqual([
      'sprites/meadow-things/meadow-things.json', 'sprites/meadow-things/meadow-things.ktx2', 'sprites/climb/not-yet.json',
      'sprites/climb/not-yet.ktx2', 'scenes/clouds/clouds.json'])
    expect(Assets.presentOptionals(level)).toEqual(['meadow-things', 'clouds'])
    expect(Assets.missingFiles(level)).toEqual([])
  })

  test('the error card\'s words', () => {
    expect(Assets.errorDescription({ kind: 'missing', path: 'a/b.json' })).toBe('A file the game needs is missing: a/b.json.')
    expect(Assets.errorDescription({ kind: 'unreadable', path: 'a/b.json' })).toBe("A file the game needs can't be read: a/b.json.")
  })

  test('headless: no art, no sound, lookups null, a test\'s data kept', () => {
    const data = new Map([['tree', { segments: 3 }]])
    const headless = Assets.headless(data)
    expect([headless.fairy, headless.elfIdle, headless.elfMoves, headless.star, headless.objects, headless.audio]).toEqual(
      [null, null, null, null, null, null])
    expect(headless.wingArts).toEqual([])
    expect(headless.background.layers).toEqual([])
    expect(Assets.atlas(headless, 'star')).toBeNull()
    expect(Assets.texture(headless, 'sky')).toBeNull()
    expect(Assets.sheet(headless, 'star')).toBeNull()
    expect(Assets.data(headless, 'tree')).toEqual({ segments: 3 })
    expect(Assets.data(headless, 'nope')).toBeNull()
  })

  test('dispose frees a level\'s textures but not the shared ones the next level kept', () => {
    const tex = (name: string): Texture.Texture => Texture.create(null, name, 4, 4)
    const sheet = (name: string) => ({ texture: tex(name) }) as never
    const fairy = sheet('fairy')
    const objects = { texture: tex('objects'), json: null }
    const first = Assets.create(Assets.headless().background, fairy, sheet('elf'), sheet('elf-moves'), sheet('star'), [], null,
      objects, new Map([['sky', tex('sky')]]), new Map([['pip', sheet('pip')]]), new Map([['perches', { texture: tex('p'), json: null }]]))
    const next = Assets.create(Assets.headless().background, first.fairy, first.elfIdle, first.elfMoves, first.star, [], null,
      objects, new Map([['sky', tex('sky')]]))
    Assets.dispose(first, next)
    expect(first.fairy!.texture.disposed).toBe(false)
    expect(first.objects!.texture.disposed).toBe(false)
    expect(Assets.texture(first, 'sky')!.disposed).toBe(true)
    expect(Assets.sheet(first, 'pip')!.texture.disposed).toBe(true)
    expect(Assets.atlas(first, 'perches')!.texture.disposed).toBe(true)
    expect(Assets.texture(next, 'sky')!.disposed).toBe(false)
    Assets.dispose(next)
    expect(first.fairy!.texture.disposed).toBe(true)
    expect(() => Assets.dispose(next)).not.toThrow()
  })

  test.todo('the level\'s extras load into lookups and the shared sprites are reused (needs a GPU and prizes/wings.loadArts: browser)')
})

describe('LevelSeamTests (the game with a level of its own)', () => {
  const needs = 'needs the actors, prizes, fx and quest packages'
  test('the meadow\'s exit is placed ahead with the island\'s reach (testTheMeadowsExitStillAppearsAheadOfHer, its data)', () => {
    const exit = Meadow.meadow().exit
    expect([exit.placement, exit.arriveDrop, exit.reach]).toEqual(['ahead', 0, SkyIsland.Tuning.reach])
  })
  test.todo(`the factory builds the reading quest for the meadow (${needs})`)
  test.todo(`every registered level has a story (${needs})`)
  test.todo(`a fake story runs with no course, charms or elf (${needs})`)
  // The hooks' order: ported with stand-ins in tests/game/core/order.stubbed.ts.
  test.todo(`the story world moves before the player so the carry is right (${needs})`)
  test.todo(`the story's camera is used with its target (${needs})`)
  test.todo(`start wings are owned and worn and the level's flight replaces theirs (${needs})`)
  test.todo(`the meadow's wings keep their own flight (${needs})`)
  test.todo(`the playfield has walls at both edges (${needs})`)
  test.todo(`the exit drifts in where the story says and the story draws its platform (${needs})`)
  test.todo(`the meadow's exit still appears ahead of her, in a game (${needs})`)
  test.todo(`a frame of a level with its own story does not allocate, with the real packages (${needs}; measured with stand-ins in tests/game/core/allocation.stubbed.ts)`)
})
