// Port of FairyWings/Game/Battle/BossScene.swift
// SKELETON: signatures only
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import type { Vec2 } from '../../engine/core/math'
import type * as Pointer from '../../engine/input/pointer'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as BattleArt from './battleArt'
import type * as BossFinale from './bossFinale'
import type * as DragonStory from './dragonStory'
import type * as Rhonoa from './rhonoa'
import type * as SpellOrb from './spellOrb'
import type * as SpellTrail from './spellTrail'

/**
 * The end of Level 4 for now (docs/level4/DESIGN.md §9), after the sixth dragon's wand: they think
 * it's over, then the biggest dragon of all comes, and Crystal learns her wands cast spells.
 *
 * **The spell.** The grown-up sees a small word by the ✓ and tells her what to spell. She holds her
 * finger on the screen: Crystal raises her wand, magic reaching from it to her finger, which leaves
 * glitter behind wherever it goes. The grown-up judges the letter: ✗ and it fizzles away for another
 * try; ✓ and it flies into the orb of light in the middle of the sky (a faint thread of light ties
 * the orb to her), which grows, with runes turning round it and sparks arcing off it, and Twinkle
 * says so. With the whole word the orb pulses with lightning, the screen lights up with rings of
 * ancient runes, and it all explodes just as a great bolt leaps from her wand and bursts over the
 * dragon. It holds its beaten frame and says "Owie!", Pip cheers her on, and about 2 s after its line
 * it's back to health. Seven words; Twinkle and Pip attack it too meanwhile. Then Rhonoa comes, they
 * all strike on three and kick it out of the sky, and celebrate (`BossFinale`), and it fades to white.
 *
 * The voice lines are `BattleTalk.boss…`; one whose mp3 is missing shows as a caption instead.
 *
 * Beats: relief → hush → spotted → dread → plea → arrival → taunt → (spell → gather → charge → storm →
 * blast → ouch → breather …) → finale → done.
 */
export type BossScene = {
  readonly trail: SpellTrail.SpellTrail
  readonly orb: SpellOrb.SpellOrb
  /** Rhonoa, the strike on three, the kick and the celebration. */
  readonly finale: BossFinale.BossFinale
  /** Read only (Swift `private(set)`). */
  beat: Beat
  beatTime: number
  /** Spells cast so far, and the letter she's on. Read only. */
  spells: number
  letter: number
  /** Her finger is down. Read only. */
  drawing: boolean
  /** 0 … 1, how dark the sky is. Read only. */
  gloom: number
  // + private state (story, art, dragonSheet, time, finger, glitter, flash, boltTime, friend
  //   attack clock, passes, afterOuch, threadEnd, nextBurst, rng seeded 7717, glitterColors,
  //   recorded: the boss lines whose mp3 is there)
}

/** The beats, in order (`Beat.rawValue` is the name). */
export type Beat =
  | 'idle' | 'relief' | 'hush' | 'spotted' | 'dread' | 'plea' | 'arrival' | 'taunt'
  | 'spell' | 'gather' | 'charge' | 'storm' | 'blast' | 'ouch' | 'breather'
  | 'finale' | 'done'

/** Swift `Beat.allCases`. */
export const allBeats: readonly Beat[] = [
  'idle', 'relief', 'hush', 'spotted', 'dread', 'plea', 'arrival', 'taunt',
  'spell', 'gather', 'charge', 'storm', 'blast', 'ouch', 'breather',
  'finale', 'done',
]

/** A pass in the distance: from and to (fractions of W from the view's middle, of H), its size, how long. */
export type Pass = { readonly from: Readonly<Vec2>; readonly to: Readonly<Vec2>; readonly size: number; readonly time: number }

export const Tuning = {
  /** The word she spells for each spell. Short words first; change them freely. */
  words: ['zap', 'boom', 'pop', 'bam', 'pow', 'bop', 'bang'] as readonly string[],
  /** The pause hanging in the air before Crystal sees it, and the shorter one once the music
   *  has started, seconds. */
  hushFor: 5,
  dreadFor: 3,
  /** Where the boss hovers (fractions of the view, its middle) and how big; flying in. */
  dragonSpot: { x: 0.68, y: 0.12 } as Readonly<Vec2>,
  dragonSize: 1.08,
  arrivalFor: 3.6,
  /** Its passes in the distance: Crystal sees it (this far into her line), then during the plea. */
  farPassAt: 3.5,
  farPass: { from: { x: 0.7, y: -0.27 }, to: { x: -0.72, y: -0.31 }, size: 0.14, time: 6 } as Pass,
  nearPass: { from: { x: -0.72, y: -0.2 }, to: { x: 0.72, y: -0.24 }, size: 0.34, time: 4.4 } as Pass,
  nearPassAt: 4,
  /** Until its own art comes: the same dragon turned this far round the colour wheel, darker. */
  standInHue: 0.8,
  standInTint: Color.rgb(170, 150, 190),
  /** The orb, fractions of the view from its left and its middle: in the middle, up clear of
   *  the buttons along the top. */
  orbSpot: { x: 0.5, y: -0.24 } as Readonly<Vec2>,
  /** How the end of the thread at her follows her when her pose changes. */
  threadFollow: 12,
  /** How dark the sky goes with the boss here, and how quickly (it clears in the finale,
   *  `BossFinale.gloom`). */
  gloomRate: 0.16,
  /** A friend attacks every this long while she spells (the first a little sooner). */
  friendEvery: 9,
  friendFirst: 3.5,
  /** The whole word: the orb pulses with lightning this long, then the screen lights up with
   *  runes this long, then it bursts over the dragon for this long; it holds its beaten frame
   *  this long after its "Owie!" is over; then this long to breathe (after Pip's line). */
  chargeFor: 2.8,
  stormFor: 3.6,
  blastFor: 3.4,
  beatenHold: 2,
  breatherFor: 1.5,
  /** The great bolt: how long it shows, seconds, how thick. */
  boltFor: 0.9,
  boltGlow: 240,
  boltCore: 40,
  /** The beam from her wand to her finger. */
  beamGlow: 50,
  beamCore: 5,
  /** Glitter falling from her finger, sparkles a second. */
  glitterRate: 40,
} as const

/** How Crystal is drawn now. */
export type Pose = 'free' | 'cheer' | 'cast' | 'release'

/** The final dragon's music set (`music/tracks.json`). */
export const music = 'boss'

/** Made by the story when it's first asked for (`DragonStory.boss`). `story` is kept (Swift
 *  `unowned`). Load time: also checks which boss lines have a recording (`Bundle.hasAudio`). */
export function create(
  _story: DragonStory.DragonStory, _art: BattleArt.BossThings | null, _dragonSheet: SpriteSheet.SpriteSheet | null,
  _rhonoaSheet: SpriteSheet.SpriteSheet | null, _finaleArt: BattleArt.FinaleThings | null,
): BossScene {
  return notPorted('BossScene.create')
}

/** `finale.rhonoa`. */
export function rhonoa(_s: BossScene): Rhonoa.Rhonoa {
  return notPorted('BossScene.rhonoa')
}

export function active(_s: BossScene): boolean {
  return notPorted('BossScene.active')
}

export function finished(_s: BossScene): boolean {
  return notPorted('BossScene.finished')
}

/** The word she's spelling now. */
export function word(_s: BossScene): string {
  return notPorted('BossScene.word')
}

/** She can draw now. */
export function spelling(_s: BossScene): boolean {
  return notPorted('BossScene.spelling')
}

/** The story has her from here on: no stick (the pad goes away, so a finger anywhere draws). */
export function holdsHer(_s: BossScene): boolean {
  return notPorted('BossScene.holdsHer')
}

/** How Crystal is drawn. */
export function pose(_s: BossScene): Pose {
  return notPorted('BossScene.pose')
}

/** Her wand points at her finger while she draws (radians; null: as her frame holds it), her grip at `grip`. Frame path. */
export function wandAngle(_s: BossScene, _gripX: number, _gripY: number): number | null {
  return notPorted('BossScene.wandAngle')
}

/** The music: its own from when the dread starts (`Story.musicSet`); null: the level's. */
export function musicSet(_s: BossScene): string | null {
  return notPorted('BossScene.musicSet')
}

/** Hushed in the pause (and the finale's fade). */
export function musicHushed(_s: BossScene): boolean {
  return notPorted('BossScene.musicHushed')
}

/** The fade at the end, 0 … 1. */
export function whiteout(_s: BossScene): number {
  return notPorted('BossScene.whiteout')
}

/** She can strike now (the finale's count). */
export function wantsStrike(_s: BossScene): boolean {
  return notPorted('BossScene.wantsStrike')
}

/** Her strike (the wand button; a tap comes in `update`). */
export function strike(_s: BossScene): void {
  return notPorted('BossScene.strike')
}

/** Where Twinkle waits now, into `out`; false (`out` untouched): her fight place. Frame path. */
export function twinkleHome(_s: BossScene, _out: Vec2): boolean {
  return notPorted('BossScene.twinkleHome')
}

/** Where Pip waits now, into `out`; false (`out` untouched): his fight place. Frame path. */
export function pipHome(_s: BossScene, _out: Vec2): boolean {
  return notPorted('BossScene.pipHome')
}

/** Where the orb is, screen units, into `out`. Frame path. */
export function orbAt(_s: BossScene, _out: Vec2): Vec2 {
  return notPorted('BossScene.orbAt')
}

/** The last dragon's gone and the last wand is hers: they think it's over. */
export function begin(_s: BossScene): void {
  return notPorted('BossScene.begin')
}

/** One step; `aim` is the finger in screen space (null: nothing points). Frame path. */
export function update(_s: BossScene, _dt: number, _aim: Pointer.PointerAim | null): void {
  return notPorted('BossScene.update')
}

/** The grown-up's ✓: the letter's right. (With nothing drawn it still counts: their call.) In the
 *  finale, the next strike counts (`BossFinale.assist`). */
export function accept(_s: BossScene): void {
  return notPorted('BossScene.accept')
}

/** The grown-up's ✗: not quite. It fizzles away and she tries again. */
export function reject(_s: BossScene): void {
  return notPorted('BossScene.reject')
}

/** Skips to the fight (the spelling of the first word). Tests and the autopilot. */
export function skipToTheSpells(_s: BossScene): void {
  return notPorted('BossScene.skipToTheSpells')
}

/** Skips every spell to the finale (Rhonoa coming; `?level=dragonBoss&ending`, tests). */
export function skipToTheFinale(_s: BossScene): void {
  return notPorted('BossScene.skipToTheFinale')
}

/** The dark coming over the sky (behind the cast), world view. Frame path. */
export function drawGloom(_s: BossScene, _r: Quads.Quads, _view: Camera.CameraView): void {
  return notPorted('BossScene.drawGloom')
}

/** Everything of the spell, over the whole picture (screen view). Frame path. */
export function drawScreen(_s: BossScene, _r: Quads.Quads): void {
  return notPorted('BossScene.drawScreen')
}
