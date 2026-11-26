// Once warmed up, a frame of Level 4's actors allocates nothing (docs/PORTING.md §4): the fight
// dragon breathing fire, hurt, beaten, knocked out and kicked away; Rhonoa through her acts; Pip
// hovering, readying, hurt and cheering; the gems' shower and field coming and going (their records
// recycled); the potion filling, sinking and leaving; the magic's shots, bolts and bursts drawn and
// aged; the spell's trail growing past its capacity, flying off and fizzling, the orb, the runes,
// the storm, the thread and lightning; the wands, a dandypuff, the fairyland sky painted and from
// shapes; the camera. What makes a record on purpose (an event: a zap, a throw, a flight's `Glide`,
// a fall, a gem caught) is left out; the frames between are what is measured. Measured as
// tests/game/actors/actorsAllocation.alone.ts does (the median of five windows of 20 000 frames of
// `heapCapacity` growth must be 0), with a leaky control that must be caught.
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import type { Vec2 } from '../../../src/engine/core/math'
import * as Terrain from '../../../src/engine/physics/terrain'
import type * as Camera from '../../../src/engine/render/camera'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import * as Texture from '../../../src/engine/render/texture'
import * as Npc from '../../../src/game/actors/npc'
import * as Assets from '../../../src/game/assets'
import * as BattleArt from '../../../src/game/battle/battleArt'
import * as BattleCamera from '../../../src/game/battle/battleCamera'
import * as BattleFriends from '../../../src/game/battle/battleFriends'
import * as BattleMagic from '../../../src/game/battle/battleMagic'
import * as BattlePip from '../../../src/game/battle/battlePip'
import * as FairylandSky from '../../../src/game/battle/fairylandSky'
import * as FightDragon from '../../../src/game/battle/fightDragon'
import * as GemSky from '../../../src/game/battle/gemSky'
import * as Potion from '../../../src/game/battle/potion'
import * as Rhonoa from '../../../src/game/battle/rhonoa'
import * as RuneGlyphs from '../../../src/game/battle/runeGlyphs'
import * as SpellMagic from '../../../src/game/battle/spellMagic'
import * as SpellOrb from '../../../src/game/battle/spellOrb'
import * as SpellTrail from '../../../src/game/battle/spellTrail'
import * as WandTier from '../../../src/game/battle/wandTier'
import * as SkyAtlas from '../../../src/game/clouds/skyAtlas'
import * as Effects from '../../../src/game/fx/effects'
import { installCloudsShim } from './cloudsShim'

installCloudsShim()

const root = `${import.meta.dir}/../../../assets-src`
const dt = GameLoop.dt

async function sheet(name: string, folder = name): Promise<SpriteSheet.SpriteSheet> {
  const json = (await Bun.file(`${root}/sprites/${folder}/${name}.json`).json()) as SpriteSheet.SheetFile
  return SpriteSheet.decode(json, Texture.create(null, name, 2048, 2048))
}

async function atlas(name: string): Promise<SkyAtlas.SkyAtlas> {
  const json = (await Bun.file(`${root}/sprites/${name}/${name}.json`).json()) as Assets.Json
  const a = SkyAtlas.create({ texture: Texture.create(null, name, 2048, 2048), json })
  if (a === null) throw new Error(name)
  return a
}

function measure(frame: (f: number) => void, first: number): number {
  const windows: number[] = []
  for (let w = 0; w < 5; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 20_000; i++) frame(first + w * 20_000 + i)
    windows.push(heapStats().heapCapacity - before)
  }
  windows.sort((a, b) => a - b)
  return windows[2]
}

const sink: { v: unknown } = { v: null }
const TINT = Color.rgb(255, 214, 120)
const RUNE = Color.rgb(200, 170, 255)
const BOLT = Color.rgb(190, 150, 255)

test("a frame of Level 4's actors allocates nothing", async () => {
  const r = Quads.create(null)
  r.glowLayersEnabled = false
  const things = await atlas('sky-things')
  const battle = BattleArt.createBattleThings(await atlas('battle-things'))
  const boss = BattleArt.createBossThings(await atlas('boss-things'))
  const layers = new Map<string, Texture.Texture>()
  for (const n of BattleArt.layers) layers.set(n, Texture.create(null, n, 1536, 512))
  const painted = FairylandSky.create(Assets.create(Assets.headless().background, null, null, null, null, [], null, null, layers),
    things)
  const shapes = FairylandSky.create(Assets.headless(), things)

  const dragon = FightDragon.create(await sheet('dragon-fight'), await sheet('fire'))
  const bare = FightDragon.create(null, null)
  const rhonoa = Rhonoa.create(await sheet('rhonoa'))
  const rhonoaBare = Rhonoa.create(null)
  const elf = Npc.createSheets(-500, 1, Terrain.create(), await sheet('elf'), await sheet('elf-moves', 'elf'))
  const pip = BattlePip.create(elf, await sheet('pip-wings-emerald'), await sheet('pip-hover'), await sheet('pip-fight'))
  const effects = Effects.create()
  const gems = GemSky.create(effects, battle)
  const potion = Potion.create(battle)
  const magic = BattleMagic.create(effects, battle, await sheet('magic'), await sheet('magic-star'))
  const magicBare = BattleMagic.create(effects, null, null, null)
  // A shot, a bolt and bursts of every look to draw and age (made once: their clocks are wound back each frame).
  const magics = [magic, magicBare]
  for (const m of magics) {
    BattleMagic.throwStar(m, -500, -200, 400, -50)
    BattleMagic.throwSeed(m, -450, 0, 380, -40)
    BattleMagic.zap(m, -300, -100, 400, -50, WandTier.at(3).glow)
    BattleMagic.fizzle(m, -200, -120, WandTier.at(6).glow)
  }
  const trail = SpellTrail.create()
  const orb = SpellOrb.create()
  orb.at.y = -330
  const cam = BattleCamera.create(1080)
  const target: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
  const view: Camera.CameraView = { x: 0, y: 0, width: 1440, height: 1080 }
  const her: Vec2 = { x: 0, y: 0 }
  FightDragon.put(dragon, 400, -50, 0.85)
  FightDragon.put(bare, 300, 0, 1)
  BattlePip.put(pip, -500, -100)
  Potion.appear(potion, 10, 0.83)
  let quads = 0

  const frame = (f: number): void => {
    const t = f % 2400
    // The dragons: breathing in and out, fire, a hit, its beaten frame, knocked out, kicked away.
    if (t === 0) {
      FightDragon.put(dragon, 400, -50, 0.85)
      FightDragon.put(bare, 300, 0, 1)
    }
    if (t === 30) FightDragon.windUp(dragon, -700, 120)
    if (t > 30 && t < 200) FightDragon.aimAt(dragon, -700 + 2 * t, 120 + t)
    if (t === 200) FightDragon.blow(dragon, 1.6)
    if (t === 430) FightDragon.hurt(dragon)
    if (t === 450) dragon.talking = true
    if (t === 520) {
      dragon.talking = false
      dragon.beaten = true
    }
    if (t === 600) dragon.beaten = false
    if (t === 760) FightDragon.flashNow(dragon)
    if (t === 800) FightDragon.defeat(dragon)
    if (t === 900) FightDragon.eject(bare, 1400, -600, 2.8)
    FightDragon.update(dragon, dt)
    FightDragon.update(bare, dt)
    // Rhonoa (shown once, then hovering at a moving point), Pip.
    if (t === 0) {
      Rhonoa.show(rhonoa, 'fly')
      Rhonoa.show(rhonoaBare, 'fly')
    }
    if (t === 400) Rhonoa.show(rhonoa, 'rear')
    if (t === 600) Rhonoa.show(rhonoa, 'lunge')
    if (t === 800) Rhonoa.show(rhonoaBare, 'kick')
    if (t === 1000) Rhonoa.show(rhonoa, 'cheer')
    rhonoa.talking = t > 1200 && t < 1500
    rhonoaBare.talking = t > 1200
    Rhonoa.hover(rhonoa, 300 + 80 * Math.sin(f * 0.02), -100)
    Rhonoa.update(rhonoa, dt)
    Rhonoa.update(rhonoaBare, dt)
    if (t === 300) BattlePip.show(pip, 'ready')
    if (t === 500) BattlePip.show(pip, 'hurt')
    if (t === 700) BattlePip.show(pip, 'cheering')
    if (t === 900) BattlePip.show(pip, 'flying')
    BattlePip.hold(pip, -500 + 50 * Math.sin(f * 0.01), -100)
    BattlePip.update(pip, dt)
    // The gems and the potion.
    view.x = 2.5 * f
    if (t === 0) GemSky.shower(gems)
    if (t === 300) GemSky.startField(gems, view.x + 900)
    if (t === 1800) GemSky.stopField(gems)
    if (t === 2300) GemSky.clear(gems)
    GemSky.update(gems, dt, view)
    if (t % 120 === 60) Potion.add(potion, t - 400, 200)
    if (t === 1500) Potion.sink(potion)
    if (t === 2000) Potion.leave(potion)
    if (t === 2200) Potion.appear(potion, 10, 0.83)
    Potion.update(potion, dt)
    // The magic, its clocks wound back so nothing ends.
    for (const m of magics) {
      for (const s of m.shots) s.glide.t = (t % 60) / 240
      for (const b of m.bolts) b.time = (t % 60) / 120
      for (const b of m.bursts) b.time = (t % 100) / 120
      BattleMagic.update(m, dt)
    }
    // The spell.
    if (t === 0) SpellTrail.begin(trail, -600, 0)
    if (t > 0 && t < 300) SpellTrail.move(trail, -600 + 60 * t, 40 * Math.sin(t * 0.1))
    if (t === 300) SpellTrail.flyAway(trail, 0, -300)
    if (t === 600) SpellTrail.begin(trail, 0, 0)
    if (t > 600 && t < 700) SpellTrail.move(trail, 5 * (t - 600), 3 * (t - 600))
    if (t === 700) SpellTrail.fizzle(trail)
    SpellTrail.update(trail, dt)
    if (t % 300 === 0) SpellOrb.set(orb, (t % 1200) / 1200)
    orb.charge = t > 1500 && t < 1800 ? 1 : 0
    if (t === 2000) SpellOrb.spent(orb)
    SpellOrb.update(orb, dt)
    FairylandSky.update(painted, dt)
    FairylandSky.update(shapes, dt)
    cam.target.x = view.x
    BattleCamera.update(cam, dt, target)

    Quads.beginFrame(r)
    BattleCamera.frame(cam, 0.5, 4 / 3, view)
    FairylandSky.drawFar(f % 2 === 0 ? painted : shapes, r, view)
    FairylandSky.drawBank(f % 2 === 0 ? painted : shapes, r, view)
    FightDragon.draw(dragon, r, 0.5)
    FightDragon.draw(bare, r, 0.5)
    Rhonoa.draw(rhonoa, r, 0.5)
    Rhonoa.draw(rhonoaBare, r, 0.5)
    BattlePip.draw(pip, r, 0.5)
    BattleFriends.drawDandypuff(r, f % 3 === 0 ? things : null, battle, -300, 100, 0.9, f * dt, 1, f % 2 === 0 ? 400 : null)
    BattleMagic.drawWand(r, f % 2 === 0 ? battle : null, f % 8, -100, 40, -0.9, 1.3, 0.5, f * dt)
    BattleMagic.draw(magic, r)
    BattleMagic.draw(magicBare, r)
    her.x = view.x
    her.y = 0
    GemSky.draw(gems, r, f % 2 === 0 ? her : null, 300, f * dt)
    FairylandSky.drawNear(f % 2 === 0 ? painted : shapes, r, view)
    Quads.setView(r, 0, 0, 1440, 1080)
    Potion.draw(potion, r)
    if (t > 1300 && t < 1500) SpellMagic.drawRuneStorm(r, f % 2 === 0 ? boss : null, 0, -330, (t - 1300) / 200, f * dt)
    SpellMagic.drawSpellThread(r, -200, 300, 0, -330, f * dt)
    SpellOrb.draw(orb, r, f % 2 === 0 ? boss : null, 1)
    SpellTrail.draw(trail, r, TINT)
    RuneGlyphs.draw(r, f % 2 === 0 ? boss : null, f, 100, 100, 70, 0.3, RUNE, 0.8)
    SpellMagic.drawLightning(r, -300, 50, 250, -180, 60, 6, 110, 7, f, BOLT, 0.7)
    quads = Math.max(quads, r.quadCount)
    Quads.endFrame(r)
  }

  for (let f = 0; f < 4800; f++) frame(f)
  const growth = measure(frame, 4800)
  expect(quads).toBeGreaterThan(100)
  expect(growth).toBe(0)

  const leaky = (f: number): void => {
    frame(f)
    sink.v = { f }
  }
  for (let f = 0; f < 2400; f++) leaky(204_800 + f)
  expect(measure(leaky, 207_200)).toBeGreaterThan(0)
}, 300_000)
