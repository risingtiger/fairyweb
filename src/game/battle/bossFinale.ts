// Port of FairyWings/Game/Battle/BossFinale.swift
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import { f32, f32Add, f32Sub, fract, lerp, sat, smooth, smoothstep, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import type * as Pointer from '../../engine/input/pointer'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import type * as CastleTalk from '../clouds/castleTalk'
import * as CloudPip from '../clouds/cloudPip'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as SkyFrame from '../clouds/skyFrame'
import * as TalkRunner from '../clouds/talkRunner'
import * as Effects from '../fx/effects'
import type * as BattleArt from './battleArt'
import * as BattlePip from './battlePip'
import * as BattleTalk from './battleTalk'
import type * as BossScene from './bossScene'
import * as DragonStory from './dragonStory'
import * as FightDragon from './fightDragon'
import * as Rhonoa from './rhonoa'
import * as RuneGlyphs from './runeGlyphs'
import * as SpellMagic from './spellMagic'
import * as WandTier from './wandTier'

/**
 * The end of the final dragon (docs/level4/DESIGN.md §9.4), after Crystal's last spell.
 *
 * **Rhonoa.** Far off, tiny, the unicorn rises from behind the bank of cloud; Twinkle: "I knew
 * Rhonoa was going to come!". She flies right up beside them. Rhonoa: "Let's kick this dragon in
 * the butt!"; Crystal: "We'll kick him out of the sky if we all hit him at once!".
 *
 * **On three.** Pip: "On three! Let's all attack him on three! One… Two… Three!" Three lights at the
 * top light up with the count and a ring closes in on the dragon, landing on it at "Three!". On three
 * Twinkle, Pip and Rhonoa strike, their magic pressing on a shield that flashes up round it. Crystal
 * strikes with the wand button or a tap anywhere, and has to do it with them: a moment either side of
 * "Three!" counts (a little more after each miss). Too soon her wand fizzles there and then; too late
 * (or never) it fizzles after. Either way the shield holds, throws them back, and it laughs; a pause,
 * and Pip counts again. The grown-up's ✓ during the count makes the next one count, whatever.
 *
 * **The finale.** With all four at once the shield shatters: a white flash, their four beams through
 * to its chest, rings of runes and rays turning round it, bursts and fireworks all over it. Beaten, it
 * turns tail to flee; Rhonoa flies up behind it, turns and bucks, and kicks it in the butt clean out of
 * the sky: it tumbles away, dwindling, far into the distance, and it's gone with a twinkle. All four
 * gather in a ring round the middle of the sky, facing in, circling slowly; a light grows there with
 * runes and rays, "WE DID IT!", confetti and fireworks; then it all fades to white.
 *
 * Stages: rising → swoop → rally → (onThree → count → push → miss …) → triumph → kick → flung → huddle →
 * celebrate → fade → done.
 */
export type BossFinale = {
  readonly rhonoa: Rhonoa.Rhonoa
  /** Read only (Swift `private(set)`). */
  stage: Stage
  stageTime: number
  /** Misses so far; this try's strike (she gets one a try). Read only. */
  misses: number
  struck: boolean
  /** The grown-up's ✓: the next strike counts, whatever. Read only. */
  assisted: boolean
  /** Seconds since "One" (null before it). Read only. */
  countTime: number | null
  /** A bright flash over everything, 0 … 1. Read only. */
  flash: number
  // Private state.
  readonly story: DragonStory.DragonStory
  readonly art: BattleArt.BossThings | null
  /** The finale's own painted magic (null: shapes and the spell's runes). */
  readonly fx: BattleArt.FinaleThings | null
  time: number
  readonly rng: Rng.Rng
  tooSoon: boolean
  herBeamFrom: number | null
  /** How many of the count are said; Twinkle's line has started (Rhonoa's been seen). */
  said: number
  seen: boolean
  /** The last tap seen (a new press is a strike). */
  lastPress: number
  /** Where it was last seen as it's flung away, and the twinkle's time there. */
  readonly vanish: Vec2
  pingTime: number | null
  /** Where her kick landed and how long ago (null: no burst showing); the dragon's rear she flies at. */
  readonly kickAt: Vec2
  kickTime: number | null
  readonly kickTarget: Vec2
  bucked: boolean
  shieldFlash: number
  /** Seconds since her strike (her release pose). */
  sinceHerStrike: number
  /** After "On three! …", the wait before "One". */
  onThreeWait: number
  nextBurst: number
}

export type Stage =
  | 'idle' | 'rising' | 'swoop' | 'rally' | 'onThree' | 'count' | 'push' | 'miss' | 'triumph' | 'kick' | 'flung'
  | 'huddle' | 'celebrate' | 'fade' | 'done'

/** Swift `Stage.allCases`. */
export const allStages: readonly Stage[] = [
  'idle', 'rising', 'swoop', 'rally', 'onThree', 'count', 'push', 'miss', 'triumph', 'kick', 'flung',
  'huddle', 'celebrate', 'fade', 'done',
]

export const Tuning = {
  /** Rhonoa rising far off behind the bank of cloud (fractions of the view, her middle; her
   *  sizes), and how long; Twinkle speaks this far in. */
  riseFrom: { x: 0.47, y: 0.04 } as Readonly<Vec2>,
  riseTo: { x: 0.48, y: -0.27 } as Readonly<Vec2>,
  riseSizes: { from: 0.05, to: 0.13 } as { readonly from: number; readonly to: number },
  riseFor: 3.4,
  seenAt: 0.9,
  /** Then she flies right up beside them: her place (her middle), how long, the pause after. */
  rhonoaSpot: { x: 0.33, y: -0.21 } as Readonly<Vec2>,
  swoopFor: 2.6,
  afterSwoop: 0.4,
  /** After "On three! …" this long, "One"; the count's beat; they strike this long after "Three!"
   *  starts. */
  countAfter: 0.45,
  countEvery: 1.15,
  strikeOffset: 0.1,
  /** Her strike counts this long before and after theirs, and this much more each way after
   *  each miss, up to this much more. */
  early: 0.45,
  late: 0.6,
  easeEachMiss: 0.12,
  easeMost: 0.5,
  /** Too soon: their magic presses on the shield this long before it throws them back. */
  tooSoonPush: 0.45,
  /** A miss: thrown back, it laughs, then this long until Pip counts again. */
  missFor: 2.8,
  /** The shield's radius, a fraction of the dragon's width. */
  shield: 0.36,
  /** The ring closing in during the count starts this many times the shield's size. */
  ringFrom: 2.4,
  /** All four at once: the finale over the dragon lasts this long; their beams this long of it;
   *  it's beaten from this far in; they cheer from this far in. */
  triumphFor: 5.5,
  beamsFor: 1.3,
  beatenAt: 3.6,
  cheerAt: 1.4,
  /** It turns tail; Rhonoa flies up behind it (seconds), turns and gets ready to buck (seconds),
   *  and kicks its rear (fractions of its width behind and below its middle). */
  kickFor: 0.6,
  buckFor: 0.3,
  rear: { x: 0.2, y: 0.06 } as Readonly<Vec2>,
  /** The kick's burst at her hooves lasts this long. */
  kickBurstFor: 0.6,
  /** It's kicked out of the sky to here (fractions of the view) over this long; the twinkle
   *  where it vanished lasts this long. */
  flungTo: { x: 0.93, y: -0.36 } as Readonly<Vec2>,
  flungFor: 2.8,
  pingFor: 1.1,
  /** The ring round the light: its middle, and each one's place (fractions of the view; feet for
   *  Crystal, Twinkle and Pip, the middle for Rhonoa); gathering takes this long. */
  centre: { x: 0.5, y: -0.03 } as Readonly<Vec2>,
  crystalSlot: { x: 0.27, y: 0.24 } as Readonly<Vec2>,
  twinkleSlot: { x: 0.27, y: -0.1 } as Readonly<Vec2>,
  rhonoaSlot: { x: 0.74, y: -0.17 } as Readonly<Vec2>,
  pipSlot: { x: 0.73, y: 0.28 } as Readonly<Vec2>,
  huddleFor: 2.2,
  /** Circling: swaying round the middle this far (radians) at this rate (turns a second). */
  sway: 0.13,
  swayRate: 0.12,
  /** The celebration lasts this long; "WE DID IT!" this far in. */
  celebrateFor: 9,
  /** The ring of celebration's radius, screen units (inside the four of them). */
  sigilRadius: 250,
  /** The count's three stars: their middle along the top (screen units from the screen's middle,
   *  right of Rhonoa), and how far apart. */
  countLights: { x: 190, y: -330 } as Readonly<Vec2>,
  countGap: 200,
  weDidItAt: 0.8,
  fadeFor: 2.5,
} as const

/** The rainbow, golds and greys its sprays are coloured from (made once). */
const rainbow: Color.Color[] = [0, 1, 2, 3, 4, 5].map((i) => Color.hsl(i / 6, 0.95, 0.65))
const golds: Color.Color[] = [Color.rgb(255, 236, 150), Color.rgb(255, 250, 220), Color.WHITE]
const greys: Color.Color[] = [Color.rgba(150, 140, 160, 0.7), Color.rgba(110, 100, 120, 0.7)]

/** The count's lines one at a time (made on first use: modules never read one another at load). */
let countLines: (readonly CastleTalk.Line[])[] | null = null

function countLine(i: number): readonly CastleTalk.Line[] {
  if (countLines === null) countLines = BattleTalk.bossCount.map((line) => [line])
  return countLines[i]
}

export function create(
  story: DragonStory.DragonStory, art: BattleArt.BossThings | null, finaleArt: BattleArt.FinaleThings | null,
  rhonoaSheet: SpriteSheet.SpriteSheet | null,
): BossFinale {
  return {
    rhonoa: Rhonoa.create(rhonoaSheet), stage: 'idle', stageTime: 0, misses: 0, struck: false, assisted: false,
    countTime: null, flash: 0,
    story, art, fx: finaleArt, time: 0, rng: Rng.create(31337), tooSoon: false, herBeamFrom: null, said: 0, seen: false,
    lastPress: -1, vanish: { x: 0, y: 0 }, pingTime: null, kickAt: { x: 0, y: 0 }, kickTime: null, kickTarget: { x: 0, y: 0 },
    bucked: false, shieldFlash: 0, sinceHerStrike: 10, onThreeWait: 0, nextBurst: 0,
  }
}

// MARK: Where it is

export function active(f: BossFinale): boolean {
  return f.stage !== 'idle' && f.stage !== 'done'
}

export function finished(f: BossFinale): boolean {
  return f.stage === 'done'
}

/** The moment they strike, seconds after "One". */
export function strikeAt(_f: BossFinale): number {
  return f32(f32(2 * f32(Tuning.countEvery)) + f32(Tuning.strikeOffset))
}

function ease(f: BossFinale): number {
  return f32(Math.min(f32(Tuning.easeMost), f32(f32(Tuning.easeEachMiss) * f.misses)))
}

function early(f: BossFinale): number {
  return f32(f32(Tuning.early) + ease(f))
}

function late(f: BossFinale): number {
  return f32(f32(Tuning.late) + ease(f))
}

/** She can strike now (once a try, from "One" until they're thrown back). */
export function wantsStrike(f: BossFinale): boolean {
  return !f.struck && (f.stage === 'count' || f.stage === 'push')
}

/** How dark the sky wants to be (null: as the boss scene has it). */
export function gloom(f: BossFinale): number | null {
  switch (f.stage) {
    case 'idle': case 'rising': case 'swoop': case 'rally': case 'onThree': case 'count': case 'push': case 'miss':
      return null
    case 'fade': case 'done':
      return 0
    default:
      return 0.15
  }
}

export function whiteout(f: BossFinale): number {
  if (f.stage === 'fade') return sat(f.stageTime / Tuning.fadeFor)
  return f.stage === 'done' ? 1 : 0
}

/** How Crystal is drawn. */
export function pose(f: BossFinale): BossScene.Pose {
  if (f.sinceHerStrike < f32(0.9)) return 'release'
  switch (f.stage) {
    case 'triumph': return f.stageTime >= f32(Tuning.cheerAt) ? 'cheer' : 'free'
    case 'kick': case 'flung': case 'huddle': case 'celebrate': case 'fade': case 'done': return 'cheer'
    default: return 'free'
  }
}

function ringed(f: BossFinale): boolean {
  return f.stage === 'huddle' || f.stage === 'celebrate' || f.stage === 'fade' || f.stage === 'done'
}

/** Where Twinkle waits now, into `out`: false while she waits in her fight place. */
export function twinkleHome(f: BossFinale, out: Vec2): boolean {
  if (!ringed(f)) return false
  swayed(f, Tuning.twinkleSlot, out)
  return true
}

/** Where Pip waits now, into `out`: false while he waits in his fight place. */
export function pipHome(f: BossFinale, out: Vec2): boolean {
  if (!ringed(f)) return false
  swayed(f, Tuning.pipSlot, out)
  return true
}

function swayAngle(f: BossFinale): number {
  if (f.stage === 'huddle') return 0
  return Tuning.sway * Math.sin(TAU * Tuning.swayRate * (f.stage === 'celebrate' ? f.stageTime : Tuning.celebrateFor))
}

const centre: Vec2 = { x: 0, y: 0 }
const slotAt: Vec2 = { x: 0, y: 0 }
const turned: Vec2 = { x: 0, y: 0 }

/** A slot of the ring round the light, turned with the sway, into `out`. */
function swayed(f: BossFinale, slot: Readonly<Vec2>, out: Vec2): Vec2 {
  DragonStory.spot(f.story, Tuning.centre.x, Tuning.centre.y, centre)
  DragonStory.spot(f.story, slot.x, slot.y, slotAt)
  CloudPip.rotate(slotAt.x - centre.x, slotAt.y - centre.y, swayAngle(f), turned)
  out.x = centre.x + turned.x
  out.y = centre.y + turned.y
  return out
}

/** Swift `stageTime ≥ t && stageTime − dt < t`: the step it crosses `t`. */
function reached(f: BossFinale, dt: number, t: number): boolean {
  return f.stageTime >= f32(t) && f32Sub(f.stageTime, dt) < f32(t)
}

/** Swift `Int(t × k) != Int((t − dt) × k)`. */
function ticked(t: number, dt: number, k: number): boolean {
  return Math.trunc(f32(t * f32(k))) !== Math.trunc(f32(f32Sub(t, dt) * f32(k)))
}

/** Swift `Int(t / d) != Int((t − dt) / d)`. */
function tickedEvery(t: number, dt: number, d: number): boolean {
  return Math.trunc(f32(t / f32(d))) !== Math.trunc(f32(f32Sub(t, dt) / f32(d)))
}

// MARK: Beats

function go(f: BossFinale, s: Stage): void {
  f.stage = s
  f.stageTime = 0
  console.log(`[boss] finale ${s} (misses ${f.misses})`)
}

const p0: Vec2 = { x: 0, y: 0 }
const p1: Vec2 = { x: 0, y: 0 }

/** After the last spell: she rises far off. */
export function begin(f: BossFinale): void {
  const rh = f.rhonoa
  rh.facing = -1
  Rhonoa.show(rh, 'fly')
  DragonStory.spot(f.story, Tuning.riseFrom.x, Tuning.riseFrom.y, p0)
  DragonStory.spot(f.story, Tuning.riseTo.x, Tuning.riseTo.y, p1)
  Rhonoa.fly(rh, p0.x, p0.y, p1.x, p1.y, Tuning.riseSizes.from, Tuning.riseSizes.to, Tuning.riseFor)
  DragonStory.play(f.story, 'magic', 0.6, 1.3)
  go(f, 'rising')
}

const horn: Vec2 = { x: 0, y: 0 }

/** One step. `aim`: a tap anywhere strikes on the count. Frame path. */
export function update(f: BossFinale, dt: number, aim: Pointer.PointerAim | null): void {
  const story = f.story
  const rh = f.rhonoa
  f.time = f32Add(f.time, dt)
  f.stageTime = f32Add(f.stageTime, dt)
  f.sinceHerStrike = f32Add(f.sinceHerStrike, dt)
  f.flash = Math.max(0, f32(f.flash - f32(f32(1.6) * f32(dt))))
  f.shieldFlash = Math.max(0, f32(f.shieldFlash - f32(f32(1.4) * f32(dt))))
  Rhonoa.update(rh, dt)
  const speaker = TalkRunner.speaker(story.talk)
  rh.talking = speaker === 'rhonoa' || speaker === 'everyone'
  if (aim !== null && aim.pressed && aim.pressedAt !== f.lastPress) {
    f.lastPress = aim.pressedAt
    if (wantsStrike(f)) strike(f)
  }
  if (f.pingTime !== null) f.pingTime = f32Add(f.pingTime, dt) >= f32(Tuning.pingFor) ? null : f32Add(f.pingTime, dt)
  if (f.kickTime !== null) f.kickTime = f32Add(f.kickTime, dt) >= f32(Tuning.kickBurstFor) ? null : f32Add(f.kickTime, dt)
  if (Rhonoa.moving(rh) && (rh.size > 0.3 || f.stage === 'rising') && ticked(f.time, dt, 30)) {
    Rhonoa.hornTip(rh, horn)
    ParticlePool.spray(story.effects.particles, horn.x, horn.y, Effects.Recipe.starTrail, 0.6 + 2 * rh.size, 1, rainbow)
  }
  switch (f.stage) {
    case 'idle': case 'done': return
    case 'rising': stepRising(f); return
    case 'swoop': stepSwoop(f); return
    case 'rally':
      if (TalkRunner.done(story.talk)) startCount(f)
      return
    case 'onThree': stepOnThree(f, dt); return
    case 'count': stepCount(f, dt); return
    case 'push': stepPush(f, dt); return
    case 'miss':
      if (f.stageTime >= f32(1.6)) story.dragon.talking = false
      if (f.stageTime >= f32(Tuning.missFor)) startCount(f)
      return
    case 'triumph': stepTriumph(f, dt); return
    case 'kick': stepKick(f); return
    case 'flung': stepFlung(f, dt); return
    case 'huddle': stepHuddle(f); return
    case 'celebrate': stepCelebrate(f, dt); return
    case 'fade':
      if (f.stageTime >= f32(Tuning.fadeFor)) go(f, 'done')
      return
  }
}

function stepRising(f: BossFinale): void {
  const story = f.story
  const rh = f.rhonoa
  if (!f.seen && f.stageTime >= f32(Tuning.seenAt)) {
    f.seen = true
    TalkRunner.start(story.talk, BattleTalk.bossRhonoaComing, story.lastNow)
    DragonStory.friendsCheer(story, true)
    Sidekick.react(story.star, StarFace.StarFace.cheer, 2)
  }
  if (!(f.seen && f.stageTime >= f32(Tuning.riseFor) && TalkRunner.done(story.talk))) return
  rh.facing = -1
  DragonStory.spot(story, Tuning.rhonoaSpot.x, Tuning.rhonoaSpot.y, p0)
  Rhonoa.fly(rh, rh.x, rh.y, p0.x, p0.y, rh.size, 1, Tuning.swoopFor, 140)
  DragonStory.play(story, 'whoosh', 0.8, 1.1)
  DragonStory.play(story, 'wings', 0.8)
  go(f, 'swoop')
}

function stepSwoop(f: BossFinale): void {
  const rh = f.rhonoa
  // She comes round from far off and turns to face it as she arrives.
  if (!Rhonoa.moving(rh)) rh.facing = 1
  if (Rhonoa.moving(rh) || f.stageTime < f32(f32(Tuning.swoopFor) + f32(Tuning.afterSwoop))) return
  DragonStory.friendsCheer(f.story, false)
  TalkRunner.start(f.story.talk, BattleTalk.bossRally, f.story.lastNow)
  go(f, 'rally')
}

function stepOnThree(f: BossFinale, dt: number): void {
  const story = f.story
  if (!TalkRunner.done(story.talk)) return
  f.onThreeWait = f32Add(f.onThreeWait, dt)
  if (f.onThreeWait < f32(Tuning.countAfter)) return
  f.countTime = 0
  f.said = 1
  TalkRunner.start(story.talk, countLine(0), story.lastNow)
  countBlip(f, 0)
  Rhonoa.show(f.rhonoa, 'rear')
  go(f, 'count')
}

function stepCount(f: BossFinale, dt: number): void {
  const story = f.story
  DragonStory.showWand(story, 0.5)
  const t = f32Add(f.countTime ?? 0, dt)
  f.countTime = t
  if (f.said < 3 && t >= f32(f.said * f32(Tuning.countEvery))) {
    TalkRunner.start(story.talk, countLine(f.said), story.lastNow)
    countBlip(f, f.said)
    f.said += 1
  }
  if (t >= strikeAt(f)) theyStrike(f)
}

const chest: Vec2 = { x: 0, y: 0 }

function stepPush(f: BossFinale, dt: number): void {
  const story = f.story
  DragonStory.showWand(story, 0.5)
  f.countTime = f32Add(f.countTime ?? 0, dt)
  if (f.herBeamFrom !== null && (!f.tooSoon || f.assisted)) {
    triumph(f)
  } else if (f.stageTime >= (f.tooSoon ? f32(Tuning.tooSoonPush) : late(f))) {
    miss(f)
  }
  if (!ticked(f.stageTime, dt, 10)) return
  FightDragon.chest(story.dragon, chest)
  ParticlePool.spray(story.effects.particles, chest.x + Rng.spread(f.rng, 300), chest.y + Rng.spread(f.rng, 300),
    Effects.Recipe.sparkles, 0.8, 1, rainbow)
}

function stepKick(f: BossFinale): void {
  const rh = f.rhonoa
  // Behind it, she turns her back to it and gets ready to buck; then the kick.
  if (!f.bucked && f.stageTime >= f32(Tuning.kickFor)) {
    f.bucked = true
    rh.facing = -1
    Rhonoa.show(rh, 'buck')
    Rhonoa.hover(rh, f.kickTarget.x, f.kickTarget.y)
  }
  if (f.stageTime >= f32(f32(Tuning.kickFor) + f32(Tuning.buckFor))) kickedOut(f)
}

function stepFlung(f: BossFinale, dt: number): void {
  const story = f.story
  const rh = f.rhonoa
  if (reached(f, dt, f32(2 * f32(Rhonoa.kickHold)))) {
    // Her legs back under her, she flies back to them laughing.
    Rhonoa.show(rh, 'cheer')
    DragonStory.spot(story, Tuning.rhonoaSpot.x, Tuning.rhonoaSpot.y, p0)
    Rhonoa.flyTo(rh, p0.x, p0.y, 1.4, 80)
  }
  const d = story.dragon
  const after = f32(f32(Tuning.flungFor) + f32(0.5))
  if (FightDragon.visible(d)) {
    FightDragon.chest(d, f.vanish)
    if (ticked(f.stageTime, dt, 20)) {
      ParticlePool.spray(story.effects.particles, f.vanish.x, f.vanish.y, Effects.Recipe.starTrail, 1 + 2 * d.size, 1, rainbow)
    }
  } else if (f.pingTime === null && f.stageTime < after) {
    // Gone, with a twinkle.
    f.pingTime = 0
    DragonStory.play(story, 'star', 0.9, 1.5)
    ParticlePool.spray(story.effects.particles, f.vanish.x, f.vanish.y, Effects.Recipe.sparkles, 0.8, 1, golds)
    f.stageTime = after
  }
  if (f.stageTime >= f32(after + f32(Tuning.pingFor))) gather(f)
}

function pinHer(f: BossFinale): void {
  const story = f.story
  if (DragonStory.herGliding(story)) return
  swayed(f, Tuning.crystalSlot, story.herPin)
  story.hasHerPin = true
}

function stepHuddle(f: BossFinale): void {
  const rh = f.rhonoa
  pinHer(f)
  if (!Rhonoa.moving(rh)) {
    rh.facing = -1
    swayed(f, Tuning.rhonoaSlot, p0)
    Rhonoa.hover(rh, p0.x, p0.y)
  }
  if (f.stageTime >= f32(Tuning.huddleFor)) celebrate(f)
}

function stepCelebrate(f: BossFinale, dt: number): void {
  const rh = f.rhonoa
  pinHer(f)
  rh.facing = -1
  swayed(f, Tuning.rhonoaSlot, p0)
  Rhonoa.hover(rh, p0.x, p0.y)
  stepCelebration(f, dt)
  if (f.stageTime >= f32(Tuning.celebrateFor)) go(f, 'fade')
}

// MARK: On three

function startCount(f: BossFinale): void {
  const story = f.story
  f.struck = false
  f.tooSoon = false
  f.herBeamFrom = null
  f.countTime = null
  f.onThreeWait = 0
  f.said = 0
  story.dragon.talking = false
  DragonStory.friendsReady(story)
  Rhonoa.show(f.rhonoa, 'fly')
  TalkRunner.start(story.talk, BattleTalk.bossOnThree, story.lastNow)
  go(f, 'onThree')
}

/** Each word of the count: its light comes on, and a ping a little higher each time. */
function countBlip(f: BossFinale, i: number): void {
  DragonStory.play(f.story, 'star', 0.7, 1 + 0.2 * i)
  DragonStory.play(f.story, 'magic', 0.35 + 0.15 * i, 1.1 + 0.15 * i)
  Sidekick.react(f.story.star, StarFace.StarFace.cheer, 0.6)
}

/** Her strike (the wand button or a tap): with them it counts; too soon it fizzles now. */
export function strike(f: BossFinale): void {
  if (!wantsStrike(f)) return
  const story = f.story
  f.struck = true
  f.sinceHerStrike = 0
  DragonStory.showWand(story, 1)
  const t = f.countTime ?? 0
  if (f.stage === 'count' && t < f32(strikeAt(f) - early(f)) && !f.assisted) {
    f.tooSoon = true
    DragonStory.magicFizzle(story)
    DragonStory.play(story, 'fizzle', 0.8)
    Sidekick.react(story.star, StarFace.StarFace.curious, 1)
    return
  }
  f.herBeamFrom = f.time
  DragonStory.play(story, 'zap', 1)
  DragonStory.play(story, 'attack', 0.6, 0.9)
}

/** "Three!": Twinkle, Pip and Rhonoa strike, their magic pressing on its shield. */
function theyStrike(f: BossFinale): void {
  const story = f.story
  if (f.assisted && f.herBeamFrom === null) {
    // The grown-up said so: she strikes with them.
    f.struck = true
    f.tooSoon = false
    f.herBeamFrom = f.time
    f.sinceHerStrike = 0
  }
  DragonStory.friendsStrike(story)
  Rhonoa.show(f.rhonoa, 'lunge')
  f.shieldFlash = f32(0.6)
  DragonStory.play(story, 'throw', 0.8)
  DragonStory.play(story, 'zap', 0.8, 1.2)
  DragonStory.play(story, 'magic', 0.8, 0.9)
  DragonStory.shake(story, 10)
  go(f, 'push')
}

const MISS_RING = Color.rgba(255, 120, 150, 0.8)

/** Not all at once: the shield holds and throws them back, and it laughs. */
function miss(f: BossFinale): void {
  const story = f.story
  f.misses += 1
  // Too late (or never): her wand fizzles now.
  if (!f.struck) DragonStory.magicFizzle(story)
  if (f.assisted) f.assisted = false
  f.herBeamFrom = null
  f.shieldFlash = 1
  DragonStory.friendsKnockedBack(story)
  Rhonoa.show(f.rhonoa, 'fly')
  story.dragon.talking = true
  FightDragon.flashNow(story.dragon)
  DragonStory.play(story, 'fizzle', 0.9, 0.8)
  DragonStory.play(story, 'fizzle', 0.7, 0.55)
  DragonStory.play(story, 'roar', 0.6, 1.25)
  DragonStory.shake(story, 16)
  Sidekick.react(story.star, StarFace.StarFace.ouch, 1, StarFace.StarFace.curious, 1)
  // Their magic bounces off it in grey puffs and falling sparks.
  FightDragon.chest(story.dragon, chest)
  const r = shieldRadius(f)
  const ps = story.effects.particles
  for (let k = 0; k < 10; k++) {
    const a = Math.PI * (0.6 + (0.8 * k) / 9)
    const px = chest.x + Math.cos(a) * r
    const py = chest.y + Math.sin(a) * r
    ParticlePool.spray(ps, px, py, Effects.Recipe.dustPuff, 2.5, 1, greys)
    ParticlePool.spray(ps, px, py, Effects.Recipe.tired, 1.4)
  }
  ParticlePool.ring(ps, chest.x, chest.y, 2 * r, 2.6 * r, 0.6, MISS_RING, 0.04)
  go(f, 'miss')
}

/** The grown-up's ✓ during the count: the next strike counts, whatever. */
export function assist(f: BossFinale): void {
  if (f.stage !== 'onThree' && f.stage !== 'count' && f.stage !== 'push' && f.stage !== 'miss') return
  f.assisted = true
  if (f.stage !== 'push' || f.herBeamFrom !== null) return
  f.struck = true
  f.tooSoon = false
  f.herBeamFrom = f.time
  f.sinceHerStrike = 0
}

function shieldRadius(f: BossFinale): number {
  return Tuning.shield * FightDragon.Tuning.width * f.story.dragon.size
}

// MARK: The finale

const RISE_GLOW = Color.rgba(255, 245, 255, 0.85)
/** A burst's colour, read at once by the particle pool (it copies colours). */
const burstHue = Color.rgba(0, 0, 0, 0)

/** All four at once: the shield shatters and it's awash in their magic. */
function triumph(f: BossFinale): void {
  const story = f.story
  f.assisted = false
  f.flash = 1
  const d = story.dragon
  FightDragon.chest(d, chest)
  const cx = chest.x
  const cy = chest.y
  FightDragon.hurt(d)
  DragonStory.shake(story, 60)
  DragonStory.play(story, 'boom', 1)
  DragonStory.play(story, 'boom', 0.8, 0.7)
  DragonStory.play(story, 'zap', 1, 0.7)
  DragonStory.play(story, 'dragonHurt', 1, 0.75)
  DragonStory.play(story, 'roar', 0.8, 0.7)
  DragonStory.play(story, 'victory', 0.6)
  const e = story.effects
  // The shield in pieces.
  const r = shieldRadius(f)
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU
    ParticlePool.spray(e.particles, cx + Math.cos(a) * r, cy + Math.sin(a) * r, Effects.Recipe.sparkles, 1.6, 1,
      Effects.Palette.violets)
  }
  Effects.earnBurst(e, cx, cy, Color.WHITE)
  Effects.collect(e, cx, cy)
  for (let k = 0; k < 6; k++) Effects.firework(e, cx + Rng.spread(f.rng, 500), cy + Rng.spread(f.rng, 380), 1.8 + 0.2 * k)
  ParticlePool.spray(e.particles, cx, cy, Effects.Recipe.confettiBurst, 3)
  Sidekick.react(story.star, StarFace.StarFace.spin, 2, StarFace.StarFace.cheer, 3)
  go(f, 'triumph')
}

function stepTriumph(f: BossFinale, dt: number): void {
  const story = f.story
  const d = story.dragon
  const reach = 0.42 * FightDragon.Tuning.width * d.size
  if (f.stageTime < f32(Tuning.beamsFor)) DragonStory.showWand(story, 0.3)
  if (f.stageTime >= f.nextBurst && f.stageTime < f32(f32(Tuning.triumphFor) - f32(0.5))) burst(f, reach)
  if (tickedEvery(f.stageTime, dt, 0.8) && f.stageTime < f32(Tuning.beatenAt)) FightDragon.hurt(d)
  if (f.stageTime >= f32(Tuning.beatenAt) && !d.beaten) {
    d.beaten = true
    DragonStory.play(story, 'dragonHurt', 0.9, 0.7)
  }
  if (reached(f, dt, Tuning.cheerAt)) {
    DragonStory.friendsCheer(story, true)
    Rhonoa.show(f.rhonoa, 'cheer')
  }
  if (f.stageTime < f32(Tuning.triumphFor)) return
  // Beaten, it turns tail to flee, and Rhonoa flies up behind it.
  const rh = f.rhonoa
  d.facing = 1
  FightDragon.flashNow(d)
  DragonStory.play(story, 'dragonHurt', 0.8, 1.4)
  const w = FightDragon.Tuning.width * d.size
  rh.facing = -1
  Rhonoa.middleKickingAt(rh, d.x - Tuning.rear.x * w, d.y + Tuning.rear.y * w, f.kickTarget)
  rh.facing = 1
  Rhonoa.show(rh, 'fly')
  Rhonoa.flyTo(rh, f.kickTarget.x, f.kickTarget.y, Tuning.kickFor, 60)
  f.bucked = false
  DragonStory.play(story, 'whoosh', 1, 1.3)
  DragonStory.play(story, 'wings', 0.8, 1.3)
  go(f, 'kick')
}

/** A burst breaking over it (the triumph). Event time: a firework, a burst or a ring and its sparkles. */
function burst(f: BossFinale, reach: number): void {
  const story = f.story
  const d = story.dragon
  const e = story.effects
  f.nextBurst = f32(f.stageTime + Rng.range(f.rng, 0.1, 0.22))
  FightDragon.chest(d, chest)
  const cx = chest.x + Rng.spread(f.rng, reach)
  const cy = chest.y + Rng.spread(f.rng, 0.65 * reach)
  switch (Rng.int(f.rng, 4)) {
    case 0:
      Effects.firework(e, cx, cy, Rng.range(f.rng, 1.4, 2.4))
      break
    case 1:
      Effects.earnBurst(e, cx, cy, Color.hslInto(burstHue, Rng.range(f.rng, 0, 1), 0.95, 0.65))
      break
    case 2:
      ParticlePool.spray(e.particles, cx, cy, Effects.Recipe.confettiBurst, 1.6)
      break
    default: {
      const size1 = Rng.range(f.rng, 600, 1100)
      ParticlePool.ring(e.particles, cx, cy, 60, size1, 0.7, Color.hslInto(burstHue, Rng.range(f.rng, 0, 1), 0.95, 0.7, 0.9), 0.05)
      ParticlePool.spray(e.particles, cx, cy, Effects.Recipe.sparkles, 2.4, 1, rainbow)
    }
  }
  ParticlePool.glow(e.particles, cx, cy, 800, 220, 0.45, RISE_GLOW, 0.3)
  DragonStory.play(story, 'boom', 0.45, Rng.range(f.rng, 0.8, 1.3))
  FightDragon.flashNow(d)
  DragonStory.shake(story, 9)
}

const KICK_GOLD = Color.rgb(255, 230, 140)

/** Kicked in the butt, clean out of the sky. */
function kickedOut(f: BossFinale): void {
  const story = f.story
  const d = story.dragon
  FightDragon.chest(d, chest)
  const cx = chest.x
  const cy = chest.y
  Rhonoa.show(f.rhonoa, 'kick')
  Rhonoa.kickHooves(f.rhonoa, f.kickAt)
  f.kickTime = 0
  f.flash = f32(0.5)
  f.vanish.x = cx
  f.vanish.y = cy
  DragonStory.spot(story, Tuning.flungTo.x, Tuning.flungTo.y, p0)
  FightDragon.eject(d, p0.x, p0.y, Tuning.flungFor)
  DragonStory.shake(story, 50)
  DragonStory.play(story, 'boom', 1)
  DragonStory.play(story, 'dragonHurt', 1, 1.3)
  DragonStory.play(story, 'fall', 0.8, 1.4)
  DragonStory.play(story, 'whoosh', 1, 0.7)
  const e = story.effects
  Effects.earnBurst(e, cx, cy, KICK_GOLD)
  for (let k = 0; k < 4; k++) Effects.firework(e, cx + Rng.spread(f.rng, 300), cy + Rng.spread(f.rng, 250), 1.6 + 0.3 * k)
  ParticlePool.spray(e.particles, cx, cy, Effects.Recipe.hurtStars, 3, 1, Effects.Palette.hurtStars)
  DragonStory.friendsCheer(story, true)
  go(f, 'flung')
}

// MARK: The ring round the light

const p2: Vec2 = { x: 0, y: 0 }

function gather(f: BossFinale): void {
  const story = f.story
  const rh = f.rhonoa
  const time = Tuning.huddleFor - 0.3
  swayed(f, Tuning.twinkleSlot, p0)
  swayed(f, Tuning.pipSlot, p1)
  DragonStory.sendFriends(story, p0.x, p0.y, p1.x, p1.y, time)
  DragonStory.pipFacesLeft(story, true)
  swayed(f, Tuning.crystalSlot, p2)
  DragonStory.glideHer(story, p2.x, p2.y, time, 30)
  rh.facing = 1
  Rhonoa.show(rh, 'fly')
  swayed(f, Tuning.rhonoaSlot, p0)
  Rhonoa.flyTo(rh, p0.x, p0.y, time, 120)
  DragonStory.friendsCheer(story, true)
  DragonStory.play(story, 'wings', 0.8)
  DragonStory.play(story, 'magic', 0.6, 1.2)
  go(f, 'huddle')
}

function celebrate(f: BossFinale): void {
  f.rhonoa.facing = -1
  DragonStory.play(f.story, 'magic', 0.9, 0.9)
  go(f, 'celebrate')
}

const WE_DID_IT_BURST = Color.rgb(255, 220, 120)

function stepCelebration(f: BossFinale, dt: number): void {
  const story = f.story
  const e = story.effects
  DragonStory.spot(story, Tuning.centre.x, Tuning.centre.y, centre)
  const cx = centre.x
  const cy = centre.y
  const v = DragonStory.viewWide(story)
  const h = DragonStory.Tuning.viewHeight
  if (reached(f, dt, Tuning.weDidItAt)) {
    TalkRunner.start(story.talk, BattleTalk.bossWeDidIt, story.lastNow)
    f.flash = f32(0.6)
    DragonStory.play(story, 'victory', 1)
    DragonStory.play(story, 'boom', 0.7, 1.2)
    Effects.collect(e, cx, cy)
    Effects.earnBurst(e, cx, cy, WE_DID_IT_BURST)
    for (let k = 0; k < 5; k++) {
      Effects.firework(e, cx + Rng.spread(f.rng, 0.4 * v), cy - Rng.range(f.rng, 0.1, 0.4) * h, 1.6 + 0.2 * k)
    }
    Rhonoa.show(f.rhonoa, 'cheer')
    Sidekick.react(story.star, StarFace.StarFace.spin, 2, StarFace.StarFace.cheer, 6)
  }
  // Confetti raining down all over.
  if (ticked(f.stageTime, dt, 40)) {
    for (let k = 0; k < 2; k++) {
      ParticlePool.spray(e.particles, cx + Rng.spread(f.rng, 0.55 * v), -0.55 * h, Effects.Recipe.partyConfetti, 1.4)
    }
  }
  // Sparkles spiralling into the light, and fireworks round about.
  if (ticked(f.stageTime, dt, 12)) {
    const a = Rng.range(f.rng, 0, TAU)
    const d = Rng.range(f.rng, 300, 700)
    ParticlePool.spray(e.particles, cx + Math.cos(a) * d, cy + 0.7 * Math.sin(a) * d, Effects.Recipe.sparkles, 1.2, 1, rainbow)
  }
  if (f.stageTime > f32(Tuning.weDidItAt) && ticked(f.stageTime, dt, 1.6)) {
    const x = cx + Rng.spread(f.rng, 0.45 * v)
    Effects.firework(e, x, Rng.range(f.rng, -0.45, -0.1) * h, Rng.range(f.rng, 1.4, 2))
    DragonStory.play(story, 'star', 0.25, Rng.range(f.rng, 0.9, 1.4))
  }
  if (tickedEvery(f.stageTime, dt, 0.7)) {
    const size1 = Rng.range(f.rng, 900, 1400)
    ParticlePool.ring(e.particles, cx, cy, 80, size1, 0.9, Color.hslInto(burstHue, Rng.range(f.rng, 0, 1), 0.95, 0.72, 0.85), 0.04)
  }
}

// MARK: Drawing (screen space, over everything)

/** Screen view. Frame path. */
export function draw(f: BossFinale, r: Quads.Quads): void {
  if (!active(f) && f.stage !== 'done') return
  switch (f.stage) {
    case 'onThree': case 'count': case 'push': case 'miss':
      drawCountLights(f, r)
      if (f.stage === 'count') drawClosingRing(f, r)
      if (f.stage === 'count' || f.stage === 'onThree') drawWindUp(f, r)
      if (f.stage === 'miss') drawMiss(f, r)
      if (f.stage === 'push' || f.stage === 'miss') drawShield(f, r)
      if (f.stage === 'push') drawBeams(f, r, false, 1)
      break
    case 'triumph':
      if (f.stageTime < f32(0.5)) drawShield(f, r)
      drawAwash(f, r)
      drawShards(f, r)
      if (f.stageTime < f32(Tuning.beamsFor)) drawBeams(f, r, true, 1 - smoothstep(0.6, 1, f.stageTime / Tuning.beamsFor))
      break
    default:
      break
  }
  if (f.pingTime !== null) drawPing(f, r, f.pingTime)
  if (f.kickTime !== null) drawKickBurst(f, r, f.kickTime)
  if (f.flash > f32(0.01)) Quads.shape(r, Shape.box, 0, 0, Quads.screenWidth(r) + 40, 1120, Color.WHITE, 0.95 * f.flash)
}

const MISS_PINK = Color.rgb(255, 140, 160)
const STAR_OFF = Color.rgba(255, 255, 255, 0.28)
const lightTint = Color.rgba(0, 0, 0, 0)

/** Three lights along the top, coming on with the count. */
function drawCountLights(f: BossFinale, r: Quads.Quads): void {
  let lit = 0
  if (f.stage === 'count') lit = f.said
  else if (f.stage === 'push') lit = 3
  else if (f.stage === 'miss') lit = f.stageTime < f32(0.6) ? 3 : 0
  const y = Tuning.countLights.y
  const fx = f.fx
  for (let i = 0; i < 3; i++) {
    const x = Tuning.countLights.x + (i - 1) * Tuning.countGap
    const on = i < lit
    const pop = on && i === lit - 1 && f.stage === 'count'
      ? 1 + 0.5 * Math.max(0, 1 - ((f.countTime ?? 0) - i * Tuning.countEvery) * 3) : 1
    const s = (on ? 150 : 100) * pop
    const c = f.stage === 'miss' ? MISS_PINK : Color.hslInto(lightTint, 0.12 + 0.3 * i, 0.95, 0.68)
    if (fx !== null && fx.stars.length === 3 && fx.starOff !== null) {
      if (on) Quads.shape(r, Shape.glow, x, y, 2.4 * s, 2.4 * s, c, 0.55, Blend.additive, 0.3)
      const frame = on && f.stage !== 'miss' ? fx.stars[i] : fx.starOff
      CloudsArt.atlasPart(r, fx.texture, frame, x, y, 1.25 * s, null, on ? 0.2 * Math.sin(3 * f.time + i) : 0, Color.WHITE,
        on ? 1 : 0.75)
      if (on && f.stage !== 'miss') {
        Quads.shape(r, Shape.sparkle, x, y, 1.2 * s, 1.2 * s, Color.WHITE, 0.7, Blend.additive, 0, 2 * f.time)
      }
      continue
    }
    if (on) {
      Quads.shape(r, Shape.glow, x, y, 2.6 * s, 2.6 * s, c, 0.7, Blend.additive, 0.3)
      Quads.shape(r, Shape.star, x, y, s, s, c, 1, Blend.alpha, 0, 0.3 * Math.sin(3 * f.time + i))
      Quads.shape(r, Shape.sparkle, x, y, 1.4 * s, 1.4 * s, Color.WHITE, 0.9, Blend.additive, 0, 2 * f.time)
    } else {
      Quads.shape(r, Shape.star, x, y, s, s, STAR_OFF)
    }
  }
}

const RING_GOLD = Color.rgb(255, 240, 200)
const RING_PINK = Color.rgb(255, 200, 255)
const RING_RUNE = Color.rgb(255, 240, 220)
const screenAt: Vec2 = { x: 0, y: 0 }

/** The dragon's chest on the screen, into `screenAt`. */
function chestOnScreen(f: BossFinale): void {
  FightDragon.chest(f.story.dragon, chest)
  DragonStory.toScreen(f.story, chest.x, chest.y, screenAt)
}

/** A ring closing in on it, landing on its shield as they strike. */
function drawClosingRing(f: BossFinale, r: Quads.Quads): void {
  const u = sat((f.countTime ?? 0) / strikeAt(f))
  chestOnScreen(f)
  const cx = screenAt.x
  const cy = screenAt.y
  const k = 1080 / DragonStory.Tuning.viewHeight
  const rad = shieldRadius(f) * k * lerp(Tuning.ringFrom, 1, u * u)
  const a = 0.35 + 0.6 * u
  Quads.shape(r, Shape.ring, cx, cy, 2 * rad, 2 * rad, RING_GOLD, a, Blend.additive, 0.02)
  Quads.shape(r, Shape.ring, cx, cy, 2 * rad + 40, 2 * rad + 40, RING_PINK, 0.5 * a, Blend.additive, 0.015)
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * TAU + 0.8 * f.time
    RuneGlyphs.draw(r, f.art, i, cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 54, ang + Math.PI / 2, RING_RUNE, a)
  }
}

const TWINKLE_GOLD = Color.rgb(255, 220, 110)
const PIP_GREEN = Color.rgb(120, 255, 150)
const hornHue = Color.rgba(0, 0, 0, 0)
const worldAt: Vec2 = { x: 0, y: 0 }

/** Magic gathering at each friend's hand (and her wand) with the count. */
function drawWindUp(f: BossFinale, r: Quads.Quads): void {
  const story = f.story
  const k = f.stage === 'count'
    ? (f.said + sat(((f.countTime ?? 0) - Math.max(0, f.said - 1) * Tuning.countEvery) * 2) - 1) / 3 : 0.08
  const size = 60 + 160 * Math.max(0, k)
  const pulse = 1 + 0.12 * Math.sin(14 * f.time)
  DragonStory.twinkleHands(story, worldAt)
  gatherAt(f, r, size, pulse, TWINKLE_GOLD)
  BattlePip.hand(story.pip, worldAt)
  gatherAt(f, r, size, pulse, PIP_GREEN)
  Rhonoa.hornTip(f.rhonoa, worldAt)
  gatherAt(f, r, size, pulse, Color.hslInto(hornHue, fract(0.5 * f.time), 0.95, 0.65))
  DragonStory.wandTip(story, worldAt)
  gatherAt(f, r, size, pulse, WandTier.at(story.wandTier).glow)
}

/** Swift's local `gather`: magic at `worldAt` (world units). */
function gatherAt(f: BossFinale, r: Quads.Quads, size: number, pulse: number, c: Color.Color): void {
  DragonStory.toScreen(f.story, worldAt.x, worldAt.y, screenAt)
  Quads.shape(r, Shape.glow, screenAt.x, screenAt.y, 1.8 * size * pulse, 1.8 * size * pulse, c, 0.75, Blend.additive, 0.3)
  Quads.shape(r, Shape.sparkle, screenAt.x, screenAt.y, size, size, Color.WHITE, 0.9, Blend.additive, 0, 3 * f.time)
}

const SHIELD_VIOLET = Color.rgb(190, 160, 255)
const shieldTint = Color.rgba(0, 0, 0, 0)
const paintTint = Color.rgba(0, 0, 0, 0)

/** The shield round it: faint, flashing as they strike; red on a miss. */
function drawShield(f: BossFinale, r: Quads.Quads): void {
  chestOnScreen(f)
  const cx = screenAt.x
  const cy = screenAt.y
  const k = 1080 / DragonStory.Tuning.viewHeight
  const rad = shieldRadius(f) * k
  const strain = f.stage === 'push' ? 0.5 + 0.5 * sat(f.stageTime / Math.max(0.1, late(f))) : 0
  const fade = f.stage === 'triumph' ? 1 - sat(f.stageTime / 0.5) : f.stage === 'miss' ? 1 - smoothstep(0.8, 1.6, f.stageTime) : 1
  const wobble = 1 + 0.03 * Math.sin(40 * f.time) * strain
  const tint = f.stage === 'miss' ? Color.set(shieldTint, 1, (120 + 100 * (1 - f.shieldFlash)) / 255, 170 / 255, 1) : SHIELD_VIOLET
  const a = (0.35 + 0.4 * strain + 0.5 * f.shieldFlash) * fade
  Quads.shape(r, Shape.glow, cx, cy, 2.3 * rad * wobble, 2.3 * rad * wobble, tint, 0.35 * a, Blend.additive, -0.3)
  const fx = f.fx
  if (fx !== null && fx.shield !== null) {
    const full = Math.min(1, a + 0.3 * fade)
    if (f.stage === 'miss') {
      CloudsArt.atlasPart(r, fx.texture, fx.shield, cx, cy, 2 * rad * wobble, null, 0.15 * f.time, Color.WHITE, full, 0,
        Color.withAlphaInto(paintTint, tint, full), 1, 0.85)
    } else {
      CloudsArt.atlasPart(r, fx.texture, fx.shield, cx, cy, 2 * rad * wobble, null, 0.15 * f.time, Color.WHITE, full)
    }
    if (f.shieldFlash > f32(0.01)) {
      CloudsArt.atlasPart(r, fx.texture, fx.shield, cx, cy, 2 * rad * wobble, null, 0.15 * f.time, Color.WHITE,
        f.shieldFlash * fade, 1)
    }
    return
  }
  Quads.shape(r, Shape.ring, cx, cy, 2 * rad * wobble, 2 * rad * wobble, tint, a, Blend.additive, 0.03)
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * TAU - 0.6 * f.time
    RuneGlyphs.draw(r, f.art, i + 4, cx + Math.cos(ang) * rad * wobble, cy + Math.sin(ang) * rad * wobble, 48, ang + Math.PI / 2,
      tint, 0.8 * a)
  }
}

const DIM = Color.rgb(30, 20, 50)
const MISS_X = Color.rgb(255, 90, 140)
const MISS_GLOW = Color.rgb(255, 110, 150)

/** A miss, plain to see: the screen dims a moment, a big pink ✗ pops up over it and fades, dud puffs. */
function drawMiss(f: BossFinale, r: Quads.Quads): void {
  const story = f.story
  const t = f.stageTime
  const dim = 0.28 * (1 - smoothstep(0.6, 1.4, t)) * smoothstep(0, 0.15, t)
  if (dim > 0.01) Quads.shape(r, Shape.box, 0, 0, Quads.screenWidth(r) + 40, 1120, DIM, dim)
  const a = smoothstep(0, 0.12, t) * (1 - smoothstep(1.0, 1.6, t))
  if (!(a > 0.01)) return
  chestOnScreen(f)
  const cx = screenAt.x
  const cy = screenAt.y
  const pop = 1 + 0.35 * Math.max(0, 1 - t * 5) + 0.04 * Math.sin(30 * t)
  const len = 300 * pop
  const thick = 64 * pop
  for (let k = 0; k < 2; k++) {
    const rot = (k === 0 ? 1 : -1) * (Math.PI / 4)
    Quads.shape(r, Shape.box, cx, cy, len + 30, thick + 30, Color.WHITE, 0.85 * a, Blend.alpha, 0.5, rot)
    Quads.shape(r, Shape.box, cx, cy, len, thick, MISS_X, a, Blend.alpha, 0.5, rot)
  }
  Quads.shape(r, Shape.glow, cx, cy, 2.2 * len, 2.2 * len, MISS_GLOW, 0.35 * a, Blend.additive, 0.3)
  // Dud puffs where their magic hit the shield.
  const fx = f.fx
  if (fx === null || fx.puff === null) return
  const k = 1080 / DragonStory.Tuning.viewHeight
  const rad = shieldRadius(f) * k
  const rise = 70 * t
  const grow = 0.8 + 0.4 * smoothstep(0, 0.5, t)
  DragonStory.twinkleHands(story, worldAt)
  dud(f, r, fx, fx.puff, cx, cy, rad, rise, grow, a, t, 0)
  BattlePip.hand(story.pip, worldAt)
  dud(f, r, fx, fx.puff, cx, cy, rad, rise, grow, a, t, 1)
  Rhonoa.hornTip(f.rhonoa, worldAt)
  dud(f, r, fx, fx.puff, cx, cy, rad, rise, grow, a, t, 2)
  DragonStory.wandTip(story, worldAt)
  dud(f, r, fx, fx.puff, cx, cy, rad, rise, grow, a, t, 3)
}

/** Swift's local `dud`: a puff on the shield's edge toward `worldAt`. */
function dud(
  f: BossFinale, r: Quads.Quads, fx: BattleArt.FinaleThings, puff: SkyFrame.SkyFrame, cx: number, cy: number, rad: number,
  rise: number, grow: number, a: number, t: number, i: number,
): void {
  DragonStory.toScreen(f.story, worldAt.x, worldAt.y, screenAt)
  const dx = screenAt.x - cx
  const dy = screenAt.y - cy
  const len = Math.max(1, Math.sqrt(dx * dx + dy * dy))
  CloudsArt.atlasPart(r, fx.texture, puff, cx + dx * (rad / len), cy + dy * (rad / len) - rise, 150 * grow, null,
    0.1 * Math.sin(5 * t + i), Color.WHITE, a)
}

/** The shield in pieces, flying apart and spinning as it breaks. */
function drawShards(f: BossFinale, r: Quads.Quads): void {
  const fx = f.fx
  if (fx === null || fx.shards.length === 0 || !(f.stageTime < f32(1.1))) return
  const t = f.stageTime
  chestOnScreen(f)
  const cx = screenAt.x
  const cy = screenAt.y
  const k = 1080 / DragonStory.Tuning.viewHeight
  const rad = shieldRadius(f) * k
  const a = 1 - smoothstep(0.6, 1.1, t)
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * TAU + 0.3
    const d = rad * (1 + 2.2 * t) + 40 * (i % 3) * t
    const spin = (i % 2 === 0 ? 1 : -1) * (3 + (i % 3)) * t
    CloudsArt.atlasPart(r, fx.texture, fx.shards[i % fx.shards.length], cx + Math.cos(ang) * d, cy + Math.sin(ang) * d + 380 * t * t,
      170 + 30 * (i % 3), null, ang + Math.PI / 2 + spin, Color.WHITE, a)
  }
}

const KICK_GLOW = Color.rgb(255, 230, 140)
const KICK_STAR = Color.rgb(255, 225, 120)

/** The kick's comic burst at her hooves. */
function drawKickBurst(f: BossFinale, r: Quads.Quads, t: number): void {
  DragonStory.toScreen(f.story, f.kickAt.x, f.kickAt.y, screenAt)
  const px = screenAt.x
  const py = screenAt.y
  const u = t / Tuning.kickBurstFor
  const s = 520 * (0.6 + 0.6 * smoothstep(0, 0.25, u))
  const a = 1 - smoothstep(0.6, 1, u)
  Quads.shape(r, Shape.glow, px, py, 1.8 * s, 1.8 * s, KICK_GLOW, 0.6 * a, Blend.additive, 0.3)
  const fx = f.fx
  if (fx !== null && fx.kick !== null) {
    CloudsArt.atlasPart(r, fx.texture, fx.kick, px, py, s, null, 0.4 * u, Color.WHITE, a)
    return
  }
  Quads.shape(r, Shape.star, px, py, 0.6 * s, 0.6 * s, KICK_STAR, a, Blend.alpha, 0, u)
  Quads.shape(r, Shape.sparkle, px, py, s, s, Color.WHITE, a, Blend.additive, 0, 2 * u)
}

const BEAM_GOLD = Color.rgb(255, 215, 100)
const BEAM_GREEN = Color.rgb(110, 255, 140)
const beamHue = Color.rgba(0, 0, 0, 0)
const target: Vec2 = { x: 0, y: 0 }

/** Their magic: to the shield's edge while it holds, through to its chest once it's broken. */
function drawBeams(f: BossFinale, r: Quads.Quads, through: boolean, alpha: number): void {
  if (!(alpha > 0.01)) return
  const story = f.story
  chestOnScreen(f)
  const chestX = screenAt.x
  const chestY = screenAt.y
  const tick = Math.trunc(f32(f.time / f32(0.05)))
  DragonStory.twinkleHands(story, worldAt)
  beam(f, r, chestX, chestY, through, alpha, tick, BEAM_GOLD, 1)
  BattlePip.hand(story.pip, worldAt)
  beam(f, r, chestX, chestY, through, alpha, tick, BEAM_GREEN, 2)
  const fx = f.fx
  if (fx !== null && fx.beam !== null) {
    // Rhonoa's: a rainbow ray from her horn.
    Rhonoa.hornTip(f.rhonoa, worldAt)
    DragonStory.toScreen(story, worldAt.x, worldAt.y, screenAt)
    beamEnd(f, screenAt.x, screenAt.y, chestX, chestY, through)
    const dx = target.x - screenAt.x
    const dy = target.y - screenAt.y
    const len = Math.sqrt(dx * dx + dy * dy)
    const thick = through ? 1.8 : 1
    const h = (90 + 15 * Math.sin(20 * f.time)) * thick
    const rb = fx.beam
    Quads.image(r, fx.texture, (screenAt.x + target.x) * 0.5, (screenAt.y + target.y) * 0.5, len, h, rb.u0, rb.v0, rb.u1, rb.v1,
      Color.WHITE, alpha, Blend.alpha, Math.atan2(dy, dx))
    Quads.shape(r, Shape.glow, target.x, target.y, 220 * thick, 220 * thick,
      Color.hslInto(beamHue, fract(0.8 * f.time), 0.9, 0.75, 0.8 * alpha), 1, Blend.additive, 0.3)
  } else {
    Rhonoa.hornTip(f.rhonoa, worldAt)
    beam(f, r, chestX, chestY, through, alpha, tick, Color.hslInto(beamHue, fract(0.8 * f.time), 0.95, 0.65), 3)
  }
  if (f.herBeamFrom === null) return
  DragonStory.wandTip(story, worldAt)
  beam(f, r, chestX, chestY, through, alpha, tick, WandTier.at(story.wandTier).glow, 4)
}

/** Where a beam from `from` (screen) ends: the shield's edge, or the chest; into `target`. */
function beamEnd(f: BossFinale, fromX: number, fromY: number, chestX: number, chestY: number, through: boolean): void {
  target.x = chestX
  target.y = chestY
  if (through) return
  const rad = shieldRadius(f) * (1080 / DragonStory.Tuning.viewHeight)
  const dx = fromX - chestX
  const dy = fromY - chestY
  const len = Math.max(1, Math.sqrt(dx * dx + dy * dy))
  target.x = chestX + dx * (rad / len)
  target.y = chestY + dy * (rad / len)
}

/** Swift's local `beam`: lightning from `worldAt` to the shield or its chest, a glow where it lands. */
function beam(
  f: BossFinale, r: Quads.Quads, chestX: number, chestY: number, through: boolean, alpha: number, tick: number, c: Color.Color,
  seed: number,
): void {
  DragonStory.toScreen(f.story, worldAt.x, worldAt.y, screenAt)
  beamEnd(f, screenAt.x, screenAt.y, chestX, chestY, through)
  const thick = through ? 1.8 : 1
  SpellMagic.drawLightning(r, screenAt.x, screenAt.y, target.x, target.y, 70 * thick, 8 * thick, 50, 9,
    Math.imul(tick, 13) + Math.imul(seed, 97), c, alpha)
  Quads.shape(r, Shape.glow, target.x, target.y, 220 * thick, 220 * thick, c, 0.8 * alpha, Blend.additive, 0.3)
  Quads.shape(r, Shape.sparkle, target.x, target.y, 150 * thick, 150 * thick, Color.WHITE, alpha, Blend.additive, 0, 4 * f.time)
}

const AWASH = Color.rgb(255, 225, 255)
const AWASH_RING = Color.rgb(255, 235, 255)
const rayHue = Color.rgba(0, 0, 0, 0)
const runeHue = Color.rgba(0, 0, 0, 0)
const boltHue = Color.rgba(0, 0, 0, 0)
const boltRng = Rng.create(0)

/** Over it as it takes the lot: a great glow, rings of runes and rays turning, lightning across it. */
function drawAwash(f: BossFinale, r: Quads.Quads): void {
  const u = sat(f.stageTime / Tuning.triumphFor)
  const fade = 1 - smoothstep(0.75, 1, u)
  if (!(fade > 0.01)) return
  const d = f.story.dragon
  chestOnScreen(f)
  const cx = screenAt.x
  const cy = screenAt.y
  const k = 1080 / DragonStory.Tuning.viewHeight
  const reach = 0.5 * FightDragon.Tuning.width * d.size * k
  const grow = smooth(sat(f.stageTime / 0.8))
  // Bright as it breaks, then easing so it shows through.
  const bright = 0.35 + 0.5 * (1 - smoothstep(0, 1.2, f.stageTime))
  Quads.shape(r, Shape.glow, cx, cy, 3 * reach, 2.5 * reach, AWASH, bright * fade, Blend.additive, 0.1)
  const art = f.art
  if (art !== null && art.bursts.length > 0) {
    const frame = art.bursts[Math.trunc(f32(f.stageTime * 8)) % art.bursts.length]
    CloudsArt.atlasPart(r, art.texture, frame, cx, cy, 1.8 * reach, null, f.time, Color.WHITE, bright * fade)
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.9 * f.time
    const len = 2.2 * reach * grow
    Quads.shape(r, Shape.beam, cx + (Math.cos(a) * len) / 2, cy + (Math.sin(a) * len) / 2, len, 170,
      Color.hslInto(rayHue, i / 12, 0.9, 0.8, 0.45 * fade), 1, Blend.additive, 0.5, a)
  }
  const rings = SpellMagic.SpellStorm.rings
  for (let j = 0; j < rings.length; j++) awashRing(f, r, rings[j], j, cx, cy, reach, fade)
  const tick = Math.trunc(f32(f.time / f32(0.06)))
  for (let i = 0; i < 9; i++) {
    Rng.seed(boltRng, Math.imul(tick, 41) + Math.imul(i, 173))
    const toX = cx + Rng.spread(boltRng, 1.2 * reach)
    const toY = cy + Rng.spread(boltRng, 0.9 * reach)
    SpellMagic.drawLightning(r, cx, cy, toX, toY, 50, 6, 60, 6, tick + Math.imul(i, 3),
      Color.hslInto(boltHue, fract(i / 9 + f.time), 0.9, 0.7), fade)
  }
}

function awashRing(
  f: BossFinale, r: Quads.Quads, ring: SpellMagic.StormRing, j: number, cx: number, cy: number, reach: number, fade: number,
): void {
  const g = smooth(sat(f.stageTime * 2 - j * 0.4))
  if (!(g > 0.01)) return
  const radius = ring.radius * (0.6 + 0.4 * g) * (0.75 + (0.3 * reach) / 700)
  const art = f.art
  if (art !== null && art.circle !== null) {
    CloudsArt.atlasPart(r, art.texture, art.circle, cx, cy, 2 * radius, null, ring.spin * 1.6 * f.time, Color.WHITE, 0.6 * g * fade)
  } else {
    Quads.shape(r, Shape.ring, cx, cy, 2 * radius, 2 * radius, AWASH_RING, 0.8 * g * fade, Blend.additive, 0.012)
  }
  for (let i = 0; i < ring.n; i++) {
    const a = (i / ring.n) * TAU + ring.spin * 1.6 * f.time
    RuneGlyphs.draw(r, art, i + 3 * j, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, ring.size, a + Math.PI / 2,
      Color.hslInto(runeHue, fract(i / ring.n + 0.3 * f.time), 0.8, 0.85), g * fade)
  }
}

const PING = Color.rgb(255, 245, 200)
const PING_STAR = Color.rgb(255, 240, 160)

/** The twinkle where it vanished. */
function drawPing(f: BossFinale, r: Quads.Quads, t: number): void {
  DragonStory.toScreen(f.story, f.vanish.x, f.vanish.y, screenAt)
  const px = screenAt.x
  const py = screenAt.y
  const u = t / Tuning.pingFor
  const s = 220 * Math.sin(Math.PI * sat(u * 1.4))
  Quads.shape(r, Shape.glow, px, py, 2.4 * s, 2.4 * s, PING, 0.8 * (1 - u), Blend.additive, 0.3)
  Quads.shape(r, Shape.sparkle, px, py, s, s, Color.WHITE, 1, Blend.additive, 0, 2 * t)
  Quads.shape(r, Shape.star, px, py, 0.45 * s, 0.45 * s, PING_STAR, 1, Blend.alpha, 0, 3 * t)
}

/** Behind the cast, in the world: the light in the middle of the ring at the end. Frame path. */
export function drawBehindCast(f: BossFinale, r: Quads.Quads): void {
  if (f.stage !== 'celebrate' && f.stage !== 'fade' && f.stage !== 'done') return
  drawLight(f, r)
}

const LIGHT = Color.rgb(255, 235, 200)
const LIGHT_RING = Color.rgb(255, 240, 220)
const LIGHT_RUNE = Color.rgb(255, 245, 225)
const LIGHT_STAR = Color.rgb(255, 245, 210)
const lightRay = Color.rgba(0, 0, 0, 0)
const flowHue = Color.rgba(0, 0, 0, 0)

/** The light in the middle of the ring (world units, behind them): it grows, with rings of runes
 *  and rays turning, and each of them pouring their magic into it. */
function drawLight(f: BossFinale, r: Quads.Quads): void {
  const story = f.story
  const t = f.stage === 'celebrate' ? f.stageTime : Tuning.celebrateFor
  const g = smooth(sat(t / 1.5))
  DragonStory.spot(story, Tuning.centre.x, Tuning.centre.y, centre)
  const cx = centre.x
  const cy = centre.y
  const k = DragonStory.Tuning.viewHeight / 1080
  const pulse = 1 + 0.08 * Math.sin(5 * f.time)
  const w = DragonStory.viewWide(story)
  Quads.shape(r, Shape.glow, cx, cy, 1.3 * w * g, 1.3 * w * g, LIGHT, 0.3 * g, Blend.additive, -0.5)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.35 * f.time
    const len = 1.2 * w * g
    Quads.shape(r, Shape.beam, cx + (Math.cos(a) * len) / 2, cy + (Math.sin(a) * len) / 2, len, 200 * k,
      Color.hslInto(lightRay, i / 14, 0.85, 0.82, 0.24 * g), 1, Blend.additive, 0.5, a)
  }
  // Their magic flowing into it.
  const tick = Math.trunc(f32(f.time / f32(0.07)))
  if (t > 0.4) {
    const a = smooth(sat((t - 0.4) / 0.8))
    DragonStory.twinkleHands(story, worldAt)
    flow(r, cx, cy, k, tick, BEAM_GOLD, 0, a)
    BattlePip.hand(story.pip, worldAt)
    flow(r, cx, cy, k, tick, BEAM_GREEN, 1, a)
    Rhonoa.hornTip(f.rhonoa, worldAt)
    flow(r, cx, cy, k, tick, Color.hslInto(flowHue, fract(0.6 * f.time), 0.95, 0.65), 2, a)
    DragonStory.wandTip(story, worldAt)
    flow(r, cx, cy, k, tick, WandTier.at(story.wandTier).glow, 3, a)
  }
  const fx = f.fx
  if (fx !== null && fx.sigil !== null) {
    // The ring of celebration, turning slowly round the light, with the spell's runes inside it.
    const gs = smooth(sat(t * 1.1))
    CloudsArt.atlasPart(r, fx.texture, fx.sigil, cx, cy, 2 * Tuning.sigilRadius * gs * k, null, 0.12 * f.time, Color.WHITE, gs)
  }
  const rings = SpellMagic.SpellStorm.rings
  const n = fx !== null && fx.sigil !== null ? 1 : 2
  for (let j = 0; j < n; j++) lightRing(f, r, rings[j], j, cx, cy, k, t)
  const core = 170 * g * pulse * k
  Quads.shape(r, Shape.glow, cx, cy, 2.2 * core, 2.2 * core, Color.WHITE, 0.85 * g, Blend.additive, 0.2)
  Quads.shape(r, Shape.sparkle, cx, cy, 1.5 * core, 1.5 * core, Color.WHITE, g, Blend.additive, 0, f.time)
  Quads.shape(r, Shape.star, cx, cy, 0.6 * core, 0.6 * core, LIGHT_STAR, g, Blend.alpha, 0, -0.7 * f.time)
}

/** Swift's local `flow`: lightning from `worldAt` into the light. */
function flow(r: Quads.Quads, cx: number, cy: number, k: number, tick: number, c: Color.Color, i: number, a: number): void {
  SpellMagic.drawLightning(r, worldAt.x, worldAt.y, cx, cy, 40 * k, 4 * k, 30 * k, 7, Math.imul(tick, 7) + Math.imul(i, 61), c, 0.7 * a)
}

function lightRing(
  f: BossFinale, r: Quads.Quads, ring: SpellMagic.StormRing, j: number, cx: number, cy: number, k: number, t: number,
): void {
  const gr = smooth(sat(t * 1.2 - j * 0.5))
  if (!(gr > 0.01)) return
  const radius = ring.radius * 0.55 * gr * k
  const art = f.art
  if (art !== null && art.circle !== null) {
    CloudsArt.atlasPart(r, art.texture, art.circle, cx, cy, 2 * radius, null, ring.spin * f.time, Color.WHITE, 0.85 * gr)
  } else {
    Quads.shape(r, Shape.ring, cx, cy, 2 * radius, 2 * radius, LIGHT_RING, 0.8 * gr, Blend.additive, 0.012)
  }
  for (let i = 0; i < ring.n; i++) {
    const a = (i / ring.n) * TAU + ring.spin * f.time
    RuneGlyphs.draw(r, art, i + 5 * j, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 0.65 * ring.size * k, a + Math.PI / 2,
      LIGHT_RUNE, gr)
  }
}
