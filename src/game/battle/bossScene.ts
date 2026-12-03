// Port of FairyWings/Game/Battle/BossScene.swift
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import * as Bundle from '../../engine/core/bundle'
import { approach, clamp, f32, f32Add, f32Sub, fract, lerp, sat, smooth, smoothstep, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import type * as Pointer from '../../engine/input/pointer'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import * as CastleTalk from '../clouds/castleTalk'
import * as CloudsArt from '../clouds/cloudsArt'
import * as TalkRunner from '../clouds/talkRunner'
import * as AudioMix from '../config/audioMix'
import * as Effects from '../fx/effects'
import type * as BattleArt from './battleArt'
import * as BattleTalk from './battleTalk'
import * as BossFinale from './bossFinale'
import * as DragonStory from './dragonStory'
import * as FightDragon from './fightDragon'
import type * as Rhonoa from './rhonoa'
import * as RuneGlyphs from './runeGlyphs'
import * as SpellMagic from './spellMagic'
import * as SpellOrb from './spellOrb'
import * as SpellTrail from './spellTrail'
import * as WandTier from './wandTier'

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
  // Private state.
  readonly story: DragonStory.DragonStory
  readonly art: BattleArt.BossThings | null
  /** The boss's own frames (null: the ordinary dragon's, recoloured), swapped in as it first shows. */
  readonly dragonSheet: SpriteSheet.SpriteSheet | null
  time: number
  readonly finger: Vec2
  glitter: number
  flash: number
  /** The great bolt, seconds since it leapt (null: none). */
  boltTime: number | null
  /** A friend's attack: seconds into it (null: none), who's next, when. */
  friendTime: number | null
  friendNext: boolean
  friendWait: number
  farPassed: boolean
  nearPassed: boolean
  /** How long since the dragon's "Owie!" ended. */
  afterOuch: number
  /** The thread's end at her, screen units, once placed (Swift `threadEnd: Vec2?`). */
  readonly threadEnd: Vec2
  hasThreadEnd: boolean
  nextBurst: number
  readonly rng: Rng.Rng
  /** The lines with a recording (no caption needed). */
  readonly recorded: ReadonlySet<string>
}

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

const glitterColors: Color.Color[] = [Color.WHITE, Color.rgb(255, 240, 180), Color.rgb(220, 190, 255)]
const TRAIL_TINT = Color.rgb(255, 214, 120)

/** Swift `init(story:art:dragonSheet:rhonoaSheet:finaleArt:)` (the story keeps it, Swift's
 *  `unowned`). Load time: also checks which boss lines have a recording (`Bundle.hasAudio`). */
export function create(
  story: DragonStory.DragonStory, art: BattleArt.BossThings | null, dragonSheet: SpriteSheet.SpriteSheet | null,
  rhonoaSheet: SpriteSheet.SpriteSheet | null, finaleArt: BattleArt.FinaleThings | null,
): BossScene {
  const recorded = new Set<string>()
  for (const line of BattleTalk.bossLines) {
    if (Bundle.hasAudio(`${AudioMix.Voice.folder}/${line.file}`)) recorded.add(line.file)
  }
  return {
    trail: SpellTrail.create(), orb: SpellOrb.create(), finale: BossFinale.create(story, art, finaleArt, rhonoaSheet),
    beat: 'idle', beatTime: 0, spells: 0, letter: 0, drawing: false, gloom: 0,
    story, art, dragonSheet, time: 0, finger: { x: 0, y: 0 }, glitter: 0, flash: 0, boltTime: null, friendTime: null,
    friendNext: true, friendWait: 0, farPassed: false, nearPassed: false, afterOuch: 0, threadEnd: { x: 0, y: 0 },
    hasThreadEnd: false, nextBurst: 0, rng: Rng.create(7717), recorded,
  }
}

/** Rhonoa (the finale's). */
export function rhonoa(s: BossScene): Rhonoa.Rhonoa {
  return s.finale.rhonoa
}

// MARK: Where it is

export function active(s: BossScene): boolean {
  return s.beat !== 'idle' && s.beat !== 'done'
}

export function finished(s: BossScene): boolean {
  return s.beat === 'done'
}

/** The word she's spelling now. */
export function word(s: BossScene): string {
  return Tuning.words[Math.min(s.spells, Tuning.words.length - 1)]
}

/** How many words she has to spell in the boss fight (the grown-up's pick, else `Tuning.words.length`). */
export function wordCount(s: BossScene): number {
  const h = DragonStory.hud(s.story)
  return h === null ? Tuning.words.length : h.battle.bossWords
}

/** She can draw now. */
export function spelling(s: BossScene): boolean {
  return s.beat === 'spell'
}

/** The story has her from here on: no stick (the pad goes away, so a finger anywhere draws). */
export function holdsHer(s: BossScene): boolean {
  switch (s.beat) {
    case 'spell': case 'gather': case 'charge': case 'storm': case 'blast': case 'ouch': case 'breather': case 'finale':
    case 'done':
      return true
    default:
      return false
  }
}

/** How Crystal is drawn. */
export function pose(s: BossScene): Pose {
  switch (s.beat) {
    case 'relief': return 'cheer'
    case 'spell': return s.drawing ? 'cast' : 'free'
    case 'gather': case 'charge': case 'storm': return 'cast'
    case 'blast': return s.beatTime < f32(1.2) ? 'release' : 'free'
    case 'finale': case 'done': return BossFinale.pose(s.finale)
    default: return 'free'
  }
}

const at: Vec2 = { x: 0, y: 0 }

/** Her wand points at her finger while she draws (radians; null: as her frame holds it). */
export function wandAngle(s: BossScene, gripX: number, gripY: number): number | null {
  if (s.beat !== 'spell' || !s.drawing) return null
  DragonStory.fromScreen(s.story, s.finger.x, s.finger.y, at)
  return clamp(Math.atan2(at.y - gripY, at.x - gripX), -2.2, 1.3)
}

/** The music: its own from when the dread starts (`Story.musicSet`), hushed in the pause. */
export function musicSet(s: BossScene): string | null {
  switch (s.beat) {
    case 'idle': case 'relief': case 'hush': case 'spotted': return null
    default: return music
  }
}

export function musicHushed(s: BossScene): boolean {
  return s.beat === 'hush' || s.beat === 'spotted' || (s.beat === 'finale' && s.finale.stage === 'fade')
}

/** The fade at the end. */
export function whiteout(s: BossScene): number {
  if (s.beat === 'finale') return BossFinale.whiteout(s.finale)
  return s.beat === 'done' ? 1 : 0
}

/** She can strike now (the finale's count). */
export function wantsStrike(s: BossScene): boolean {
  return s.beat === 'finale' && BossFinale.wantsStrike(s.finale)
}

/** Her strike (the wand button; a tap comes in `update`). */
export function strike(s: BossScene): void {
  BossFinale.strike(s.finale)
}

/** Where Twinkle waits now, into `out` (false: her fight place). */
export function twinkleHome(s: BossScene, out: Vec2): boolean {
  return (s.beat === 'finale' || s.beat === 'done') && BossFinale.twinkleHome(s.finale, out)
}

/** Where Pip waits now, into `out` (false: his fight place). */
export function pipHome(s: BossScene, out: Vec2): boolean {
  return (s.beat === 'finale' || s.beat === 'done') && BossFinale.pipHome(s.finale, out)
}

/** Where the orb is, screen units, into `out`. */
export function orbAt(s: BossScene, out: Vec2): Vec2 {
  DragonStory.spot(s.story, Tuning.orbSpot.x, Tuning.orbSpot.y, at)
  return DragonStory.toScreen(s.story, at.x, at.y, out)
}

// MARK: Beats

function go(s: BossScene, b: Beat): void {
  s.beat = b
  s.beatTime = 0
  console.log(`[boss] ${b} (spell ${s.spells + 1}, letter ${s.letter + 1})`)
}

/** Swift `Int(t × k) != Int((t − dt) × k)`. */
function ticked(t: number, dt: number, k: number): boolean {
  return Math.trunc(f32(t * f32(k))) !== Math.trunc(f32(f32Sub(t, dt) * f32(k)))
}

/** Swift `Int(t / d) != Int((t − dt) / d)`. */
function tickedEvery(t: number, dt: number, d: number): boolean {
  return Math.trunc(f32(t / f32(d))) !== Math.trunc(f32(f32Sub(t, dt) / f32(d)))
}

/** The last dragon's gone and the last wand is hers: they think it's over. */
export function begin(s: BossScene): void {
  const story = s.story
  FightDragon.hide(story.dragon)
  if (s.dragonSheet !== null) {
    FightDragon.useArt(story.dragon, s.dragonSheet)
    story.dragon.hue = 0
    story.dragon.tint = Color.WHITE
  } else {
    story.dragon.hue = Tuning.standInHue
    story.dragon.tint = Tuning.standInTint
  }
  DragonStory.friendsCheer(story, true)
  TalkRunner.start(story.talk, BattleTalk.bossRelief, story.lastNow)
  DragonStory.firework(story)
  go(s, 'relief')
}

const tip: Vec2 = { x: 0, y: 0 }
const magicAt: Vec2 = { x: 0, y: 0 }

/** One step (`aim`: her finger, screen units). Frame path. */
export function update(s: BossScene, dt: number, aim: Pointer.PointerAim | null): void {
  const story = s.story
  s.time = f32Add(s.time, dt)
  s.beatTime = f32Add(s.beatTime, dt)
  SpellTrail.update(s.trail, dt)
  orbAt(s, s.orb.at)
  SpellOrb.update(s.orb, dt)
  DragonStory.herMagicPoint(story, magicAt)
  DragonStory.toScreen(story, magicAt.x, magicAt.y, tip)
  if (s.hasThreadEnd) {
    const k = Math.min(1, Tuning.threadFollow * dt)
    s.threadEnd.x = lerp(s.threadEnd.x, tip.x, k)
    s.threadEnd.y = lerp(s.threadEnd.y, tip.y, k)
  } else {
    s.threadEnd.x = tip.x
    s.threadEnd.y = tip.y
    s.hasThreadEnd = true
  }
  s.flash = Math.max(0, f32(s.flash - f32(f32(1.8) * f32(dt))))
  if (s.boltTime !== null) s.boltTime = f32Add(s.boltTime, dt) >= f32(Tuning.boltFor) ? null : f32Add(s.boltTime, dt)
  const finaleGloom = BossFinale.gloom(s.finale)
  const wantGloom = s.beat === 'relief' || s.beat === 'hush' ? 0
    : s.beat === 'finale' || s.beat === 'done' ? finaleGloom ?? 1 : 1
  s.gloom = approach(s.gloom, wantGloom, Tuning.gloomRate * dt)
  stepFriends(s, dt)
  stepBeat(s, dt, aim)
  syncHud(s)
}

function stepBeat(s: BossScene, dt: number, aim: Pointer.PointerAim | null): void {
  const story = s.story
  const talk = story.talk
  switch (s.beat) {
    case 'idle': case 'done':
      return
    case 'relief':
      if (ticked(s.beatTime, dt, 1.2) && s.beatTime < f32(5)) DragonStory.firework(story)
      if (!TalkRunner.done(talk)) return
      DragonStory.friendsCheer(story, false)
      go(s, 'hush')
      return
    case 'hush':
      if (s.beatTime < f32(Tuning.hushFor)) return
      TalkRunner.start(talk, BattleTalk.bossSpotted, story.lastNow)
      go(s, 'spotted')
      return
    case 'spotted':
      if (!s.farPassed && s.beatTime >= f32(Tuning.farPassAt)) {
        s.farPassed = true
        pass(s, Tuning.farPass)
      }
      if (TalkRunner.done(talk)) go(s, 'dread')
      return
    case 'dread':
      if (s.farPassed && FightDragon.landed(story.dragon)) FightDragon.hide(story.dragon)
      if (s.beatTime < f32(Tuning.dreadFor)) return
      TalkRunner.start(talk, BattleTalk.bossPlea, story.lastNow)
      go(s, 'plea')
      return
    case 'plea':
      stepPlea(s)
      return
    case 'arrival':
      stepArrival(s)
      return
    case 'taunt':
      if (!TalkRunner.done(talk)) return
      story.dragon.talking = false
      startWord(s)
      return
    case 'spell':
      stepDrawing(s, dt, aim)
      return
    case 'gather':
      DragonStory.showWand(story, 0.5)
      if (SpellTrail.isLeaving(s.trail)) return
      DragonStory.play(story, 'magic', 0.9, 0.8)
      go(s, 'charge')
      return
    case 'charge':
      stepCharge(s, dt)
      return
    case 'storm':
      stepStorm(s, dt)
      return
    case 'blast':
      if (pose(s) === 'release') DragonStory.showWand(story, 0.5)
      stepBlast(s, dt)
      return
    case 'ouch':
      stepOuch(s, dt)
      return
    case 'breather':
      if (s.beatTime < f32(Tuning.breatherFor)) return
      if (s.spells >= wordCount(s)) {
        BossFinale.begin(s.finale)
        go(s, 'finale')
      } else {
        startWord(s)
      }
      return
    case 'finale':
      BossFinale.update(s.finale, dt, aim)
      if (BossFinale.finished(s.finale)) go(s, 'done')
      return
  }
}

function stepPlea(s: BossScene): void {
  const story = s.story
  if (FightDragon.landed(story.dragon)) FightDragon.hide(story.dragon)
  if (!s.nearPassed && s.beatTime >= f32(Tuning.nearPassAt)) {
    s.nearPassed = true
    pass(s, Tuning.nearPass)
    DragonStory.play(story, 'whoosh', 0.6, 0.8)
  }
  if (TalkRunner.done(story.talk)) flyIn(s)
}

function stepArrival(s: BossScene): void {
  const story = s.story
  if (!FightDragon.landed(story.dragon) || s.beatTime < f32(Tuning.arrivalFor)) return
  DragonStory.spot(story, Tuning.dragonSpot.x, Tuning.dragonSpot.y, at)
  FightDragon.put(story.dragon, at.x, at.y, Tuning.dragonSize)
  story.dragon.talking = true
  DragonStory.play(story, 'roar', 0.9, 0.72)
  DragonStory.shake(story, 14)
  TalkRunner.start(story.talk, BattleTalk.bossTaunt, story.lastNow)
  go(s, 'taunt')
}

function stepCharge(s: BossScene, dt: number): void {
  const story = s.story
  DragonStory.showWand(story, 0.5)
  s.orb.charge = smooth(sat(s.beatTime / 0.8))
  if (ticked(s.beatTime, dt, 3)) DragonStory.play(story, 'zap', 0.35, Rng.range(s.rng, 1.1, 1.5))
  if (s.beatTime < f32(Tuning.chargeFor)) return
  DragonStory.play(story, 'suspense', 0.7, 1.1)
  go(s, 'storm')
}

function stepStorm(s: BossScene, dt: number): void {
  const story = s.story
  s.orb.storm = smooth(sat(s.beatTime / Tuning.stormFor))
  DragonStory.showWand(story, 0.5)
  if (ticked(s.beatTime, dt, 2)) DragonStory.play(story, 'magic', 0.7, 0.8 + 0.25 * s.beatTime)
  if (ticked(s.beatTime, dt, 4)) {
    DragonStory.play(story, 'zap', 0.3 + 0.1 * s.beatTime, Rng.range(s.rng, 0.9, 1.4))
    DragonStory.shake(story, 2 + 2.5 * s.beatTime)
  }
  if (s.beatTime >= f32(Tuning.stormFor)) explode(s)
}

function stepOuch(s: BossScene, dt: number): void {
  const story = s.story
  // Its "Owie!", then Pip's line; it's beaten until a little after its own line ends.
  if (TalkRunner.speaker(story.talk) !== 'dragon') s.afterOuch = f32Add(s.afterOuch, dt)
  if (s.afterOuch >= f32(Tuning.beatenHold)) story.dragon.beaten = false
  if (!story.dragon.beaten && TalkRunner.done(story.talk)) go(s, 'breather')
}

const centreAt: Vec2 = { x: 0, y: 0 }

function pass(s: BossScene, p: Pass): void {
  const story = s.story
  // The story's far passes are measured from the view's middle.
  const w = DragonStory.viewWide(story)
  const h = DragonStory.Tuning.viewHeight
  DragonStory.spot(story, 0.5, 0, centreAt)
  FightDragon.fly(story.dragon, centreAt.x + p.from.x * w, p.from.y * h, centreAt.x + p.to.x * w, p.to.y * h, p.size, p.size * 1.1,
    p.time)
  DragonStory.play(story, 'flap', 0.3, 0.7)
}

/** It flies into full view on the right. */
function flyIn(s: BossScene): void {
  const story = s.story
  DragonStory.spot(story, Tuning.dragonSpot.x, Tuning.dragonSpot.y, at)
  FightDragon.fly(story.dragon, at.x + 0.75 * DragonStory.viewWide(story), at.y - 0.3 * DragonStory.Tuning.viewHeight, at.x, at.y,
    0.7, Tuning.dragonSize, Tuning.arrivalFor, -60)
  DragonStory.play(story, 'whoosh', 0.9, 0.7)
  go(s, 'arrival')
}

// MARK: The letters

function startWord(s: BossScene): void {
  s.letter = 0
  s.drawing = false
  SpellTrail.clear(s.trail)
  s.friendWait = f32(Tuning.friendFirst)
  DragonStory.bringHerToHerPlace(s.story)
  go(s, 'spell')
}

const fingerWorld: Vec2 = { x: 0, y: 0 }

function stepDrawing(s: BossScene, dt: number, aim: Pointer.PointerAim | null): void {
  const story = s.story
  if (SpellTrail.isLeaving(s.trail) || aim === null || !aim.pressed) {
    s.drawing = false
    return
  }
  const px = aim.x
  const py = aim.y
  if (!s.drawing) {
    s.drawing = true
    SpellTrail.begin(s.trail, px, py)
    DragonStory.play(story, 'attack', 0.5, 0.9)
  } else {
    SpellTrail.move(s.trail, px, py)
  }
  s.finger.x = px
  s.finger.y = py
  DragonStory.showWand(story, 0.4)
  // Sparks falling from her finger.
  s.glitter = f32(s.glitter + f32(f32(Tuning.glitterRate) * f32(dt)))
  DragonStory.fromScreen(story, px, py, fingerWorld)
  while (s.glitter >= 1) {
    s.glitter = f32(s.glitter - 1)
    ParticlePool.spray(story.effects.particles, fingerWorld.x + Rng.spread(s.rng, 26), fingerWorld.y + Rng.spread(s.rng, 26),
      Effects.Recipe.starTrail, 2.2, 1, glitterColors)
  }
}

const orbWorld: Vec2 = { x: 0, y: 0 }

/** The grown-up's ✓: the letter's right. (With nothing drawn it still counts: their call.) */
export function accept(s: BossScene): void {
  if (s.beat === 'finale') BossFinale.assist(s.finale)
  if (s.beat !== 'spell' || SpellTrail.isLeaving(s.trail)) return
  const story = s.story
  s.drawing = false
  s.letter += 1
  const total = word(s).length
  orbAt(s, at)
  SpellTrail.flyAway(s.trail, at.x, at.y)
  SpellOrb.set(s.orb, f32(s.letter / total))
  DragonStory.play(story, 'collect')
  DragonStory.play(story, 'magic', 0.6, 1 + 0.08 * s.letter)
  DragonStory.fromScreen(story, at.x, at.y, orbWorld)
  ParticlePool.spray(story.effects.particles, orbWorld.x, orbWorld.y, Effects.Recipe.sparkles, 1.2 + s.orb.level, 1, glitterColors)
  Sidekick.react(story.star, StarFace.StarFace.cheer, 1)
  // A quick grown-up doesn't cut her off.
  if (TalkRunner.done(story.talk)) TalkRunner.start(story.talk, BattleTalk.bossRunesGrowing, story.lastNow)
  if (s.letter >= total) go(s, 'gather')
}

/** The grown-up's ✗: not quite. It fizzles away and she tries again. */
export function reject(s: BossScene): void {
  if (s.beat !== 'spell' || SpellTrail.isLeaving(s.trail) || SpellTrail.isEmpty(s.trail)) return
  s.drawing = false
  SpellTrail.fizzle(s.trail)
  DragonStory.play(s.story, 'fizzle', 0.6)
}

// MARK: The spell

/** It explodes, just as the great bolt leaps from her wand. */
function explode(s: BossScene): void {
  const story = s.story
  s.spells += 1
  s.boltTime = 0
  s.flash = 1
  s.nextBurst = 0
  SpellOrb.spent(s.orb)
  FightDragon.hurt(story.dragon)
  DragonStory.shake(story, 46)
  DragonStory.play(story, 'boom', 1)
  DragonStory.play(story, 'zap', 1, 0.7)
  DragonStory.play(story, 'dragonHurt', 0.9, 0.8)
  DragonStory.play(story, 'roar', 0.7, 0.8)
  DragonStory.wandTip(story, at)
  ParticlePool.spray(story.effects.particles, at.x, at.y, Effects.Recipe.confettiBurst, 2)
  Sidekick.react(story.star, StarFace.StarFace.spin, 1.5, StarFace.StarFace.cheer, 2)
  go(s, 'blast')
}

const BLAST_RING = Color.rgba(220, 190, 255, 0.9)
const BLAST_GLOW = Color.rgba(255, 240, 255, 0.8)
const chestAt: Vec2 = { x: 0, y: 0 }

/** The dragon awash in it: bursts breaking all over it. */
function stepBlast(s: BossScene, dt: number): void {
  const story = s.story
  const d = story.dragon
  const reach = 0.42 * FightDragon.Tuning.width * d.size
  const until = f32(f32(Tuning.blastFor) - f32(0.6))
  if (s.beatTime >= s.nextBurst && s.beatTime < until) burst(s, reach)
  if (tickedEvery(s.beatTime, dt, 0.85) && s.beatTime < until) FightDragon.hurt(d)
  if (s.beatTime < f32(Tuning.blastFor)) return
  d.beaten = true
  s.afterOuch = 0
  TalkRunner.start(story.talk, BattleTalk.bossHurt, story.lastNow)
  go(s, 'ouch')
}

function burst(s: BossScene, reach: number): void {
  const story = s.story
  const d = story.dragon
  s.nextBurst = f32(s.beatTime + Rng.range(s.rng, 0.14, 0.28))
  FightDragon.chest(d, chestAt)
  const cx = chestAt.x + Rng.spread(s.rng, reach)
  const cy = chestAt.y + Rng.spread(s.rng, 0.6 * reach)
  const e = story.effects
  const color = WandTier.at(story.wandTier).glow
  switch (Rng.int(s.rng, 3)) {
    case 0:
      Effects.firework(e, cx, cy, Rng.range(s.rng, 1.4, 2.2))
      break
    case 1:
      Effects.earnBurst(e, cx, cy, color)
      break
    default:
      ParticlePool.ring(e.particles, cx, cy, 60, Rng.range(s.rng, 500, 900), 0.6, BLAST_RING, 0.06)
      ParticlePool.spray(e.particles, cx, cy, Effects.Recipe.sparkles, 2.2, 1, Effects.Palette.violets)
  }
  ParticlePool.glow(e.particles, cx, cy, 700, 200, 0.45, BLAST_GLOW, 0.3)
  DragonStory.play(story, 'boom', 0.45, Rng.range(s.rng, 0.85, 1.25))
  FightDragon.flashNow(d)
  DragonStory.shake(story, 8)
}

// MARK: Twinkle and Pip keep at it

function stepFriends(s: BossScene, dt: number): void {
  const story = s.story
  if (s.friendTime !== null) {
    const now = f32Add(s.friendTime, dt)
    DragonStory.stepFriendAttack(story, now)
    if (now >= f32(DragonStory.Tuning.friendTurnFor)) {
      s.friendTime = null
      story.friendAttacking = false
    } else {
      s.friendTime = now
    }
    return
  }
  if (s.beat !== 'spell' && s.beat !== 'breather') return
  s.friendWait = f32Sub(s.friendWait, dt)
  if (s.friendWait > 0) return
  s.friendWait = f32(Tuning.friendEvery)
  s.friendTime = 0
  story.friendAttacking = true
  DragonStory.startFriendAttack(story, s.friendNext)
  s.friendNext = !s.friendNext
}

// MARK: The grown-up's screen

/** The small word, the ✗ beside the ✓, and the captions. */
function syncHud(s: BossScene): void {
  const hud = DragonStory.hud(s.story)
  if (hud === null) return
  const w = s.beat === 'spell' ? word(s) : null
  if (hud.spellWord !== w) hud.spellWord = w
  if (hud.spellLetter !== s.letter) hud.spellLetter = s.letter
  let who: string | null = null
  let words: string | null = null
  const line = TalkRunner.line(s.story.talk)
  if (TalkRunner.speaker(s.story.talk) !== null && line !== null && !s.recorded.has(line.file)) {
    who = CastleTalk.displayName(line.speaker)
    words = line.words
  }
  if (hud.caption !== words) hud.caption = words
  if (hud.captionWho !== who) hud.captionWho = who
}

// MARK: Tests and the autopilot

/** Skips to the fight (the spelling of the first word). */
export function skipToTheSpells(s: BossScene): void {
  const story = s.story
  TalkRunner.skipAll(story.talk)
  DragonStory.friendsCheer(story, false)
  s.gloom = 1
  DragonStory.spot(story, Tuning.dragonSpot.x, Tuning.dragonSpot.y, at)
  FightDragon.put(story.dragon, at.x, at.y, Tuning.dragonSize)
  startWord(s)
}

/** Skips every spell to the finale (Rhonoa coming; `?level=dragonBoss&ending`, tests). */
export function skipToTheFinale(s: BossScene): void {
  const story = s.story
  TalkRunner.skipAll(story.talk)
  DragonStory.friendsCheer(story, false)
  s.gloom = 1
  s.spells = wordCount(s)
  DragonStory.spot(story, Tuning.dragonSpot.x, Tuning.dragonSpot.y, at)
  FightDragon.put(story.dragon, at.x, at.y, Tuning.dragonSize)
  BossFinale.begin(s.finale)
  go(s, 'finale')
}

// MARK: Drawing

const GLOOM = Color.rgb(34, 22, 78)

/** The dark coming over the sky (behind the cast). Frame path. */
export function drawGloom(s: BossScene, r: Quads.Quads, view: Camera.CameraView): void {
  if (!(s.gloom > 0.01)) return
  Quads.shape(r, Shape.box, view.x, view.y, view.width * 1.1, view.height * 1.1, GLOOM, 0.62 * s.gloom)
}

/** Everything of the spell, over the whole picture (screen view). Frame path. */
export function drawScreen(s: BossScene, r: Quads.Quads): void {
  if (!active(s) && s.beat !== 'done') return
  const b = s.beat
  const orbVisible = b === 'spell' || b === 'gather' || b === 'charge' || b === 'storm' || b === 'blast' || b === 'ouch' ||
    b === 'breather'
  if (b === 'storm') SpellMagic.drawRuneStorm(r, s.art, s.orb.at.x, s.orb.at.y, sat(s.beatTime / Tuning.stormFor), s.time)
  if (orbVisible && s.hasThreadEnd) SpellMagic.drawSpellThread(r, s.threadEnd.x, s.threadEnd.y, s.orb.at.x, s.orb.at.y, s.time)
  if (orbVisible) SpellOrb.draw(s.orb, r, s.art, 1)
  SpellTrail.draw(s.trail, r, TRAIL_TINT)
  if (b === 'spell' && s.drawing) drawBeam(s, r)
  if (b === 'gather' || b === 'charge' || b === 'storm') drawReach(s, r)
  if (b === 'blast') drawAwash(s, r)
  if (s.boltTime !== null) drawBolt(s, r, s.boltTime)
  if (s.flash > f32(0.01)) Quads.shape(r, Shape.box, 0, 0, Quads.screenWidth(r) + 40, 1120, Color.WHITE, 0.95 * s.flash)
  BossFinale.draw(s.finale, r)
}

const screenTip: Vec2 = { x: 0, y: 0 }

/** Her wand's tip on the screen, into `screenTip`. */
function tipOnScreen(s: BossScene): void {
  DragonStory.wandTip(s.story, at)
  DragonStory.toScreen(s.story, at.x, at.y, screenTip)
}

/** The magic from her wand to her finger. */
function drawBeam(s: BossScene, r: Quads.Quads): void {
  tipOnScreen(s)
  const tick = Math.trunc(f32(s.time / f32(0.05)))
  const color = WandTier.at(s.story.wandTier).glow
  SpellMagic.drawLightning(r, screenTip.x, screenTip.y, s.finger.x, s.finger.y, Tuning.beamGlow, Tuning.beamCore, 34, 9,
    Math.imul(tick, 7) + 3, color)
  // Lights flowing along it.
  const dx = s.finger.x - screenTip.x
  const dy = s.finger.y - screenTip.y
  for (let k = 0; k < 8; k++) {
    const u = fract(1.4 * s.time + k / 8)
    const size = 26 + 16 * Math.sin(6 * s.time + k)
    Quads.shape(r, Shape.sparkle, screenTip.x + dx * u, screenTip.y + dy * u + 14 * Math.sin(9 * s.time + k), size, size, Color.WHITE,
      0.95, Blend.additive, 0, 3 * s.time)
  }
  // Her fingertip, shining.
  Quads.shape(r, Shape.glow, s.finger.x, s.finger.y, 170, 170, color, 0.8, Blend.additive, 0.3)
  Quads.shape(r, Shape.sparkle, s.finger.x, s.finger.y, 120, 120, Color.WHITE, 1, Blend.additive, 0, 2 * s.time)
  Quads.shape(r, Shape.glow, screenTip.x, screenTip.y, 130, 130, color, 0.75, Blend.additive, 0.3)
}

/** Her wand reaching for the orb as it gathers. */
function drawReach(s: BossScene, r: Quads.Quads): void {
  tipOnScreen(s)
  const tick = Math.trunc(f32(s.time / f32(0.05)))
  const k = s.beat === 'gather' ? 0.5 : 1
  SpellMagic.drawLightning(r, screenTip.x, screenTip.y, s.orb.at.x, s.orb.at.y, 34 + 30 * k, 3 + 3 * k, 70, 12,
    Math.imul(tick, 11) + 9, WandTier.at(s.story.wandTier).glow, 0.5 + 0.5 * k)
}

const BOLT_HAZE = Color.rgb(190, 150, 255)
const BOLT = Color.rgb(190, 140, 255)
const boltTo: Vec2 = { x: 0, y: 0 }

/** The great bolt from her wand to the dragon. */
function drawBolt(s: BossScene, r: Quads.Quads, t: number): void {
  const fade = 1 - smoothstep(0.5, 1, t / Tuning.boltFor)
  tipOnScreen(s)
  FightDragon.chest(s.story.dragon, chestAt)
  DragonStory.toScreen(s.story, chestAt.x, chestAt.y, boltTo)
  const tick = Math.trunc(f32(t / f32(0.05)))
  const art = s.art
  if (art !== null && art.bolts.length > 0) {
    const f = art.bolts[tick % art.bolts.length]
    const dx = boltTo.x - screenTip.x
    const dy = boltTo.y - screenTip.y
    const len = Math.sqrt(dx * dx + dy * dy)
    const mx = (screenTip.x + boltTo.x) * 0.5
    const my = (screenTip.y + boltTo.y) * 0.5
    const rot = Math.atan2(dy, dx)
    Quads.shape(r, Shape.glow, mx, my, len * 1.2, 1.8 * Tuning.boltGlow, BOLT_HAZE, 0.6 * fade, Blend.additive, 0.3, rot)
    Quads.image(r, art.texture, mx, my, len, (len * f.h) / f.w, f.u0, f.v0, f.u1, f.v1, Color.WHITE, fade, Blend.alpha, rot)
    return
  }
  for (let i = 0; i < 3; i++) {
    const main = i === 0
    SpellMagic.drawLightning(r, screenTip.x, screenTip.y, boltTo.x, boltTo.y, main ? Tuning.boltGlow : 90, main ? Tuning.boltCore : 10,
      main ? 130 : 260, main ? 12 : 9, Math.imul(tick, 19) + Math.imul(i, 101), BOLT, fade)
  }
}

const AWASH = Color.rgb(205, 170, 255)
const AWASH_RUNE = Color.rgb(235, 220, 255)
const AWASH_BOLT = Color.rgb(190, 150, 255)
const awashRng = Rng.create(0)
const awashAt: Vec2 = { x: 0, y: 0 }

/** Over the dragon as the spell bursts: rays and rings of runes turning round it, lightning all
 *  over it, a painted burst when there is one. */
function drawAwash(s: BossScene, r: Quads.Quads): void {
  const u = sat(s.beatTime / Tuning.blastFor)
  const fade = 1 - smoothstep(0.65, 1, u)
  if (!(fade > 0.01)) return
  const d = s.story.dragon
  FightDragon.chest(d, chestAt)
  DragonStory.toScreen(s.story, chestAt.x, chestAt.y, awashAt)
  const cx = awashAt.x
  const cy = awashAt.y
  const k = 1080 / DragonStory.Tuning.viewHeight
  const reach = 0.5 * FightDragon.Tuning.width * d.size * k
  Quads.shape(r, Shape.glow, cx, cy, 3 * reach, 2.4 * reach, AWASH, 0.8 * fade, Blend.additive, 0.1)
  const art = s.art
  if (art !== null && art.bursts.length > 0) {
    const n = art.bursts.length
    const f = art.bursts[Math.min(n - 1, Math.trunc(f32(f32(u * 3) * n)) % n)]
    CloudsArt.atlasPart(r, art.texture, f, cx, cy, 2.6 * reach, null, s.time, Color.WHITE, fade)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 1.2 * s.time
    const len = 1.5 * reach
    Quads.shape(r, Shape.beam, cx + (Math.cos(a) * len) / 2, cy + (Math.sin(a) * len) / 2, len, 150, Color.WHITE, 0.5 * fade,
      Blend.additive, 0.5, a)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - 1.6 * s.time
    RuneGlyphs.draw(r, art, i * 2, cx + Math.cos(a) * reach, cy + Math.sin(a) * 0.72 * reach, 70, a + Math.PI / 2, AWASH_RUNE, fade)
  }
  const tick = Math.trunc(f32(s.time / f32(0.06)))
  for (let i = 0; i < 7; i++) {
    Rng.seed(awashRng, Math.imul(tick, 37) + Math.imul(i, 149))
    const toX = cx + Rng.spread(awashRng, reach)
    const toY = cy + Rng.spread(awashRng, 0.75 * reach)
    SpellMagic.drawLightning(r, cx, cy, toX, toY, 44, 5, 55, 5, tick + i, AWASH_BOLT, fade)
  }
}
