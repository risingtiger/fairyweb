// Port of FairyWingsTests/DragonsTests.swift: the fights (`DragonsTests`), the final dragon
// (`BossSceneTests`) and its end (`BossFinaleTests`), played headlessly through `DragonStory` with the
// harness (harness.ts, Swift's `DragonsHarness`), plus the actors on their own and the shipped art.
// What each actor does step by step and draws is compared with the real Swift in golden.test.ts.
import { describe, expect, test } from 'bun:test'
import * as Pointer from '../../../src/engine/input/pointer'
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
import * as BossFinale from '../../../src/game/battle/bossFinale'
import * as BossScene from '../../../src/game/battle/bossScene'
import * as DragonStory from '../../../src/game/battle/dragonStory'
import * as GemSky from '../../../src/game/battle/gemSky'
import * as Potion from '../../../src/game/battle/potion'
import * as SpellTrail from '../../../src/game/battle/spellTrail'
import * as WandTier from '../../../src/game/battle/wandTier'
import type * as CastleTalk from '../../../src/game/clouds/castleTalk'
import * as TalkRunner from '../../../src/game/clouds/talkRunner'
import * as BattleSettings from '../../../src/game/config/battleSettings'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Game from '../../../src/game/game'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as Dragons from '../../../src/game/world/dragons'
import * as LevelRegistry from '../../../src/game/world/levelRegistry'
import { levelArt } from '../clouds/art'
import * as H from './harness'

const assets = `${import.meta.dir}/../../../public/assets`
const view = { x: 0, y: 0, width: 0, height: 0 }
const p: Vec2 = { x: 0, y: 0 }
const q: Vec2 = { x: 0, y: 0 }

function gameView(h: H.DragonsHarness): typeof view {
  return Game.view(h.game, view)
}

/** Keeps her out of the fire while it breathes (her chest well below its mouth). */
function dodge(h: H.DragonsHarness): void {
  const s = H.story(h)
  if (s.phase !== 'breath') return
  FightDragon.mouth(s.dragon, q)
  H.putChest(h, q.x, q.y + 700)
}

/** Knocks the dragon out and runs on (the talk skipped) until the gems start floating by. */
function toTheShower(h: H.DragonsHarness): void {
  const s = H.story(h)
  for (let i = 0; i < 3; i++) H.zapOnHerTurn(h)
  H.until(h, 10, () => s.phase === 'victory')
  H.run(h, DragonStory.Tuning.praiseAfter + 0.1)
  DragonStory.skipTalk(s)
  H.until(h, 10, () => s.phase === 'shower')
  expect(s.phase).toBe('shower')
}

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
  test('six dragons, six wands, then the final dragon comes', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    const hues: number[] = []
    for (let k = 0; k < DragonStory.Tuning.cycles; k++) {
      hues.push(s.dragon.hue)
      H.playCycle(h)
      expect(s.wandTier).toBe(Math.min(k + 1, WandTier.count - 1))
      if (k + 1 < DragonStory.Tuning.cycles) H.until(h, 30, () => s.phase === 'standoff')
    }
    expect(new Set(hues).size).toBe(DragonStory.Tuning.cycles) // every dragon a different colour
    expect(s.phase).toBe('boss') // no white yet: the final dragon's scene carries straight on
    expect(s.whiteout).toBe(0)
    expect(DragonStory.boss(s).beat).toBe('relief')
  }, 120_000)

  test('configurable minor dragon count enters the boss after that many dragons', () => {
    const h = H.dragonsHarness()
    BattleSettings.setMinorDragons(h.hud.battle, 2)
    const s = H.story(h)
    H.playCycle(h)
    expect(H.until(h, 30, () => s.phase === 'standoff')).toBe(true)
    expect(s.cycle).toBe(1)
    H.playCycle(h)
    expect(s.phase).toBe('boss')
    expect(DragonStory.boss(s).beat).toBe('relief')
  }, 60_000)

  test('the dragon fights follow the castle as more of Level 4', () => {
    expect(LevelRegistry.next(LevelRegistry.level('castle') as never)?.id).toBe('dragons')
    expect(LevelRegistry.title(Dragons.dragons())).toBe('Level 4: The dragon fights')
    expect(LevelRegistry.next(Dragons.dragons())?.id).toBe('garden')
  })

  test('it opens from white with the dragon on the right and the three on the left', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    expect(s.phase).toBe('fadeIn')
    expect(Math.abs(s.whiteout - 1)).toBeLessThan(0.01) // it opens from white
    H.step(h)
    const v = gameView(h)
    expect(Math.abs(v.height - DragonStory.Tuning.viewHeight)).toBeLessThan(0.5)
    expect(s.dragon.x).toBeGreaterThan(v.x) // the dragon is on the right
    expect(h.game.player.x).toBeLessThan(v.x) // Crystal is on the left
    expect(s.twinkle.x).toBeLessThan(v.x)
    expect(s.pip.elf.x).toBeLessThan(v.x)
    H.until(h, 4, () => s.phase === 'windup')
    expect(Math.abs(s.whiteout)).toBeLessThan(0.01) // faded in
    expect(h.sound.count('roar')).toBeGreaterThan(0) // it roars before the fight
    expect(s.target).toBe('crystal') // its first breath is at her
  })

  test('the fire catches her, she tumbles, is carried back and misses her turn', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    H.until(h, 10, () => s.phase === 'breath')
    FightDragon.mouth(s.dragon, p)
    FightDragon.fireDirection(s.dragon, q)
    H.putChest(h, p.x + q.x * 900, p.y + q.y * 900)
    H.run(h, 0.5)
    expect(s.herFall).not.toBeNull() // the fire knocked her out of the sky
    expect(s.herOut).toBe(true)
    expect(h.game.player.state).toBe('hurt')
    H.until(h, 6, () => s.herFall === null)
    expect(s.herFall).toBeNull() // a dandypuff carried her back
    expect(h.game.player.state).not.toBe('hurt')
    // Her turn is skipped: after the friend's turn the dragon breathes again.
    H.until(h, 20, () => s.phase === 'herTurn' || s.round === 1)
    expect(s.round).toBe(1) // she missed her turn
  })

  test('far away her wand fizzles, and close on her turn it zaps the dragon', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    H.until(h, 40, () => {
      dodge(h)
      return s.phase === 'herTurn'
    })
    expect(s.phase).toBe('herTurn')
    FightDragon.chest(s.dragon, p)
    H.putChest(h, p.x - 2 * FightDragon.Tuning.width, p.y)
    H.step(h)
    expect(DragonStory.inReach(s)).toBe(false)
    H.zap(h)
    expect(s.hits).toBe(0) // too far: a fizzle
    expect(h.sound.count('fizzle')).toBeGreaterThan(0)
    H.flyClose(h)
    H.step(h)
    expect(DragonStory.inReach(s)).toBe(true)
    H.zap(h)
    expect(s.hits).toBe(1) // close enough: a zap
    expect(h.sound.count('zap')).toBeGreaterThan(0)
    expect(s.dragon.act).toBe('hurt')
  })

  test('every other breath goes at a friend, and Twinkle faces the dragon after her turn', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    const targets: DragonStory.Target[] = []
    let lastRound = -1
    let twinkleBackFacing: number | null = null
    H.until(h, 90, () => {
      dodge(h)
      if (s.phase === 'windup' && s.round !== lastRound) {
        lastRound = s.round
        targets.push(s.target)
      }
      if (s.phase === 'herTurn' && s.round === 0 && twinkleBackFacing === null) twinkleBackFacing = s.twinkle.facing
      return targets.length >= 4
    })
    expect(targets[0]).toBe('crystal')
    expect(targets[1]).not.toBe('crystal') // the second breath goes at a friend
    expect(targets[2]).toBe('crystal')
    expect(targets[3]).not.toBe('crystal')
    expect(twinkleBackFacing as number | null).toBe(1) // back in her place after her throw, she faces right again
  })

  test("friends' hits make it flinch but only her zaps count", () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    H.until(h, 30, () => {
      dodge(h)
      return s.phase === 'friendTurn'
    })
    H.until(h, 4, () => s.dragon.act === 'hurt')
    expect(s.dragon.act).toBe('hurt') // Twinkle's star hit it
    expect(s.hits).toBe(0) // a friend's hit doesn't count
  })

  test('the gems floating by can be caught from the first one', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    toTheShower(h)
    expect(DragonStory.herFree(s)).toBe(true)
    // The first one to come on to the screen.
    const inView = (g: GemSky.Gem): boolean => {
      const v = gameView(h)
      return g.drifting && Math.abs(g.x - v.x) < v.width / 2 - 150 && Math.abs(g.y) < v.height / 2 - 200
    }
    expect(H.until(h, 1, () => s.gems.gems.some(inView))).toBe(true) // they're there within a second
    const g = s.gems.gems.find(inView) as GemSky.Gem
    GemSky.at(s.gems, g, p)
    H.putChest(h, p.x, p.y)
    H.grab(h)
    expect(s.phase).toBe('shower')
    expect(s.gems.caught).toBe(1) // the hand button catches a floating gem
    expect(s.potion.count).toBe(1) // and it goes in the potion
    expect(h.sound.count('gem')).toBeGreaterThan(0)
  })

  test('filling the potion from the shower goes straight to the reading', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    toTheShower(h)
    DragonStory.skipTalk(s)
    H.until(h, 5, () => {
      const g = s.phase === 'shower' ? s.gems.gems.find((e) => e.drifting) ?? null : null
      if (g !== null) {
        GemSky.at(s.gems, g, p)
        H.putChest(h, p.x, p.y)
        H.grab(h)
      }
      return s.phase !== 'shower'
    })
    expect(s.gems.caught).toBe(DragonStory.Tuning.gemsToFill)
    expect(s.phase).toBe('potion')
    H.until(h, 6, () => s.phase === 'read' || s.phase === 'fill')
    expect(s.turn.tossed).toBe(true)
  })

  test('while the scene moves on she keeps her place and can fly anywhere', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    toTheShower(h)
    DragonStory.skipTalk(s)
    H.until(h, 12, () => s.phase === 'gems')
    H.run(h, 2)
    expect(gameView(h).x).toBeGreaterThan(0) // the scene is panning
    const onScreen = (): number => h.game.player.x - gameView(h).x
    // Left alone, she flies on with the scene.
    const held = onScreen()
    H.run(h, 3)
    expect(Math.abs(onScreen() - held)).toBeLessThan(10) // she keeps her place on the screen
    // Pushed to the left edge, she can fly away from it again.
    H.hold(h, Controls.Action.left, true)
    H.run(h, 3)
    H.hold(h, Controls.Action.left, false)
    const left = onScreen()
    expect(Math.abs(left - (-gameView(h).width / 2 + DragonStory.Tuning.marginLeft))).toBeLessThan(10)
    H.hold(h, Controls.Action.right, true)
    H.run(h, 1)
    expect(onScreen()).toBeGreaterThan(left + 500) // off the left edge at once
    H.run(h, 4)
    H.hold(h, Controls.Action.right, false)
    expect(Math.abs(onScreen() - (gameView(h).width / 2 - DragonStory.Tuning.marginRight))).toBeLessThan(10) // right across
  })

  test('three zaps knock it out, then gems fill the potion and the reading comes out', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    for (let i = 0; i < 3; i++) H.zapOnHerTurn(h)
    expect(s.hits).toBe(3)
    expect(s.phase).toBe('defeat')
    expect(s.dragon.act).toBe('defeat')
    H.run(h, 1)
    expect(FightDragon.reeling(s.dragon)).toBe(true) // it reels about the sky before it falls
    H.until(h, 10, () => s.phase === 'victory')
    expect(h.sound.count('victory')).toBeGreaterThan(0) // the jingle as it falls
    expect(h.voice.lines.some((l) => l.name === 'twinkle-fight-dragons')).toBe(false) // a moment's cheering first
    H.run(h, DragonStory.Tuning.praiseAfter + 0.1)
    expect(h.voice.lines.some((l) => l.name === 'twinkle-fight-dragons')).toBe(true) // Twinkle says well done
    H.until(h, 10, () => s.phase === 'shower')
    expect(DragonStory.herFree(s)).toBe(true) // she can fly about again
    expect(Potion.visible(s.potion)).toBe(true) // the potion appears
    DragonStory.skipTalk(s)
    H.until(h, 12, () => s.phase === 'gems')
    expect(s.phase).toBe('gems')
    const startX = gameView(h).x
    // Flying through a gem doesn't catch it: the hand button does.
    const ahead = (e: GemSky.Gem): boolean => !e.drifting && e.x < gameView(h).x + 0.4 * gameView(h).width
    H.until(h, 10, () => s.gems.gems.some(ahead))
    GemSky.at(s.gems, s.gems.gems.find(ahead) as GemSky.Gem, p)
    H.putChest(h, p.x, p.y)
    H.step(h, 3)
    expect(s.gems.caught).toBe(0) // touching a gem isn't enough
    H.grab(h)
    expect(s.gems.caught).toBe(1) // the hand button catches it
    H.catchGems(h)
    expect(gameView(h).x).toBeGreaterThan(startX) // the scene panned on
    expect(s.gems.caught).toBe(DragonStory.Tuning.gemsToFill)
    expect(h.sound.count('gem')).toBeGreaterThan(0)
    H.until(h, 6, () => s.phase === 'read' || s.phase === 'fill')
    expect(s.turn.tossed).toBe(true) // out of the potion comes the reading
    expect(s.clue.phrase.id).toBe(s.picks[0].phrase.id) // the first cycle's phrase
    expect(s.turn.sentenceId).toBe(PhraseChoice.id(s.clue))
  })

  test('the wrong thing blows her back, the right one brings a new wand, then the next dragon comes in a new colour', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    for (let i = 0; i < 3; i++) H.zapOnHerTurn(h)
    H.skipPraise(h)
    H.until(h, 12, () => s.phase === 'shower')
    DragonStory.skipTalk(s)
    H.until(h, 12, () => s.phase === 'gems')
    H.catchGems(h)
    H.until(h, 6, () => s.phase === 'read' || s.phase === 'fill')
    DragonStory.skipReading(s)
    H.until(h, 20, () => s.phase === 'choose')
    expect(s.choices.length).toBe(3)
    expect(s.choices.filter((c) => c.right).length).toBe(1)
    H.run(h, 3)
    DragonStory.choiceMiddle(s, s.choices.findIndex((c) => !c.right), p)
    H.putChest(h, p.x, p.y)
    H.step(h, 2)
    expect(s.wrongChoices).toBe(1)
    const before = h.game.player.x
    H.run(h, 0.4)
    expect(h.game.player.x).toBeLessThan(before - 100) // the wind blows her back
    H.until(h, 6, () => DragonStory.herFree(s))
    expect(s.phase).toBe('choose') // she can try again
    DragonStory.choiceMiddle(s, s.choices.findIndex((c) => c.right), p)
    H.putChest(h, p.x, p.y)
    H.step(h, 2)
    expect(s.phase).toBe('wand')
    H.until(h, 10, () => s.phase !== 'wand')
    expect(s.wandTier).toBe(1) // a new wand
    expect(s.cycle).toBe(1)
    expect(s.phase).toBe('onward')
    H.until(h, 30, () => s.phase === 'standoff')
    expect(s.phase).toBe('standoff') // the next dragon flew in
    expect(Math.abs(s.dragon.hue - DragonStory.Tuning.hues[1])).toBeLessThan(0.001) // in a new colour
    expect(h.sound.count('whoosh')).toBeGreaterThan(2) // it passed by, nearer each time
  })

  test('picking the missing word, the reading comes out of the potion and leads to the things', () => {
    const h = H.dragonsHarness()
    const s = H.story(h)
    PhonicsSettings.setMode(h.hud.phonics, 'pickWord')
    DragonStory.skipToTheKnockOut(s)
    H.skipPraise(h)
    H.until(h, 12, () => s.phase === 'shower')
    DragonStory.skipTalk(s)
    H.until(h, 12, () => s.phase === 'gems')
    H.catchGems(h)
    H.until(h, 8, () => s.phase === 'fill')
    expect(s.phase).toBe('fill') // the sentence comes up missing a word
    expect(s.turn.mode).toBe('pickWord')
    DragonStory.skipReading(s)
    H.until(h, 20, () => s.phase === 'choose')
    expect(s.phase).toBe('choose')
  })

  test('each cycle reads a different phrase from the pool', () => {
    const h = H.dragonsHarness()
    const picks = H.story(h).picks
    expect(picks.length).toBe(DragonStory.Tuning.cycles)
    expect(new Set(picks.map((c) => c.phrase.id)).size).toBe(picks.length) // no phrase twice
    for (const c of picks) {
      expect(c.pieces.length).toBeGreaterThan(0)
      expect(PhraseChoice.decoys(c).length).toBe(2)
      for (const d of PhraseChoice.decoys(c)) expect(d).not.toEqual(PhraseChoice.sight(c))
    }
    const firsts = new Set<string>()
    for (let seed = 1; seed <= 12; seed++) firsts.add(H.story(H.dragonsHarness(PhraseSettings.create(false, seed))).picks[0].phrase.id)
    expect(firsts.size).toBeGreaterThan(1) // picked afresh each time the level starts
  })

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
  test('the story draws Crystal from her fight frames', async () => {
    const level = Dragons.dragons()
    const h = H.dragonsHarness(PhraseSettings.create(false, 1), level, await levelArt(level))
    H.step(h)
    expect(h.game.player.hidden).toBe(true)
  })

  test('the hue turn is its own quad flag', () => {
    expect(QuadFlags.hue).toBe(4)
    expect(QuadFlags.hue & (QuadFlags.wrapU | QuadFlags.fullScreen)).toBe(0)
  })
})

/** The final dragon, straight from the shortcut. */
function bossHarness(): H.DragonsHarness {
  const h = H.dragonsHarness(PhraseSettings.create(false, 1), Dragons.dragonBoss())
  H.step(h)
  return h
}

const aim = Pointer.createPointerAim()

/** Steps with her finger at (x, y) on the screen (null: lifted). */
function finger(h: H.DragonsHarness, x: number | null, y: number | null, steps = 3): void {
  for (let i = 0; i < steps; i++) {
    if (x === null || y === null) {
      H.step(h)
      continue
    }
    aim.x = x
    aim.y = y
    aim.pressX = x
    aim.pressY = y
    aim.pressed = true
    aim.pressedAt = h.now
    H.step(h, 1, aim)
  }
}

/** Spells every letter of the word she's on, the grown-up saying yes to each. */
function spellTheWord(h: H.DragonsHarness): void {
  const s = H.story(h)
  const boss = DragonStory.boss(s)
  for (let i = 0; i < BossScene.word(boss).length; i++) {
    H.until(h, 2, () => !SpellTrail.isLeaving(boss.trail))
    finger(h, i * 20, 0)
    finger(h, i * 20 + 100, 90)
    finger(h, null, null)
    DragonStory.grownUpOk(s)
    H.step(h)
  }
}

const FT = BossFinale.Tuning

/** The end of the final dragon, from Rhonoa rising. */
function finaleHarness(): H.DragonsHarness {
  const h = bossHarness()
  BossScene.skipToTheFinale(DragonStory.boss(H.story(h)))
  H.step(h)
  return h
}

/** A quick tap anywhere on the screen. */
function tap(h: H.DragonsHarness): void {
  aim.x = 100
  aim.y = 100
  aim.pressX = 100
  aim.pressY = 100
  aim.pressed = true
  aim.pressedAt = h.now
  H.step(h, 1, { ...aim })
  H.step(h)
}

/** On to Pip's "One", and then until `t` seconds after it. */
function count(h: H.DragonsHarness, t: number): void {
  const f = DragonStory.boss(H.story(h)).finale
  expect(H.until(h, 30, () => f.stage === 'count')).toBe(true)
  expect(H.until(h, 5, () => (f.countTime ?? 0) >= t)).toBe(true)
}

function said(h: H.DragonsHarness, line: CastleTalk.Line): number {
  return h.voice.lines.filter((l) => l.name === line.file).length
}

describe('BossSceneTests', () => {
  test('the talk plays in order with a pause, then the dragon flies into view and taunts', () => {
    const h = bossHarness()
    const s = H.story(h)
    const boss = DragonStory.boss(s)
    expect(boss.beat).toBe('relief')
    // NOTE: Swift checks there are no captions (every line recorded): under `bun test` there is no
    // asset index, so every line shows its caption; the caption is the line's.
    expect(h.hud.caption).toBe(BattleTalk.bossRelief[0].words)
    expect(h.voice.lines.map((l) => l.name)).toEqual([BattleTalk.bossRelief[0].file])
    expect(FightDragon.visible(s.dragon)).toBe(false) // they think it's over
    expect(BossScene.musicSet(boss)).toBeNull()
    H.until(h, 20, () => boss.beat === 'hush')
    H.step(h)
    expect(BossScene.musicHushed(boss)).toBe(true) // the pause hangs in the air
    H.until(h, 10, () => boss.beat === 'spotted')
    H.step(h)
    expect(h.voice.lines.at(-1)?.name).toBe(BattleTalk.bossSpotted[0].file)
    expect(BossScene.musicSet(boss)).toBeNull() // the music comes after her line
    H.until(h, 15, () => boss.beat === 'dread')
    expect(BossScene.musicSet(boss)).toBe(BossScene.music) // now the suspense music
    expect(FightDragon.visible(s.dragon)).toBe(true) // still crossing the far sky as she finishes
    expect(BossScene.musicHushed(boss)).toBe(false)
    H.until(h, 5, () => boss.beat === 'plea')
    H.step(h)
    expect(h.voice.lines.at(-1)?.name).toBe(BattleTalk.bossPlea[0].file)
    expect(FightDragon.visible(s.dragon)).toBe(false) // it has crossed the far sky and gone
    H.until(h, 30, () => boss.beat === 'arrival')
    expect(FightDragon.visible(s.dragon)).toBe(true)
    H.until(h, 6, () => boss.beat === 'taunt')
    H.step(h)
    expect(h.voice.lines.at(-1)?.name).toBe(BattleTalk.bossTaunt[0].file)
    expect(Math.abs(s.dragon.size - BossScene.Tuning.dragonSize)).toBeLessThan(0.001)
    expect(s.dragon.x).toBeGreaterThan(gameView(h).x) // on the right
    expect(h.voice.lines.map((l) => l.name)).toEqual(
      [...BattleTalk.bossRelief, ...BattleTalk.bossSpotted, ...BattleTalk.bossPlea, ...BattleTalk.bossTaunt].map((l) => l.file))
  })

  test('her finger draws, the grown-up judges each letter and the orb grows', () => {
    const h = bossHarness()
    const s = H.story(h)
    const boss = DragonStory.boss(s)
    BossScene.skipToTheSpells(boss)
    H.step(h)
    expect(boss.beat).toBe('spell')
    expect(h.hud.spellWord).toBe(BossScene.Tuning.words[0]) // the small word and the ✗ show
    expect(h.game.player.still).toBe(true) // the pad goes away, so a finger anywhere draws
    finger(h, -100, 0)
    expect(boss.drawing).toBe(true)
    expect(BossScene.pose(boss)).toBe('cast') // her wand comes up
    finger(h, 100, 0)
    finger(h, null, null)
    expect(boss.drawing).toBe(false)
    expect(BossScene.pose(boss)).toBe('free')
    expect(boss.trail.points.length).toBeGreaterThan(5) // the glitter stays for the grown-up to judge
    const stays = boss.trail.points.length
    H.run(h, 1)
    expect(boss.trail.points.length).toBe(stays)
    // A second stroke of the same letter.
    finger(h, 0, -100)
    finger(h, 0, 100)
    finger(h, null, null)
    expect(boss.trail.points.filter((pt) => pt.starts).length).toBe(2)
    // Not quite: it fizzles away and it's still the first letter.
    DragonStory.grownUpNo(s)
    expect(boss.letter).toBe(0)
    expect(boss.trail.leaving).toBe('falling')
    finger(h, 300, 300)
    expect(boss.drawing).toBe(false) // not while it's leaving
    H.until(h, 2, () => SpellTrail.isEmpty(boss.trail))
    // Right: it flies to the orb, the orb grows, on to the next letter.
    finger(h, -50, 0)
    finger(h, 50, 90)
    finger(h, null, null)
    expect(boss.orb.level).toBe(0)
    DragonStory.grownUpOk(s)
    expect(boss.letter).toBe(1)
    expect(boss.trail.leaving).toBe('flying')
    H.step(h)
    expect(h.hud.spellLetter).toBe(1)
    expect(Math.abs(boss.orb.level - 1 / BossScene.word(boss).length)).toBeLessThan(0.001)
    expect(boss.beat).toBe('spell')
  })

  test('every spell, then Rhonoa comes', () => {
    const h = bossHarness()
    const s = H.story(h)
    const boss = DragonStory.boss(s)
    BossScene.skipToTheSpells(boss)
    H.step(h)
    for (let n = 1; n <= BossScene.Tuning.words.length; n++) {
      expect(boss.beat).toBe('spell')
      expect(BossScene.word(boss)).toBe(BossScene.Tuning.words[n - 1])
      spellTheWord(h)
      expect(boss.beat).toBe('gather') // the whole word
      expect(h.hud.spellWord).toBeNull() // no word or ✗ while the spell goes off
      H.until(h, 3, () => boss.beat === 'charge')
      expect(BossScene.pose(boss)).toBe('cast')
      H.until(h, 4, () => boss.beat === 'storm')
      expect(boss.orb.charge).toBeGreaterThan(0.9) // the orb pulses with lightning
      const hurt = h.sound.count('dragonHurt')
      H.until(h, 5, () => boss.beat === 'blast')
      expect(boss.spells).toBe(n) // it explodes just as the bolt leaps
      expect(BossScene.pose(boss)).toBe('release')
      expect(boss.orb.level).toBe(0) // the orb is spent
      expect(h.sound.count('dragonHurt')).toBeGreaterThan(hurt)
      expect(FightDragon.visible(s.dragon)).toBe(true) // it's still there
      H.until(h, 5, () => boss.beat === 'ouch')
      H.until(h, 15, () => boss.beat === 'breather')
      if (n < BossScene.Tuning.words.length) H.until(h, 5, () => boss.beat === 'spell')
    }
    expect(BossScene.Tuning.words.length).toBe(7) // zap, boom, pop, bam, pow, bop, bang
    H.until(h, 5, () => boss.beat === 'finale')
    expect(boss.finale.stage).toBe('rising') // after the last spell Rhonoa comes
    expect(boss.finale.rhonoa.visible).toBe(true)
    expect(boss.finale.rhonoa.size).toBeLessThan(DragonStory.Tuning.rhonoaFarSize) // far off, behind the bank of cloud
    expect(s.whiteout).toBe(0)
  }, 60_000)

  test('configurable boss word count enters the finale after that many words', () => {
    const h = bossHarness()
    BattleSettings.setBossWords(h.hud.battle, 2)
    const boss = DragonStory.boss(H.story(h))
    BossScene.skipToTheSpells(boss)
    H.step(h)
    for (let n = 1; n <= 2; n++) {
      expect(boss.beat).toBe('spell')
      expect(BossScene.word(boss)).toBe(BossScene.Tuning.words[n - 1])
      spellTheWord(h)
      expect(H.until(h, 30, () => boss.beat === 'breather')).toBe(true)
      if (n < 2) expect(H.until(h, 5, () => boss.beat === 'spell')).toBe(true)
    }
    expect(H.until(h, 5, () => boss.beat === 'finale')).toBe(true)
    expect(boss.spells).toBe(2)
  }, 60_000)

  test('Twinkle and Pip attack while she spells, without it counting', () => {
    const h = bossHarness()
    const boss = DragonStory.boss(H.story(h))
    BossScene.skipToTheSpells(boss)
    const before = h.sound.count('throw')
    H.run(h, BossScene.Tuning.friendFirst + 2)
    expect(h.sound.count('throw')).toBe(before + 1) // the first friend
    H.run(h, BossScene.Tuning.friendEvery + DragonStory.Tuning.friendTurnFor)
    expect(h.sound.count('throw')).toBe(before + 2) // the other one, once the first is back
    expect(boss.spells).toBe(0)
    expect(boss.beat).toBe('spell')
  })

  test('Twinkle says the runes are growing for each right letter', () => {
    const h = bossHarness()
    const s = H.story(h)
    const boss = DragonStory.boss(s)
    BossScene.skipToTheSpells(boss)
    H.step(h)
    const growing = BattleTalk.bossRunesGrowing[0]
    const said = (): number => h.voice.lines.filter((l) => l.name === growing.file).length
    finger(h, -50, 0)
    finger(h, 50, 90)
    finger(h, null, null)
    DragonStory.grownUpNo(s)
    expect(said()).toBe(0)
    H.until(h, 2, () => SpellTrail.isEmpty(boss.trail))
    finger(h, -50, 0)
    finger(h, 50, 90)
    finger(h, null, null)
    DragonStory.grownUpOk(s)
    expect(said()).toBe(1)
    H.until(h, 2, () => !SpellTrail.isLeaving(boss.trail))
    DragonStory.grownUpOk(s)
    expect(said()).toBe(1) // she's still saying it
    H.until(h, growing.seconds + 1, () => TalkRunner.done(s.talk) && !SpellTrail.isLeaving(boss.trail))
    DragonStory.grownUpOk(s)
    expect(said()).toBe(2)
  })

  test('the dragon holds its beaten frame through its ouch and two seconds more', () => {
    const h = bossHarness()
    const s = H.story(h)
    const boss = DragonStory.boss(s)
    BossScene.skipToTheSpells(boss)
    H.step(h)
    spellTheWord(h)
    H.until(h, 15, () => boss.beat === 'blast')
    expect(s.dragon.beaten).toBe(false)
    H.until(h, 5, () => boss.beat === 'ouch')
    H.step(h)
    const owie = BattleTalk.bossHurt[0]
    const working = BattleTalk.bossHurt[1]
    expect(s.dragon.beaten).toBe(true)
    expect(h.voice.lines.at(-1)?.name).toBe(owie.file)
    H.until(h, 1, () => s.dragon.act === 'hover')
    expect(FightDragon.showsBeaten(s.dragon)).toBe(true)
    const start = boss.beatTime
    expect(H.until(h, 10, () => !s.dragon.beaten)).toBe(true)
    const held = boss.beatTime - start
    expect(Math.abs(held - (owie.seconds + BossScene.Tuning.beatenHold - start))).toBeLessThan(0.2) // its line and 2 s more
    expect(h.voice.lines.at(-1)?.name).toBe(working.file) // Pip after its line
    expect(boss.beat).toBe('ouch') // Pip's still talking
    H.until(h, 10, () => boss.beat === 'breather')
    H.until(h, 5, () => boss.beat === 'spell')
    expect(BossScene.word(boss)).toBe(BossScene.Tuning.words[1])
    expect(FightDragon.showsBeaten(s.dragon)).toBe(false)
  })

  test("the shortcut is in the grown-ups' list but not play order", () => {
    expect(LevelRegistry.next(Dragons.dragons())?.id).toBe('garden') // Level 5 follows after the final dragon
    expect(LevelRegistry.level('dragonBoss')?.story).toBe('dragonBoss')
    expect(LevelRegistry.title(Dragons.dragonBoss())).toBe('Level 4: The final dragon')
    expect(LevelRegistry.all().some((l) => l.id === 'dragonBoss')).toBe(false)
  })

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
  test('its chest, the orb and her wand are placed on the screen', async () => {
    const level = Dragons.dragonBoss()
    const h = H.dragonsHarness(PhraseSettings.create(false, 1), level, await levelArt(level))
    const s = H.story(h)
    H.step(h)
    BossScene.skipToTheSpells(DragonStory.boss(s))
    H.step(h)
    const wide = DragonStory.viewWide(s) / 2
    const high = DragonStory.Tuning.viewHeight / 2
    const v = gameView(h)
    FightDragon.chest(s.dragon, p)
    expect(Math.abs(p.x - v.x)).toBeLessThan(wide) // its chest, where the bolt strikes, is on the screen
    expect(Math.abs(p.y - v.y)).toBeLessThan(high)
    DragonStory.wandTip(s, q)
    expect(p.x).toBeGreaterThan(q.x) // the bolt goes from her wand across to it
    BossScene.orbAt(DragonStory.boss(s), q)
    expect(Math.abs(q.x)).toBeLessThan(0.5) // the orb is in the middle of the screen
    expect(q.y).toBeLessThan(0) // up above the action
  })

  test('Rhonoa rises far off, then flies up and they talk, then Pip counts', () => {
    const h = finaleHarness()
    const f = DragonStory.boss(H.story(h)).finale
    expect(f.stage).toBe('rising')
    H.until(h, 3, () => said(h, BattleTalk.bossRhonoaComing[0]) === 1)
    expect(said(h, BattleTalk.bossRhonoaComing[0])).toBe(1) // Twinkle as she first shows
    expect(f.rhonoa.size).toBeLessThan(DragonStory.Tuning.rhonoaFarSize)
    expect(H.until(h, 10, () => f.stage === 'rally')).toBe(true)
    expect(Math.abs(f.rhonoa.size - 1)).toBeLessThan(0.01) // right up beside them
    expect(f.rhonoa.facing).toBe(1) // facing the dragon
    expect(H.until(h, 15, () => f.stage === 'onThree')).toBe(true)
    expect(BossFinale.wantsStrike(f)).toBe(false) // not before the count
    count(h, BossFinale.strikeAt(f) - 0.05)
    const lines = [...BattleTalk.bossRhonoaComing, ...BattleTalk.bossRally, ...BattleTalk.bossOnThree, ...BattleTalk.bossCount]
      .map((l) => l.file)
    expect(h.voice.lines.map((l) => l.name).slice(-lines.length)).toEqual(lines)
    expect(BossFinale.wantsStrike(f)).toBe(true)
  })

  test('striking on three kicks it out of the sky and they celebrate, then white', () => {
    const h = finaleHarness()
    const s = H.story(h)
    const f = DragonStory.boss(s).finale
    count(h, BossFinale.strikeAt(f) - 0.05)
    tap(h)
    expect(H.until(h, 1, () => f.stage === 'triumph')).toBe(true) // all four at once
    expect(f.misses).toBe(0)
    expect(H.until(h, FT.triumphFor + 1, () => f.stage === 'kick')).toBe(true)
    expect(s.dragon.beaten).toBe(true)
    expect(H.until(h, 2, () => f.stage === 'flung')).toBe(true)
    expect(s.dragon.act).toBe('ejected') // kicked clean out of the sky
    const size = s.dragon.size
    H.run(h, 1)
    expect(s.dragon.size).toBeLessThan(size) // dwindling into the distance
    expect(H.until(h, FT.flungFor + 1, () => !FightDragon.visible(s.dragon))).toBe(true)
    expect(H.until(h, 5, () => f.stage === 'huddle')).toBe(true)
    expect(H.until(h, FT.huddleFor + 0.5, () => f.stage === 'celebrate')).toBe(true)
    expect(s.pip.facesLeft).toBe(true) // the ring faces in
    expect(f.rhonoa.facing).toBe(-1)
    expect(h.game.player.x).toBeLessThan(DragonStory.spot(s, FT.centre.x, FT.centre.y, p).x) // Crystal on the left of the light
    H.until(h, FT.weDidItAt + 0.2, () => said(h, BattleTalk.bossWeDidIt[0]) === 1)
    expect(said(h, BattleTalk.bossWeDidIt[0])).toBe(1)
    expect(H.until(h, FT.celebrateFor + 1, () => f.stage === 'fade')).toBe(true)
    expect(H.until(h, FT.fadeFor + 1, () => s.phase === 'end')).toBe(true)
    expect(Math.abs(s.whiteout - 1)).toBeLessThan(0.01)
    expect(h.game.outcome).toBe('completed')
  })

  test('too soon fizzles, and after a pause Pip counts again', () => {
    const h = finaleHarness()
    const s = H.story(h)
    const f = DragonStory.boss(s).finale
    count(h, 0.3)
    const fizzles = h.sound.count('fizzle')
    tap(h)
    expect(f.struck).toBe(true)
    expect(h.sound.count('fizzle')).toBeGreaterThan(fizzles) // her wand fizzles there and then
    tap(h)
    expect(H.until(h, 5, () => f.stage === 'push')).toBe(true) // they still strike on three
    expect(H.until(h, 1, () => f.stage === 'miss')).toBe(true)
    expect(f.misses).toBe(1)
    expect(s.dragon.talking).toBe(true) // it laughs
    expect(said(h, BattleTalk.bossOnThree[0])).toBe(1)
    expect(H.until(h, FT.missFor + 0.2, () => f.stage === 'onThree')).toBe(true)
    expect(said(h, BattleTalk.bossOnThree[0])).toBe(2) // Pip again
    expect(f.struck).toBe(false) // a new try
    count(h, BossFinale.strikeAt(f))
    tap(h)
    expect(H.until(h, 1, () => f.stage === 'triumph')).toBe(true)
  })

  test('too late or never misses, and a late tap does nothing', () => {
    const h = finaleHarness()
    const f = DragonStory.boss(H.story(h)).finale
    count(h, BossFinale.strikeAt(f))
    expect(H.until(h, FT.late + 0.2, () => f.stage === 'miss')).toBe(true) // nobody joined them
    tap(h)
    expect(f.stage).toBe('miss')
    expect(f.misses).toBe(1)
    // Just after "Three!" counts too (a little more now, after a miss).
    count(h, BossFinale.strikeAt(f) + FT.late)
    expect(f.stage).toBe('push')
    tap(h)
    expect(H.until(h, 1, () => f.stage === 'triumph')).toBe(true)
  })

  test('the wand button strikes too', () => {
    const h = finaleHarness()
    const f = DragonStory.boss(H.story(h)).finale
    count(h, BossFinale.strikeAt(f) - 0.1)
    H.hold(h, Controls.Action.attack, true)
    H.step(h)
    H.hold(h, Controls.Action.attack, false)
    H.step(h)
    expect(f.struck).toBe(true)
    expect(H.until(h, 1, () => f.stage === 'triumph')).toBe(true)
  })

  test("the grown-up's ok makes the next one count", () => {
    const h = finaleHarness()
    const s = H.story(h)
    const f = DragonStory.boss(s).finale
    expect(H.until(h, 30, () => f.stage === 'onThree')).toBe(true)
    DragonStory.grownUpOk(s)
    expect(f.assisted).toBe(true)
    expect(H.until(h, 10, () => f.stage === 'triumph')).toBe(true) // with no tap at all
  })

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
