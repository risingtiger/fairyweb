// The scenarios of swift-golden/main.swift, run on the TypeScript: the same calls in the same order,
// recorded the same way (rows of state, the quads drawn, and `extra`: particles or gem lists), so
// golden.test.ts can compare them with golden.json. Keep the two files in step.
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as Bundle from '../../../src/engine/core/bundle'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import { f32, f32Add } from '../../../src/engine/core/math'
import type { Vec2 } from '../../../src/engine/core/math'
import * as ParticlePool from '../../../src/engine/fx/particlePool'
import * as Terrain from '../../../src/engine/physics/terrain'
import type * as Camera from '../../../src/engine/render/camera'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { QUAD_VEC4S, QUADS_BASE } from '../../../src/engine/render/shaderTypes'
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
import * as SkyFall from '../../../src/game/battle/skyFall'
import * as SpellMagic from '../../../src/game/battle/spellMagic'
import * as SpellOrb from '../../../src/game/battle/spellOrb'
import * as SpellTrail from '../../../src/game/battle/spellTrail'
import * as WandTier from '../../../src/game/battle/wandTier'
import * as SkyAtlas from '../../../src/game/clouds/skyAtlas'
import type * as SkyFrame from '../../../src/game/clouds/skyFrame'
import * as Effects from '../../../src/game/fx/effects'
import * as Pointer from '../../../src/engine/input/pointer'
import * as ParallaxBackground from '../../../src/engine/render/parallaxBackground'
import { f32Add as add32, f32 as fr, TAU as TWO_PI } from '../../../src/engine/core/math'
import * as BossFinale from '../../../src/game/battle/bossFinale'
import * as BossScene from '../../../src/game/battle/bossScene'
import * as DragonStory from '../../../src/game/battle/dragonStory'
import * as TalkRunner from '../../../src/game/clouds/talkRunner'
import * as AudioMix from '../../../src/game/config/audioMix'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Game from '../../../src/game/game'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as Dragons from '../../../src/game/world/dragons'
import * as HudModel from '../../../src/hud/hudModel'
import { recordingSound, recordingVoice } from '../quest/harness'
import { shippedSize } from '../../shippedSize'

const root = `${import.meta.dir}/../../../assets-src`
const dt = GameLoop.dt

export type Recording = { rows: number[][]; quads: number[][]; extra: number[][]; voice?: string[] }

const b = (x: boolean): number => (x ? 1 : 0)

/** An image's width and height, from the texture the game ships for it (`path` names the master PNG). */
async function pngSize(path: string): Promise<[number, number]> {
  return shippedSize(path.replace(/\.png$/, ''))
}

/** Every sheet decodes over a 2048 × 2048 stand-in texture, as main.swift's. */
async function sheet(name: string, folder = name): Promise<SpriteSheet.SpriteSheet> {
  const json = (await Bun.file(`${root}/sprites/${folder}/${name}.json`).json()) as SpriteSheet.SheetFile
  return SpriteSheet.decode(json, Texture.create(null, name, 2048, 2048))
}

/** An atlas over a texture of its image's size. */
async function atlas(name: string): Promise<SkyAtlas.SkyAtlas> {
  const json = (await Bun.file(`${root}/sprites/${name}/${name}.json`).json()) as Assets.Json
  const [w, h] = await pngSize(`sprites/${name}/${name}.png`)
  const a = SkyAtlas.create({ texture: Texture.create(null, name, w, h), json })
  if (a === null) throw new Error(`${name} does not decode`)
  return a
}

/** The quads `r` holds from `from` on, 17 numbers each (main.swift's order: … param, shape, flags). */
function readQuads(r: Quads.Quads, from = 0): number[] {
  const out: number[] = []
  for (let q = from; q < r.quadCount; q++) {
    const o = (QUADS_BASE + q * QUAD_VEC4S) * 4
    for (let i = 0; i < 15; i++) out.push(r.data[o + i])
    const packed = r.data[o + 15]
    out.push(packed & 0xff, Math.floor(packed / 65536) & 0xff)
  }
  return out
}

type Rec = Recording & { r: Quads.Quads; row: (k: number, v: number[]) => void; take: (k: number) => void; takeExtra: (k: number) => void }

function rec(): Rec {
  const r = Quads.create(null)
  r.glowLayersEnabled = false
  const out: Rec = {
    rows: [], quads: [], extra: [], r,
    row: (k, v) => out.rows.push([k, ...v]),
    take: (k) => {
      out.quads.push([k, ...readQuads(r)])
      Quads.endFrame(r)
      begin(r)
    },
    takeExtra: (k) => {
      out.extra.push([k, ...readQuads(r)])
      Quads.endFrame(r)
      begin(r)
    },
  }
  begin(r)
  return out
}

/** A fresh frame in a view centred on (0, 0), as the Swift stub starts. */
function begin(r: Quads.Quads): void {
  Quads.beginFrame(r)
  Quads.setView(r, 0, 0, 1440, 1080)
}

function done(x: Rec): Recording {
  return { rows: x.rows, quads: x.quads, extra: x.extra }
}

export type Art = {
  skyThings: SkyAtlas.SkyAtlas
  battleThings: BattleArt.BattleThings
  bossThings: BattleArt.BossThings
  finaleThings: BattleArt.FinaleThings
  sheets: Map<string, SpriteSheet.SpriteSheet>
  layers: Map<string, Texture.Texture>
}

export async function loadArt(): Promise<Art> {
  const sheets = new Map<string, SpriteSheet.SpriteSheet>()
  for (const n of ['dragon-fight', 'fire', 'boss-dragon', 'rhonoa', 'pip-wings-emerald', 'pip-hover', 'pip-fight', 'elf', 'magic',
    'magic-star']) {
    sheets.set(n, await sheet(n))
  }
  sheets.set('elf-moves', await sheet('elf-moves', 'elf'))
  const layers = new Map<string, Texture.Texture>()
  for (const n of BattleArt.layers) {
    const [w, h] = await pngSize(`scenes/fairyland/${n}.png`)
    layers.set(n, Texture.create(null, n, w, h))
  }
  const art: Art = {
    skyThings: await atlas('sky-things'),
    battleThings: BattleArt.createBattleThings(await atlas('battle-things')) as BattleArt.BattleThings,
    bossThings: BattleArt.createBossThings(await atlas('boss-things')) as BattleArt.BossThings,
    finaleThings: BattleArt.createFinaleThings(await atlas('finale-things')) as BattleArt.FinaleThings,
    sheets, layers,
  }
  return art
}

function s(art: Art, name: string): SpriteSheet.SpriteSheet {
  const x = art.sheets.get(name)
  if (x === undefined) throw new Error(name)
  return x
}

// MARK: Camera

export function camera(): Recording {
  const x = rec()
  const cam = BattleCamera.create(1080, 100)
  const target: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
  const v: Camera.CameraView = { x: 0, y: 0, width: 0, height: 0 }
  for (let k = 0; k < 240; k++) {
    cam.target.x = 100 + 2.5 * k
    cam.target.y = 20 * Math.sin(k * 0.05)
    if (k === 150) BattleCamera.reset(cam, -500, 30)
    BattleCamera.update(cam, dt, target)
    BattleCamera.frame(cam, 0.25, 4 / 3, v)
    x.row(k, [cam.centre.x, cam.centre.y, v.x, v.y, v.width, v.height])
  }
  return done(x)
}

// MARK: The dragon

const acts: FightDragon.Act[] = ['hidden', 'hover', 'fly', 'windup', 'blow', 'exhale', 'hurt', 'defeat', 'ejected']

export function dragon(sheetArt: SpriteSheet.SpriteSheet | null, fire: SpriteSheet.SpriteSheet | null, hue: number,
  tint: Color.Color, eject: boolean): Recording {
  const x = rec()
  const dr = FightDragon.create(sheetArt, fire)
  dr.hue = hue
  dr.tint = tint
  const m: Vec2 = { x: 0, y: 0 }
  const c: Vec2 = { x: 0, y: 0 }
  const f: Vec2 = { x: 0, y: 0 }
  for (let k = 0; k < 2100; k++) {
    switch (k) {
      case 0: FightDragon.put(dr, 400, -50, 0.85); break
      case 30: FightDragon.windUp(dr, -700, 120); break
      case 200: FightDragon.blow(dr, 1.6); break
      case 430: FightDragon.hurt(dr); break
      case 450: dr.talking = true; break
      case 520: dr.talking = false; dr.beaten = true; break
      case 600: dr.beaten = false; FightDragon.drift(dr, 300, -120, 1.0); break
      case 760: FightDragon.flashNow(dr); break
      case 800: FightDragon.fly(dr, 1600, -200, 450, -60, 0.3, 0.85, 2.5, 120); break
      case 1150: if (eject) FightDragon.eject(dr, 1400, -600, 2.8); else FightDragon.defeat(dr); break
      case 1600: if (eject) FightDragon.put(dr, 300, 0, 1.08, 1); break
      case 1700: if (eject) FightDragon.hide(dr); break
    }
    if (k > 30 && k < 200) FightDragon.aimAt(dr, -700 + 2 * k, 120 + k)
    FightDragon.update(dr, dt)
    if (k % 4 === 0 || (k >= 1150 && k < 1160)) {
      FightDragon.mouth(dr, m)
      FightDragon.chest(dr, c)
      FightDragon.fireDirection(dr, f)
      x.row(k, [acts.indexOf(dr.act), dr.actTime, dr.x, dr.y, dr.size, dr.aim, dr.fireOut, dr.fade, dr.strokes,
        FightDragon.reelStep(dr), b(FightDragon.reeling(dr)), b(FightDragon.gone(dr)), b(FightDragon.busy(dr)),
        b(FightDragon.landed(dr)), b(FightDragon.showsBeaten(dr)), FightDragon.charge(dr), m.x, m.y, c.x, c.y,
        FightDragon.fireLength(dr), f.x, f.y, b(FightDragon.fireHits(dr, m.x + f.x * 600, m.y + f.y * 600)),
        b(FightDragon.fireHits(dr, m.x + f.x * 1200, m.y + f.y * 1200 + 200)), b(FightDragon.fireHits(dr, -900, 100)),
        FightDragon.ejectProgress(dr), b(FightDragon.visible(dr))])
    }
    if (k % 10 === 0) {
      FightDragon.draw(dr, x.r, 0.5)
      x.take(k)
    }
  }
  return done(x)
}

// MARK: Rhonoa

const rhonoaActs: Rhonoa.Act[] = ['fly', 'rear', 'lunge', 'buck', 'kick', 'cheer']

export function rhonoa(sheetArt: SpriteSheet.SpriteSheet | null): Recording {
  const x = rec()
  const rh = Rhonoa.create(sheetArt)
  const h: Vec2 = { x: 0, y: 0 }
  const kh: Vec2 = { x: 0, y: 0 }
  const mk: Vec2 = { x: 0, y: 0 }
  const mid: Vec2 = { x: 0, y: 0 }
  for (let k = 0; k < 1200; k++) {
    switch (k) {
      case 0: Rhonoa.fly(rh, 1500, -300, 300, -100, 0.08, 1, 3.4, 200); break
      case 450: rh.talking = true; break
      case 560: rh.talking = false; Rhonoa.show(rh, 'rear'); break
      case 640: Rhonoa.show(rh, 'lunge'); break
      case 720: Rhonoa.show(rh, 'buck'); rh.facing = -1; break
      case 780: Rhonoa.show(rh, 'kick'); break
      case 840: Rhonoa.show(rh, 'cheer'); break
      case 900: Rhonoa.show(rh, 'fly'); Rhonoa.flyTo(rh, 600, -300, 1.2, 60); break
      case 1000: rh.talking = true; break
    }
    if (k >= 420 && k < 700) Rhonoa.hover(rh, 300 + 80 * Math.sin(k * 0.02), -100)
    Rhonoa.update(rh, dt)
    Rhonoa.hornTip(rh, h)
    Rhonoa.kickHooves(rh, kh)
    Rhonoa.middleKickingAt(rh, 500, -50, mk)
    Rhonoa.middle(rh, mid)
    if (k % 2 === 0) {
      x.row(k, [rh.x, rh.y, rh.size, rh.facing, rhonoaActs.indexOf(rh.act), Rhonoa.progress(rh), b(Rhonoa.moving(rh)),
        b(rh.visible), h.x, h.y, kh.x, kh.y, mk.x, mk.y, mid.x])
    }
    if (k % 20 === 0) {
      Rhonoa.draw(rh, x.r, 0.5)
      x.take(k)
    }
  }
  return done(x)
}

// MARK: Pip and the falls

const poses: BattlePip.Pose[] = ['flying', 'ready', 'throwing', 'hurt', 'tumbling', 'cheering']
const stages: SkyFall.Stage[] = ['dropping', 'caught', 'carried', 'done']

function fallRow(f: SkyFall.SkyFall | null): number[] {
  if (f === null) return [-1, 0, 0, 0, 0, 0, 0, 0, 0]
  return [stages.indexOf(f.stage), f.time, f.feet.x, f.feet.y, f.puff.x, f.puff.y, f.spin, b(SkyFall.done(f)),
    b(SkyFall.puffShows(f))]
}

export function pip(art: Art, wings: SpriteSheet.SpriteSheet | null, hover: SpriteSheet.SpriteSheet | null,
  fight: SpriteSheet.SpriteSheet | null, things: SkyAtlas.SkyAtlas | null, battle: BattleArt.BattleThings | null): Recording {
  const x = rec()
  const elf = Npc.createSheets(-500, 1, Terrain.create(), s(art, 'elf'), s(art, 'elf-moves'))
  const p = BattlePip.create(elf, wings, hover, fight)
  let fall: SkyFall.SkyFall | null = null
  let clock = 0
  const c: Vec2 = { x: 0, y: 0 }
  const h: Vec2 = { x: 0, y: 0 }
  const feet: Vec2 = { x: 0, y: 0 }
  for (let k = 0; k < 1200; k++) {
    clock = f32Add(clock, dt)
    switch (k) {
      case 0: BattlePip.put(p, -500, -100); break
      case 120: BattlePip.fly(p, -200, -250, 1.0, 80); break
      case 300: BattlePip.show(p, 'ready'); break
      case 340: BattlePip.show(p, 'throwing'); break
      case 420: BattlePip.show(p, 'flying'); break
      case 480: BattlePip.show(p, 'hurt'); break
      case 520:
        BattlePip.feet(p, feet)
        fall = SkyFall.create(feet.x, feet.y)
        BattlePip.show(p, 'tumbling')
        break
      case 1000: BattlePip.show(p, 'cheering'); p.facesLeft = true; break
      case 1100: p.facesLeft = false; BattlePip.show(p, 'flying'); break
    }
    if (k < 300) BattlePip.hold(p, -500 + k, -100)
    if (fall !== null) {
      SkyFall.step(fall, dt, -480 + 0.5 * (k - 520), -120)
      BattlePip.update(p, dt, fall.feet, fall.spin)
      if (SkyFall.done(fall)) {
        fall = null
        BattlePip.show(p, 'flying')
      }
    } else {
      BattlePip.update(p, dt)
    }
    BattlePip.chest(p, c)
    BattlePip.hand(p, h)
    BattlePip.feet(p, feet)
    if (k % 2 === 0) {
      x.row(k, [BattlePip.x(p), BattlePip.y(p), poses.indexOf(p.pose), p.poseTime, p.home.x, p.home.y, p.spin,
        b(BattlePip.moving(p)), c.x, c.y, h.x, h.y, b(BattlePip.paintedTumble(p)), feet.x, ...fallRow(fall)])
    }
    if (k % 10 === 0) {
      if (fall !== null && SkyFall.puffShows(fall)) {
        BattleFriends.drawDandypuff(x.r, things, battle, fall.puff.x, fall.puff.y, 0.9, clock)
      }
      BattlePip.draw(p, x.r, 0.5)
      x.take(k)
    }
  }
  return done(x)
}

export function fallAlone(): Recording {
  const x = rec()
  const f = SkyFall.create(100, 0, 0, -330)
  for (let k = 0; k < 500; k++) {
    SkyFall.step(f, dt, -200 + k, -300)
    x.row(k, fallRow(f))
  }
  return done(x)
}

export function dandypuffs(art: Art): Recording {
  const x = rec()
  const reaches: (number | null)[] = [null, 400, 50]
  const arts: [SkyAtlas.SkyAtlas | null, BattleArt.BattleThings | null][] = [
    [art.skyThings, art.battleThings], [null, art.battleThings], [null, null], [art.skyThings, null],
  ]
  let k = 0
  for (const [things, battle] of arts) {
    for (const reach of reaches) {
      for (const time of [f32(0.3), f32(2.7)]) {
        BattleFriends.drawDandypuff(x.r, things, battle, 120, -40, 0.9, time, 0.8, reach)
        x.take(k)
        k += 1
      }
    }
  }
  return done(x)
}

// MARK: The magic

function kinds(m: BattleMagic.BattleMagic): number {
  return m.arrivals.reduce((a, k) => a * 3 + (k === 'star' ? 1 : 2), 0)
}

export function magic(battle: BattleArt.BattleThings | null, magicSheet: SpriteSheet.SpriteSheet | null,
  star: SpriteSheet.SpriteSheet | null): Recording {
  const x = rec()
  const effects = Effects.create()
  const m = BattleMagic.create(effects, battle, magicSheet, star)
  for (let k = 0; k < 300; k++) {
    let event = true
    switch (k) {
      case 10: BattleMagic.zap(m, -300, -100, 400, -50, WandTier.at(3).glow); break
      case 40: BattleMagic.throwStar(m, -500, -200, 400, -50); break
      case 60: BattleMagic.throwSeed(m, -450, 0, 380, -40); break
      case 90: BattleMagic.fizzle(m, -200, -120, WandTier.at(6).glow); break
      case 150: BattleMagic.zap(m, -250, -80, 420, -30, WandTier.at(0).glow); break
      default: event = false
    }
    if (event) {
      ParticlePool.draw(effects.particles, x.r)
      x.takeExtra(k)
    }
    BattleMagic.update(m, dt)
    if (m.arrivals.length > 0) {
      ParticlePool.draw(effects.particles, x.r)
      x.takeExtra(k)
    }
    x.row(k, [m.shots.length, m.bolts.length, m.bursts.length, kinds(m), b(BattleMagic.busy(m)), effects.particles.count])
    if (k % 6 === 0) {
      BattleMagic.draw(m, x.r)
      x.take(k)
    }
  }
  return done(x)
}

export function wands(art: Art): Recording {
  const x = rec()
  let k = 0
  for (const battle of [null, art.battleThings]) {
    for (let tier = -1; tier <= 7; tier++) {
      for (const glow of [0, 0.5, 1]) {
        BattleMagic.drawWand(x.r, battle, tier, -100, 40, -0.9, 1.3, glow, f32(1.7), 0.9)
        x.take(k)
        k += 1
      }
    }
  }
  x.row(0, [BattleMagic.wandLength(true, 1.3), BattleMagic.wandLength(false, 0.7)])
  return done(x)
}

// MARK: The gems and the potion

export function gems(battle: BattleArt.BattleThings | null): Recording {
  const x = rec()
  const effects = Effects.create()
  const sky = GemSky.create(effects, battle)
  let clock = 0
  const p: Vec2 = { x: 0, y: 0 }
  const her: Vec2 = { x: 0, y: 0 }
  for (let k = 0; k < 1100; k++) {
    clock = f32Add(clock, dt)
    const view: Camera.CameraView = { x: k * 2.5, y: 0, width: 1440, height: 1080 }
    switch (k) {
      case 0: GemSky.shower(sky); break
      case 300: GemSky.startField(sky, view.x + 900); break
      case 800: GemSky.stopField(sky); break
      case 950: GemSky.clear(sky); break
      case 960: GemSky.shower(sky); break
    }
    let grabbed = -1
    if ([200, 400, 450, 600, 700, 1000].includes(k)) {
      const g = sky.gems.find((e) => !e.drifting && e.x < view.x + 0.4 * view.width) ?? sky.gems[0] ?? null
      if (g !== null) {
        GemSky.at(sky, g, p)
        ParticlePool.clear(effects.particles)
        grabbed = b(GemSky.grab(sky, p.x + 10, p.y + 5, 150))
        ParticlePool.draw(effects.particles, x.r)
        x.takeExtra(k)
      }
    }
    GemSky.update(sky, dt, view)
    let sx = 0
    let sy = 0
    let sk = 0
    let sa = 0
    for (const g of sky.gems) {
      sx += g.x
      sy += g.y
      sk += g.kind
      sa += g.age
    }
    x.row(k, [sky.gems.length, sky.caught, b(GemSky.showering(sky)), b(sky.spawning), sky.caughtNow.length, sx, sy, sk, sa,
      effects.particles.count, grabbed])
    if (k % 100 === 0) {
      x.extra.push([-k - 1, ...sky.gems.flatMap((g) => [g.kind, g.x, g.y, g.vx, g.vy, g.phase, g.age, b(g.drifting)])])
    }
    if (k % 50 === 0) {
      let at: Vec2 | null = null
      if (sky.gems.length > 0) {
        GemSky.at(sky, sky.gems[0], her)
        her.x += 30
        her.y += 20
        at = her
      }
      GemSky.draw(sky, x.r, at, 200, clock)
      x.take(k)
    }
  }
  return done(x)
}

const potionStages: Potion.Stage[] = ['hidden', 'appearing', 'waiting', 'sinking', 'popped', 'leaving']

export function potion(battle: BattleArt.BattleThings | null): Recording {
  const x = rec()
  const p = Potion.create(battle)
  const m: Vec2 = { x: 0, y: 0 }
  for (let k = 0; k < 900; k++) {
    switch (k) {
      case 0: Potion.appear(p, 10, 0.83); break
      case 260: Potion.sink(p); break
      case 600: Potion.leave(p); break
      case 720: Potion.appear(p, 4, 0.3); break
    }
    if ((k >= 30 && k <= 210 && k % 20 === 10) || (k >= 740 && k <= 800 && k % 10 === 0) || k === 300) {
      Potion.add(p, k - 400, 200)
    }
    Potion.update(p, dt)
    Potion.mouth(p, m)
    x.row(k, [potionStages.indexOf(p.stage), p.stageTime, p.goal, p.count, p.level, b(Potion.full(p)), b(Potion.visible(p)),
      b(Potion.ready(p)), m.x, m.y])
    if (k % 10 === 0) {
      Potion.draw(p, x.r)
      x.take(k)
    }
  }
  return done(x)
}

// MARK: The spell

const leavings: SpellTrail.Leaving[] = ['stays', 'flying', 'falling']
const TRAIL_TINT = Color.rgb(255, 214, 120)

export function trail(): Recording {
  const x = rec()
  const t = SpellTrail.create()
  for (let k = 0; k < 760; k++) {
    let grew = -1
    if (k === 0) SpellTrail.begin(t, -300, 100)
    if (k >= 1 && k < 120) grew = b(SpellTrail.move(t, -300 + 4 * k, 100 + 60 * Math.sin(f32(k * f32(0.08)))))
    if (k === 120) SpellTrail.flyAway(t, 0, -300)
    if (k === 130) grew = b(SpellTrail.move(t, 0, 0))
    if (k === 260) SpellTrail.begin(t, 100, 0)
    if (k > 260 && k < 300) grew = b(SpellTrail.move(t, 100 + 3 * (k - 260), 2 * (k - 260)))
    if (k === 300) SpellTrail.begin(t, 150, 50)
    if (k > 300 && k < 340) grew = b(SpellTrail.move(t, 150 - 7 * (k - 300), 50 + 9 * (k - 300)))
    if (k === 340) SpellTrail.fizzle(t)
    if (k === 500) SpellTrail.begin(t, -600, 0)
    if (k > 500 && k < 700) grew = b(SpellTrail.move(t, -600 + 60 * (k - 500), 40 * Math.sin(f32(k * f32(0.1)))))
    if (k === 720) SpellTrail.clear(t)
    SpellTrail.update(t, dt)
    const n = t.points.length
    const first = n > 0 ? t.points[0].at : { x: 0, y: 0 }
    const last = n > 0 ? t.points[n - 1].at : { x: 0, y: 0 }
    let seeds = 0
    for (const p of t.points) seeds = f32(seeds + p.seed)
    x.row(k, [n, leavings.indexOf(t.leaving), b(SpellTrail.isEmpty(t)), b(SpellTrail.isLeaving(t)), first.x, first.y, last.x, last.y,
      seeds, grew])
    if ([60, 118, 125, 150, 280, 330, 345, 380, 600, 698].includes(k)) {
      SpellTrail.draw(t, x.r, TRAIL_TINT)
      x.take(k)
    }
  }
  return done(x)
}

export function orb(art: BattleArt.BossThings | null): Recording {
  const x = rec()
  const o = SpellOrb.create()
  o.at.x = 0
  o.at.y = -330
  for (let k = 0; k < 700; k++) {
    switch (k) {
      case 30: SpellOrb.set(o, 0.25); break
      case 90: SpellOrb.set(o, 0.5); break
      case 150: SpellOrb.set(o, 0.75); break
      case 210: SpellOrb.set(o, 1); break
      case 520: SpellOrb.spent(o); break
      case 600: SpellOrb.set(o, 1.4); break
    }
    if (k >= 260 && k < 400) o.charge = Math.min(1, f32((k - 260) / 60))
    if (k >= 400 && k < 520) o.storm = f32((k - 400) / 120)
    SpellOrb.update(o, dt)
    x.row(k, [o.level, o.charge, o.storm, SpellOrb.radius(o)])
    if (k % 35 === 0) {
      SpellOrb.draw(o, x.r, art, 0.9)
      x.take(k)
    }
  }
  return done(x)
}

const RUNE = Color.rgb(200, 170, 255)
const BOLT = Color.rgb(190, 150, 255)
const WHITE = Color.rgb(255, 255, 255)

export function spellPieces(art: Art): Recording {
  const x = rec()
  let k = 0
  for (const boss of [null, art.bossThings]) {
    for (let i = 0; i < 14; i++) RuneGlyphs.draw(x.r, boss, i, i * 90 - 600, 100, 70, f32(0.3 * i), RUNE, f32(0.8))
    x.take(k)
    k += 1
    const storms: [number, number][] = [[0, 0], [0.0005, 1], [0.1, 0.5], [0.3, 1.2], [0.6, 2.0], [1.0, 3.3]]
    for (const [u, time] of storms) {
      SpellMagic.drawRuneStorm(x.r, boss, 0, -330, f32(u), f32(time))
      x.take(k)
      k += 1
    }
  }
  SpellMagic.drawLightning(x.r, -300, 50, 250, -180, 60, 6, 110, 7, 12345, BOLT, f32(0.7))
  SpellMagic.drawLightning(x.r, 0, 0, 0.5, 0.5, 60, 6, 110, 7, 1, BOLT)
  SpellMagic.drawLightning(x.r, 0, 0, 50, 50, 60, 6, 110, 0, 1, BOLT)
  SpellMagic.drawLightning(x.r, 10, 20, -400, 300, 22, 3, 20, 4, 4_000_000_000, WHITE, 1)
  x.take(k)
  k += 1
  for (const time of [0, f32(1.3), f32(7.9)]) {
    SpellMagic.drawSpellThread(x.r, -200, 300, 0, -330, time)
    x.take(k)
    k += 1
  }
  return done(x)
}

// MARK: The sky

export function sky(art: Art, layers: boolean, things: SkyAtlas.SkyAtlas | null, width: number): Recording {
  const x = rec()
  const textures = layers ? art.layers : new Map<string, Texture.Texture>()
  const assets = Assets.create(Assets.headless().background, null, null, null, null, [], null, null, textures, new Map(), new Map(),
    new Map())
  const sk = FairylandSky.create(assets, things)
  for (let k = 0; k < 600; k++) {
    FairylandSky.update(sk, dt)
    if (k % 60 === 0) {
      const v: Camera.CameraView = { x: -1500 + k * 5, y: 0, width, height: 1080 }
      FairylandSky.drawFar(sk, x.r, v)
      FairylandSky.drawBank(sk, x.r, v)
      FairylandSky.drawNear(sk, x.r, v)
      x.take(k)
    }
  }
  x.row(0, [FairylandSky.positiveMod(-7.5, 2), FairylandSky.positiveMod(7.5, 2), FairylandSky.positiveMod(-4, 2)])
  return done(x)
}

// MARK: The art's frames

function frameRow(f: SkyFrame.SkyFrame | null): number[] {
  if (f === null) return [-1]
  return [f.u0, f.v0, f.u1, f.v1, f.w, f.h, f.anchor.x, f.anchor.y, f.span.x, f.span.y]
}

export function artFrames(art: Art): Recording {
  const x = rec()
  const t = art.battleThings
  const boss = art.bossThings
  const finale = art.finaleThings
  const lists: (SkyFrame.SkyFrame | null)[][] = [
    t.wands, t.gems, [t.gemGlint, t.bottle, t.liquid, t.cork], t.puffs, t.bolts, t.bursts, t.sparks, t.seeds, t.pops, t.koStars,
    t.defeatBursts, boss.orbs, boss.runes, [boss.circle], boss.bolts, boss.bursts,
    [finale.shield], finale.shards, [finale.starOff], finale.stars, [finale.sigil, finale.puff, finale.kick, finale.beam],
  ]
  lists.forEach((list, i) => x.row(i, list.flatMap(frameRow)))
  x.extra.push([b(BattleArt.createBattleThings(null) === null), b(BattleArt.createBossThings(null) === null),
    b(BattleArt.createFinaleThings(null) === null)])
  return done(x)
}

// MARK: The final dragon

const bossPoses: BossScene.Pose[] = ['free', 'cheer', 'cast', 'release']

/** The final dragon, from its first frame (the story begins it as `start` skips to it) through the
 *  talk, two spells and its finale to the end: main.swift's `boss`, with the real story under it (no
 *  story step runs; the scene, the talk and the dragon step as the story's `update` steps them). */
export async function boss(withArt: boolean): Promise<Recording> {
  // No asset index, whatever an earlier test file left installed: main.swift has no recorded lines.
  Bundle.use('./assets/', {})
  const x = rec()
  const sheets = new Map<string, SpriteSheet.SpriteSheet>()
  const atlases = new Map<string, Assets.Atlas>()
  if (withArt) {
    sheets.set(BattleArt.bossDragon, await sheet(BattleArt.bossDragon))
    sheets.set(BattleArt.rhonoa, await sheet(BattleArt.rhonoa))
    for (const n of [BattleArt.bossThings, BattleArt.finaleThings]) {
      const json = (await Bun.file(`${root}/sprites/${n}/${n}.json`).json()) as Assets.Json
      const [w, h] = await pngSize(`sprites/${n}/${n}.png`)
      atlases.set(n, { texture: Texture.create(null, n, w, h), json })
    }
  }
  const assets = Assets.create(ParallaxBackground.create([]), null, null, null, null, [], null, null, new Map(), sheets, atlases)
  const sound = recordingSound()
  const voice = recordingVoice()
  const hud = HudModel.create(PhonicsSettings.create(), PhraseSettings.create(false, 1))
  const game = Game.create(Dragons.dragonBoss(), assets, hud, null, sound, voice)
  const d = DragonStory.fromStory(game.story) as DragonStory.DragonStory
  const b = DragonStory.boss(d)
  const f = b.finale
  const aim = Pointer.createPointerAim()
  const view = { x: 0, y: 0, width: DragonStory.viewWide(d), height: DragonStory.Tuning.viewHeight }
  let now = 0
  let letterClock = 0
  let said = false
  let skipped = false
  let tappedSoon = false
  let tapped = false
  let lastChange = 0
  let lastKey = -1
  for (let k = 0; k < 17000; k++) {
    now += fr(dt)
    d.lastNow = now
    let aimed = false
    if (b.beat === 'spell' && b.spells === 0) {
      letterClock = add32(letterClock, dt)
      const u = fr(letterClock - fr(0.8))
      if (u > fr(2.2)) {
        letterClock = 0
        if (said) BossScene.accept(b)
        else {
          said = true
          BossScene.reject(b)
        }
      } else if (u >= 0 && u <= fr(1.3)) {
        const a = (u / 1.3) * TWO_PI
        press(aim, 80 * Math.cos(a) + 150 * (b.letter % 3) - 150, 220 * Math.sin(a) - 40, 7)
        aimed = true
      }
    } else if (b.beat === 'spell' && b.spells === 1 && b.beatTime > 2 && !skipped) {
      skipped = true
      BossScene.skipToTheFinale(b)
    }
    if (f.stage === 'count' && f.misses === 0 && !tappedSoon && (f.countTime ?? 0) >= fr(0.3)) {
      tappedSoon = true
      press(aim, 100, 100, now)
      aimed = true
    }
    if (f.stage === 'count' && f.misses === 1 && !tapped && (f.countTime ?? 0) >= fr(BossFinale.strikeAt(f) - fr(0.05))) {
      tapped = true
      press(aim, 100, 100, now)
      aimed = true
    }
    TalkRunner.update(d.talk, dt, now)
    BossScene.update(b, dt, aimed ? aim : null)
    FightDragon.update(d.dragon, dt)
    const key = BossScene.allBeats.indexOf(b.beat) * 100 + BossFinale.allStages.indexOf(f.stage)
    if (key !== lastKey) {
      lastKey = key
      lastChange = k
    }
    const rh = BossScene.rhonoa(b)
    const dr = d.dragon
    if (k % 6 === 0) {
      x.row(k, [BossScene.allBeats.indexOf(b.beat), b.beatTime, b.gloom, b.spells, b.letter, bool(b.drawing), b.orb.level,
        b.orb.charge, b.orb.storm, SpellOrb.radius(b.orb), b.trail.points.length, BossFinale.allStages.indexOf(f.stage),
        f.stageTime, f.misses, bool(f.struck), bool(f.assisted), f.countTime ?? -1, f.flash, rh.x, rh.y, rh.size, rh.facing,
        rhonoaActs.indexOf(rh.act), acts.indexOf(dr.act), dr.x, dr.y, dr.size, bool(dr.beaten), bool(dr.talking),
        BossScene.whiteout(b), bool(BossScene.wantsStrike(b)), bool(BossScene.holdsHer(b)), bossPoses.indexOf(BossScene.pose(b)),
        d.effects.particles.count, sound.plays.length, voice.lines.length, bool(hud.caption !== null), hud.spellLetter,
        bool(hud.spellWord !== null), bool(d.friendAttacking)])
    }
    if (k % 720 === 0 || k - lastChange === 60) {
      Quads.setViewCamera(x.r, view)
      BossScene.drawGloom(b, x.r, view)
      BossFinale.drawBehindCast(f, x.r)
      Rhonoa.draw(rh, x.r, 0.5)
      FightDragon.draw(dr, x.r, 0.5)
      Quads.setView(x.r, 0, 0, Quads.screenWidth(x.r), 1080)
      BossScene.drawScreen(b, x.r)
      x.take(k)
    }
    if (BossScene.finished(b)) break
  }
  x.extra.push(sound.plays.flatMap((p) => [AudioMix.allSoundNames.indexOf(p.name as AudioMix.SoundName), p.volume, p.rate]))
  return { ...done(x), voice: voice.lines.map((l) => l.name) }
}

function press(aim: Pointer.PointerAim, px: number, py: number, at: number): void {
  aim.x = px
  aim.y = py
  aim.pressX = px
  aim.pressY = py
  aim.pressed = true
  aim.pressedAt = at
}

const bool = b

/** Every scenario by its name in golden.json. */
export async function runAll(art: Art): Promise<Record<string, Recording>> {
  return {
    bossBare: await boss(false),
    bossArt: await boss(true),
    camera: camera(),
    dragonStandIn: dragon(null, null, f32(0.34), Color.WHITE, false),
    dragonArt: dragon(s(art, 'dragon-fight'), s(art, 'fire'), f32(0.34), Color.WHITE, false),
    dragonRed: dragon(s(art, 'dragon-fight'), null, 0, Color.WHITE, false),
    boss: dragon(s(art, 'boss-dragon'), s(art, 'fire'), 0, Color.rgba(120, 90, 160, 0.9), true),
    bossStandIn: dragon(null, null, f32(0.76), Color.WHITE, true),
    rhonoaArt: rhonoa(s(art, 'rhonoa')),
    rhonoaStandIn: rhonoa(null),
    pipArt: pip(art, s(art, 'pip-wings-emerald'), s(art, 'pip-hover'), s(art, 'pip-fight'), art.skyThings, art.battleThings),
    pipHover: pip(art, s(art, 'pip-wings-emerald'), s(art, 'pip-hover'), null, null, art.battleThings),
    pipBare: pip(art, null, null, null, null, null),
    fall: fallAlone(),
    dandypuffs: dandypuffs(art),
    magicArt: magic(art.battleThings, s(art, 'magic'), s(art, 'magic-star')),
    magicBare: magic(null, null, null),
    wands: wands(art),
    gemsArt: gems(art.battleThings),
    gemsBare: gems(null),
    potionArt: potion(art.battleThings),
    potionBare: potion(null),
    trail: trail(),
    orbArt: orb(art.bossThings),
    orbBare: orb(null),
    spell: spellPieces(art),
    skyPainted: sky(art, true, art.skyThings, 1920),
    skyShapes: sky(art, false, art.skyThings, 1440),
    skyBare: sky(art, false, null, 1440),
    art: artFrames(art),
  }
}
