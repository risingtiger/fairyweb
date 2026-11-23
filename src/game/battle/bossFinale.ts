// Port of FairyWings/Game/Battle/BossFinale.swift
// SKELETON: signatures only
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import type { Vec2 } from '../../engine/core/math'
import type * as Pointer from '../../engine/input/pointer'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as BattleArt from './battleArt'
import type * as BossScene from './bossScene'
import type * as DragonStory from './dragonStory'
import type * as Rhonoa from './rhonoa'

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
  // + private state (story, art, fx, time, rng seeded 31337, tooSoon, herBeamFrom, said, seen,
  //   lastPress, vanish, pingTime, kickAt, kickTime, kickTarget, bucked, shieldFlash,
  //   sinceHerStrike, onThreeWait, the rainbow/gold/green/grey colour lists)
}

/** The stages, in order (`Stage.rawValue` is the name). */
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

/** Made by `BossScene.create`. `story` is kept (Swift `unowned`). */
export function create(
  _story: DragonStory.DragonStory, _art: BattleArt.BossThings | null, _finaleArt: BattleArt.FinaleThings | null,
  _rhonoaSheet: SpriteSheet.SpriteSheet | null,
): BossFinale {
  return notPorted('BossFinale.create')
}

export function active(_f: BossFinale): boolean {
  return notPorted('BossFinale.active')
}

export function finished(_f: BossFinale): boolean {
  return notPorted('BossFinale.finished')
}

/** The moment they strike, seconds after "One". */
export function strikeAt(_f: BossFinale): number {
  return notPorted('BossFinale.strikeAt')
}

/** She can strike now (once a try, from "One" until they're thrown back). */
export function wantsStrike(_f: BossFinale): boolean {
  return notPorted('BossFinale.wantsStrike')
}

/** How dark the sky wants to be (null: as the boss scene has it). */
export function gloom(_f: BossFinale): number | null {
  return notPorted('BossFinale.gloom')
}

/** The fade to white at the end, 0 … 1. */
export function whiteout(_f: BossFinale): number {
  return notPorted('BossFinale.whiteout')
}

/** How Crystal is drawn. */
export function pose(_f: BossFinale): BossScene.Pose {
  return notPorted('BossFinale.pose')
}

/** Where Twinkle waits, circling in the ring at the end, into `out`; false (`out` untouched): her fight place. Frame path. */
export function twinkleHome(_f: BossFinale, _out: Vec2): boolean {
  return notPorted('BossFinale.twinkleHome')
}

/** Where Pip waits, circling in the ring at the end, into `out`; false (`out` untouched): his fight place. Frame path. */
export function pipHome(_f: BossFinale, _out: Vec2): boolean {
  return notPorted('BossFinale.pipHome')
}

/** After the last spell: she rises far off. */
export function begin(_f: BossFinale): void {
  return notPorted('BossFinale.begin')
}

/** One step; a new press of `aim` (screen space; null: nothing points) is her strike. Frame path. */
export function update(_f: BossFinale, _dt: number, _aim: Pointer.PointerAim | null): void {
  return notPorted('BossFinale.update')
}

/** Her strike (the wand button or a tap): with them it counts; too soon it fizzles now. */
export function strike(_f: BossFinale): void {
  return notPorted('BossFinale.strike')
}

/** The grown-up's ✓ during the count: the next strike counts, whatever. */
export function assist(_f: BossFinale): void {
  return notPorted('BossFinale.assist')
}

/** Screen space, over everything: the count's lights, the closing ring, the shield, the beams, the
 *  miss, the triumph, the twinkle, the kick's burst, the flash. Frame path. */
export function draw(_f: BossFinale, _r: Quads.Quads): void {
  return notPorted('BossFinale.draw')
}

/** Behind the cast, in the world: the light in the middle of the ring at the end. Frame path. */
export function drawBehindCast(_f: BossFinale, _r: Quads.Quads): void {
  return notPorted('BossFinale.drawBehindCast')
}
