// Port of FairyWingsTests/DragonsTests.swift. The cases that stand on Level 4's actors alone (the
// knock-out, the fire's reach, the shipped art and its frames and sockets, the hue flag) run here;
// the ones that play the level through `DragonStory` (and `BossScene`, `BossFinale`) wait as todos
// until the story lands. What each actor does step by step and draws is compared with the real
// Swift in golden.test.ts.
import { describe, expect, test } from 'bun:test'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import type { Vec2 } from '../../../src/engine/core/math'
import { QuadFlags } from '../../../src/engine/render/shape'
import * as Texture from '../../../src/engine/render/texture'
import type * as Assets from '../../../src/game/assets'
import * as BattleArt from '../../../src/game/battle/battleArt'
import * as BattleTalk from '../../../src/game/battle/battleTalk'
import * as FightDragon from '../../../src/game/battle/fightDragon'
import * as RuneGlyphs from '../../../src/game/battle/runeGlyphs'
import * as SkyAtlas from '../../../src/game/clouds/skyAtlas'
import * as AudioMix from '../../../src/game/config/audioMix'

const assets = `${import.meta.dir}/../../../public/assets`
const NEEDS = 'needs DragonStory'

async function sheet(name: string): Promise<SpriteSheet.SpriteSheet> {
  const json = (await Bun.file(`${assets}/sprites/${name}/${name}.json`).json()) as SpriteSheet.SheetFile
  return SpriteSheet.decode(json, Texture.create(null, name, 2048, 2048))
}

async function atlas(name: string): Promise<SkyAtlas.SkyAtlas | null> {
  const json = (await Bun.file(`${assets}/sprites/${name}/${name}.json`).json()) as Assets.Json
  return SkyAtlas.create({ texture: Texture.create(null, name, 2048, 2048), json })
}

function socketAt(s: SpriteSheet.SpriteSheet, socket: string, frame: string): Vec2 | null {
  const f = SpriteSheet.frame(s, frame)
  const id = SpriteSheet.socketID(s, socket)
  const out: Vec2 = { x: 0, y: 0 }
  if (f === null || id === null || !SpriteSheet.socket(s, id, f, out)) return null
  return out
}

describe('DragonsTests', () => {
  test.todo(`six dragons, six wands, then the final dragon comes (${NEEDS})`)
  test.todo(`the dragon fights follow the castle as more of Level 4 (${NEEDS})`)
  test.todo(`it opens from white with the dragon on the right and the three on the left (${NEEDS})`)
  test.todo(`the fire catches her, she tumbles, is carried back and misses her turn (${NEEDS})`)
  test.todo(`far away her wand fizzles, and close on her turn it zaps the dragon (${NEEDS})`)
  test.todo(`every other breath goes at a friend, and Twinkle faces the dragon after her turn (${NEEDS})`)
  test.todo(`friends' hits make it flinch but only her zaps count (${NEEDS})`)
  test.todo(`the gems floating by can be caught from the first one (${NEEDS})`)
  test.todo(`filling the potion from the shower goes straight to the reading (${NEEDS})`)
  test.todo(`while the scene moves on she keeps her place and can fly anywhere (${NEEDS})`)
  test.todo(`three zaps knock it out, then gems fill the potion and the reading comes out (${NEEDS})`)
  test.todo(`the wrong thing blows her back, the right one brings a new wand, then the next dragon comes in a new colour (${NEEDS})`)
  test.todo(`picking the missing word, the reading comes out of the potion and leads to the things (${NEEDS})`)
  test.todo(`each cycle reads a different phrase from the pool (${NEEDS})`)

  test('knocked out, it reels through its frames, then falls away', () => {
    const d = FightDragon.create(null, null)
    FightDragon.put(d, 0, 0, 1)
    FightDragon.defeat(d)
    const steps = new Set<number>()
    let moved = 0
    while (FightDragon.reeling(d)) {
      FightDragon.update(d, GameLoop.dt)
      steps.add(FightDragon.reelStep(d))
      moved = Math.max(moved, Math.abs(d.x))
    }
    expect(steps.size).toBe(FightDragon.Tuning.reelHolds.length + 1) // each dazed frame in turn, then the fall
    expect(moved).toBeGreaterThan(60) // it lurches about
    const y = d.y
    for (let i = 0; i < Math.trunc(1.5 / GameLoop.dt); i++) FightDragon.update(d, GameLoop.dt)
    expect(d.y).toBeGreaterThan(y + 100) // then it falls
    let guard = 0
    while (!FightDragon.gone(d) && guard++ < 10_000) FightDragon.update(d, GameLoop.dt)
    expect(FightDragon.gone(d)).toBe(true)
  })

  test('the fire hits along its line and not beside it', () => {
    const d = FightDragon.create(null, null)
    FightDragon.put(d, 0, 0, 1)
    FightDragon.windUp(d, -2000, 0)
    FightDragon.blow(d, 2)
    for (let i = 0; i < 60; i++) FightDragon.update(d, GameLoop.dt)
    const m = FightDragon.mouth(d, { x: 0, y: 0 })
    const f = FightDragon.fireDirection(d, { x: 0, y: 0 })
    expect(f.x).toBeLessThan(0) // facing left, the fire goes left
    expect(FightDragon.fireHits(d, m.x + f.x * 1200, m.y + f.y * 1200)).toBe(true)
    expect(FightDragon.fireHits(d, m.x + f.x * 1200, m.y + f.y * 1200 + 700)).toBe(false) // well beside it is safe
    expect(FightDragon.fireHits(d, m.x + 400, m.y)).toBe(false) // behind its mouth is safe
  })

  test("the fights' art is all there with its frames and sockets", async () => {
    for (const layer of BattleArt.layers) expect(await Bun.file(`${assets}/${BattleArt.sceneFolder}/${layer}.ktx2`).exists()).toBe(true)
    const crystal = await sheet(BattleArt.crystalFight)
    for (const n of ['fly-1', 'fly-2', 'zap-1', 'zap-2', 'zap-3', 'hurt', 'tumble-1', 'tumble-2', 'cheer', 'receive']) {
      for (const s of ['back', 'spine', 'grip', 'aim']) expect(socketAt(crystal, s, n), `${n} ${s}`).not.toBeNull()
    }
    const pip = await sheet(BattleArt.pipFight)
    for (const n of ['ready', 'throw-1', 'throw-2', 'throw-3', 'hurt', 'tumble-1', 'tumble-2', 'cheer']) {
      expect(SpriteSheet.frame(pip, n), n).not.toBeNull()
    }
    expect(socketAt(pip, 'hand', 'throw-2')).not.toBeNull()
    const dragon = await sheet(BattleArt.dragonFight)
    for (const n of ['hover-1', 'breath-5', 'hurt-1', 'defeat-1', 'defeat-4']) expect(SpriteSheet.frame(dragon, n), n).not.toBeNull()
    const twinkle = await sheet(BattleArt.twinkleFight)
    for (const n of ['ready', 'cast-3', 'hurt', 'tumble-1', 'tumble-2']) expect(SpriteSheet.frame(twinkle, n), n).not.toBeNull()
    const things = BattleArt.createBattleThings(await atlas(BattleArt.things))
    if (things === null) throw new Error('no battle things')
    expect(things.wands[0]).toBeNull() // her own wand is never painted
    expect(things.wands.slice(1).filter((w) => w !== null).length).toBe(6)
    expect(things.gems.filter((g) => g !== null).length).toBe(BattleArt.gemNames.length)
    expect(things.bottle).not.toBeNull()
    expect(things.liquid).not.toBeNull()
    expect(things.cork).not.toBeNull()
    expect(things.puffs.length).toBe(2)
    expect(things.bolts.length).toBe(3)
    expect(things.bursts.length).toBe(4)
    expect(things.defeatBursts.length).toBe(4)
    expect(things.koStars.length).toBe(2)
  })
  test.todo(`the story draws Crystal from her fight frames (player hidden) (${NEEDS})`)

  test('the hue turn is its own quad flag', () => {
    expect(QuadFlags.hue).toBe(4)
    expect(QuadFlags.hue & (QuadFlags.wrapU | QuadFlags.fullScreen)).toBe(0)
  })
})

describe('BossSceneTests', () => {
  test.todo(`the talk plays in order with a pause, then the dragon flies into view and taunts (${NEEDS})`)
  test.todo(`her finger draws, the grown-up judges each letter and the orb grows (${NEEDS})`)
  test.todo(`every spell, then Rhonoa comes (${NEEDS})`)
  test.todo(`Twinkle and Pip attack while she spells, without it counting (${NEEDS})`)
  test.todo(`Twinkle says the runes are growing for each right letter (${NEEDS})`)
  test.todo(`the dragon holds its beaten frame through its ouch and two seconds more (${NEEDS})`)
  test.todo(`the shortcut is in the grown-ups' list but not play order (${NEEDS})`)

  test('every recorded line is there (the owie at least)', async () => {
    // NOTE: Swift also checks each mp3's duration against `seconds` (AVAudioPlayer); there is no decoder under `bun test`.
    const owie = BattleTalk.bossHurt[0].file
    expect(await Bun.file(`${assets}/${AudioMix.Voice.folder}/${owie}.mp3`).exists()).toBe(true)
  })

  test("the boss's art is all there", async () => {
    const dragon = await sheet(BattleArt.bossDragon)
    const fight = await sheet(BattleArt.dragonFight)
    expect([dragon.cellW, dragon.cellH]).toEqual([fight.cellW, fight.cellH]) // drawn the same size
    const names = [1, 2, 3, 4].flatMap((i) => [`hover-${i}`, `charge-${i}`, `hurt-${i}`]).concat(['talk-1', 'talk-2', 'beaten'])
    for (const n of names) for (const s of ['eye', 'chest', 'mouth']) expect(socketAt(dragon, s, n), `${n} ${s}`).not.toBeNull()
    const crystal = await sheet(BattleArt.crystalFight)
    for (const n of ['cast-1', 'cast-2', 'release']) {
      const g = socketAt(crystal, 'grip', n)
      const a = socketAt(crystal, 'aim', n)
      if (g === null || a === null) throw new Error(n)
      expect(g.x).toBeGreaterThan(0) // her fist is out in front
      expect(a.x).toBeGreaterThan(g.x) // her wand points ahead
      expect(a.y).toBeLessThanOrEqual(g.y) // and level or up
    }
    const things = BattleArt.createBossThings(await atlas(BattleArt.bossThings))
    if (things === null) throw new Error('no boss things')
    expect(things.orbs.length).toBe(2)
    expect(things.runes.length).toBe(RuneGlyphs.count)
    expect(things.circle).not.toBeNull()
    expect(things.bolts.length).toBe(3)
    expect(things.bursts.length).toBe(4)
  })
  test.todo(`its chest, the orb and her wand are placed on the screen (${NEEDS})`)

  test.todo(`Rhonoa rises far off, then flies up and they talk, then Pip counts (${NEEDS})`)
  test.todo(`striking on three kicks it out of the sky and they celebrate, then white (${NEEDS})`)
  test.todo(`too soon fizzles, and after a pause Pip counts again (${NEEDS})`)
  test.todo(`too late or never misses, and a late tap does nothing (${NEEDS})`)
  test.todo(`the wand button strikes too (${NEEDS})`)
  test.todo(`the grown-up's ok makes the next one count (${NEEDS})`)

  test("the finale's art is all there", async () => {
    const rhonoa = await sheet(BattleArt.rhonoa)
    const names = [1, 2, 3, 4].map((i) => `fly-${i}`).concat([1, 2, 3, 4].map((i) => `fight-${i}`),
      ['talk-1', 'talk-2', 'kick-1', 'kick-2', 'kick-3', 'cheer'])
    for (const n of names) expect(socketAt(rhonoa, 'horn', n), n).not.toBeNull()
    const kick = socketAt(rhonoa, 'hooves', 'kick-2')
    if (kick === null) throw new Error('no hooves')
    expect(kick.x).toBeLessThan(-0.3 * rhonoa.cellW) // her back hooves thrust out behind her
    const dragon = await sheet(BattleArt.bossDragon)
    for (let i = 1; i <= 4; i++) expect(socketAt(dragon, 'chest', `tumble-${i}`)).not.toBeNull()
    const fx = BattleArt.createFinaleThings(await atlas(BattleArt.finaleThings))
    if (fx === null || fx.starOff === null) throw new Error('no finale things')
    expect(fx.shield).not.toBeNull()
    expect(fx.shards.length).toBe(4)
    expect(fx.stars.length).toBe(3)
    expect(fx.stars.map((s) => s.span.x)).toEqual([fx.starOff.span.x, fx.starOff.span.x, fx.starOff.span.x]) // the stars swap in place
    expect(fx.sigil).not.toBeNull()
    expect(fx.puff).not.toBeNull()
    expect(fx.kick).not.toBeNull()
    expect(fx.beam).not.toBeNull()
  })
})
