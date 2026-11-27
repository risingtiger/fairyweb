// Port of FairyWings/App/DragonsAutopilot.swift
import { clamp, f32, f32Add, f32Sub, TAU } from '../engine/core/math'
import type { Vec2 } from '../engine/core/math'
import * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import * as BossScene from '../game/battle/bossScene'
import * as DragonStory from '../game/battle/dragonStory'
import * as FightDragon from '../game/battle/fightDragon'
import * as GemSky from '../game/battle/gemSky'
import * as Controls from '../game/config/controls'
import * as Game from '../game/game'
import * as Story from '../game/quest/story'
import type * as StoryAutopilot from './storyAutopilot'

/**
 * Plays Level 4's dragon fights by itself (`?level=dragons&autopilot`, or on from the castle), so
 * they can be watched and screenshotted: it steers her with the stick and presses the wand like a
 * child would. In the fight she slips up or down out of the fire's line while the dragon breathes
 * in, and on her turn flies into reach and zaps; it skips the talking, flies her up to the gems and
 * catches them with the hand button, lets the reading show a moment and then skips it (as the
 * grown-ups' button does), flies once to a wrong thing and then to the right one. In the final
 * dragon it draws each letter as a little circle, the grown-up saying no to the very first and yes
 * to the rest.
 *
 * It prints a `[beat] <name>` line at each story beat; with `beatPause` the game holds still a
 * moment there so a screenshot catches it.
 *
 * NOTE: it departs from the HEAD Swift on purpose in the finale (the reference capture's patch 2,
 * docs/reference/ios/README.md "Build notes"): each finale stage is a beat (`finale-<stage>`), and
 * after one miss the grown-up presses ✓ during the count, so the strike on three is made. HEAD's
 * script never strikes, and the count and the miss repeat for ever.
 */
export type DragonsAutopilot = {
  // Private state: nothing here is read from outside.
  beatPause: boolean
  pauseLeft: number
  beats: Set<string>
  wrongTried: boolean
  zapClock: number
  /** Where she's darting to out of the fire's way (this breath), while `dodging`. */
  dodging: boolean
  readonly dodgeTo: Vec2
  /** The letter being drawn, seconds; the grown-up has said no once. */
  letterClock: number
  said: boolean
  record: StoryAutopilot.LevelAutopilot | null
}

/** Tunables. */
export const Tuning = {
  /** How long the game holds still at a beat with `beatPause`, seconds. */
  beatHold: 1.4,
  /** The stick is pushed fully when she's this far from where she's going (less nearer). */
  fullStick: 220,
  /** She's out of the fire's way this far from its line. */
  clear: 520,
  /** The reading shows this long before it's skipped, seconds. */
  readFor: 3,
  /** Her turn: she zaps no sooner than this, seconds. */
  zapAfter: 2,
  /** A letter of the final dragon's spell: its wait before starting, how long drawing takes, and
   *  the grown-up looking at it. */
  drawDelay: 0.8,
  drawFor: 1.3,
  judgeAfter: 0.9,
} as const

/** The numbered beats' names, made once (a frame builds no strings). */
const MOST = 12
const numbered = (prefix: string): string[] => Array.from({ length: MOST }, (_, i) => `${prefix}${i}`)
const knockedOut = numbered('knockedOut')
const gemsBeat = numbered('gems')
const readingBeat = numbered('reading')
const choosingBeat = numbered('choosing')
const newWandBeat = numbered('newWand')
const nextDragonBeat = numbered('nextDragon')
/** The boss's beats' names, made on first use (modules never read one another at load). */
const bossBeat = new Map<string, string>()
const bossNumbered = new Map<string, string[]>()
const finaleBeat = new Map<string, string>()

function bossBeatName(b: BossScene.Beat, spells: number): string {
  if (b === 'spell' || b === 'blast') {
    let list = bossNumbered.get(b) ?? null
    if (list === null) {
      list = numbered(`boss-${b}`)
      bossNumbered.set(b, list)
    }
    return list[spells + 1]
  }
  let name = bossBeat.get(b) ?? null
  if (name === null) {
    name = `boss-${b}`
    bossBeat.set(b, name)
  }
  return name
}

/** Swift `init(beatPause:)`: logs `[autopilot] on (the dragon fights)…`. Load time. */
export function create(beatPause: boolean): DragonsAutopilot {
  console.log(`[autopilot] on (the dragon fights)${beatPause ? ' (pausing at beats)' : ''}`)
  return {
    beatPause, pauseLeft: 0, beats: new Set(), wrongTried: false, zapClock: 0, dodging: false, dodgeTo: { x: 0, y: 0 },
    letterClock: 0, said: false, record: null,
  }
}

/** The beats seen so far (each printed once as `[beat] <name>`). */
export function beatsSeen(p: DragonsAutopilot): ReadonlySet<string> {
  return p.beats
}

/** The script has played to its end (the `done` beat). */
export function finished(p: DragonsAutopilot): boolean {
  return p.beats.has('done')
}

/** True while the game should hold still (a beat pause); counts it down. */
export function holding(p: DragonsAutopilot, dt: number): boolean {
  if (!(p.pauseLeft > 0)) return false
  p.pauseLeft = f32Sub(p.pauseLeft, dt)
  return true
}

function beat(p: DragonsAutopilot, name: string, game: Game.Game): void {
  if (p.beats.has(name)) return
  p.beats.add(name)
  console.log(`[beat] ${name} t=${game.time.toFixed(2)} phase=${Story.phaseName(game.story)}`)
  if (p.beatPause) p.pauseLeft = f32(Tuning.beatHold)
}

const goal: Vec2 = { x: 0, y: 0 }
const at: Vec2 = { x: 0, y: 0 }
const chest: Vec2 = { x: 0, y: 0 }

/** One step: holds this step's actions on `input` (source `script`) and fills `out` with the
 *  reading finger, returning true; false (`out` untouched): the finger is up. Frame path. */
export function drive(
  p: DragonsAutopilot, game: Game.Game, input: InputState.InputState, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  const story = DragonStory.fromStory(game.story)
  if (story === null) return false
  const herX = game.player.x
  const herY = game.player.y
  let hasGoal = false
  p.zapClock = f32Add(p.zapClock, dt)
  if (DragonStory.talking(story) && story.phase !== 'boss') DragonStory.skipTalk(story)
  const k = story.cycle + 1
  switch (story.phase) {
    case 'windup': case 'breath': {
      beat(p, 'firstBreath', game)
      // Its aim follows her while it breathes in, so just as it stops following she darts
      // well up (or down, low in the sky) out of the line; a friend's breath she sits out.
      const lockAt = f32(f32(f32(DragonStory.Tuning.windupForHer) * f32(DragonStory.Tuning.aimFollows)) - f32(0.15))
      if (story.target === 'crystal' && (story.phase === 'breath' || story.phaseTime > lockAt)) {
        if (!p.dodging) {
          p.dodging = true
          p.dodgeTo.x = herX
          p.dodgeTo.y = herY + (herY > 100 ? -Tuning.clear - 150 : Tuning.clear + 150)
        }
        goal.x = p.dodgeTo.x
        goal.y = p.dodgeTo.y
        hasGoal = true
      }
      break
    }
    case 'herTurn':
      beat(p, 'herTurn', game)
      p.dodging = false
      if (!story.zapped) {
        FightDragon.chest(story.dragon, chest)
        DragonStory.feet(story, chest.x - 0.42 * FightDragon.Tuning.width * story.dragon.size, chest.y + 40, goal)
        hasGoal = true
        // A moment to take it in (the turn's sparkles), then zap.
        if (DragonStory.inReach(story) && p.zapClock > f32(0.6) && story.phaseTime > f32(Tuning.zapAfter)) {
          p.zapClock = 0
          InputState.set(input, Controls.Action.attack, true, InputState.InputSource.script, 1, now)
        }
      }
      break
    case 'defeat':
      beat(p, knockedOut[k], game)
      break
    case 'gems':
      beat(p, gemsBeat[k], game)
      hasGoal = toGem(p, game, story, input, now)
      break
    case 'read': case 'fill':
      beat(p, readingBeat[k], game)
      if (story.phaseTime > f32(Tuning.readFor) && DragonStory.canSkipReading(story)) DragonStory.skipReading(story)
      break
    case 'choose':
      beat(p, choosingBeat[k], game)
      hasGoal = toChoice(p, story)
      break
    case 'wand':
      beat(p, newWandBeat[k], game)
      p.wrongTried = false
      break
    case 'approach':
      beat(p, nextDragonBeat[k + 1], game)
      break
    case 'boss':
      beat(p, 'boss', game)
      return driveBoss(p, story, game, dt, now, out)
    case 'end':
      beat(p, 'done', game)
      break
    default:
      break
  }
  if (story.wrongChoices > 0) p.wrongTried = true
  if (story.phase === 'cooldown' || story.phase === 'friendTurn') p.dodging = false
  steer(hasGoal, goal.x - herX, goal.y - herY, input, now)
  if (p.zapClock > f32(0.05)) {
    InputState.set(input, Controls.Action.attack, false, InputState.InputSource.script, 1, now)
    InputState.set(input, Controls.Action.capture, false, InputState.InputSource.script, 1, now)
  }
  return false
}

/** Flies her to the first gem waiting ahead and catches it once it's close. True: `goal` is set. */
function toGem(
  p: DragonsAutopilot, game: Game.Game, story: DragonStory.DragonStory, input: InputState.InputState, now: number,
): boolean {
  const v = Game.view(game, view)
  let best: GemSky.Gem | null = null
  for (const g of story.gems.gems) {
    if (g.drifting || !(g.x > v.x - v.width / 2 + 200)) continue
    if (best === null || g.x < best.x) best = g
  }
  if (best === null) return false
  GemSky.at(story.gems, best, at)
  DragonStory.feet(story, at.x, at.y, goal)
  DragonStory.herChest(story, chest)
  const dx = chest.x - at.x
  const dy = chest.y - at.y
  if (Math.sqrt(dx * dx + dy * dy) < 0.6 * DragonStory.Tuning.grabReach && p.zapClock > f32(0.3)) {
    p.zapClock = 0
    InputState.set(input, Controls.Action.capture, true, InputState.InputSource.script, 1, now)
  }
  return true
}

const view = { x: 0, y: 0, width: 0, height: 0 }

/** Flies her to a wrong thing first, then the right one. True: `goal` is set. */
function toChoice(p: DragonsAutopilot, story: DragonStory.DragonStory): boolean {
  const pick = story.choices.findIndex((c) => (p.wrongTried ? c.right : !c.right && c.away < 0))
  if (!DragonStory.herFree(story) || !(story.phaseTime > f32(3)) || pick < 0) return false
  DragonStory.choiceMiddle(story, pick, at)
  DragonStory.feet(story, at.x, at.y, goal)
  if (!story.choices[pick].right && story.wrongChoices > 0) p.wrongTried = true
  return true
}

/** The final dragon: it lets the talk play (the captions), then draws each letter as a little
 *  circle where a child might, the grown-up saying no to the very first and yes to the rest. */
function driveBoss(
  p: DragonsAutopilot, story: DragonStory.DragonStory, game: Game.Game, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  const boss = DragonStory.boss(story)
  beat(p, bossBeatName(boss.beat, boss.spells), game)
  if (boss.beat === 'finale') driveFinale(p, story, boss, game)
  if (!BossScene.spelling(boss)) {
    p.letterClock = 0
    return false
  }
  p.letterClock = f32Add(p.letterClock, dt)
  const u = f32(p.letterClock - f32(Tuning.drawDelay))
  const judged = f32(f32(Tuning.drawFor) + f32(Tuning.judgeAfter))
  if (u < 0 || u > judged) {
    if (u > judged) {
      p.letterClock = 0
      if (p.said) {
        DragonStory.grownUpOk(story)
      } else {
        p.said = true
        DragonStory.grownUpNo(story)
      }
    }
    return false
  }
  if (!(u <= f32(Tuning.drawFor))) return false
  const a = (u / Tuning.drawFor) * TAU
  const x = 80 * Math.cos(a) + 150 * (boss.letter % 3) - 150
  const y = 220 * Math.sin(a) - 40
  out.x = x
  out.y = y
  out.pressX = x
  out.pressY = y
  out.pressed = true
  out.pressedAt = now
  return true
}

/** NOTE: not in HEAD's script (the reference capture's patch 2): each finale stage is a beat, and
 *  after one miss the grown-up presses ✓ during the count, so her strike on three counts. */
function driveFinale(p: DragonsAutopilot, story: DragonStory.DragonStory, boss: BossScene.BossScene, game: Game.Game): void {
  const f = boss.finale
  let name = finaleBeat.get(f.stage) ?? null
  if (name === null) {
    name = `finale-${f.stage}`
    finaleBeat.set(f.stage, name)
  }
  beat(p, name, game)
  if (f.stage === 'count' && f.misses >= 1 && !f.assisted) DragonStory.grownUpOk(story)
}

/** Pushes the stick toward (dx, dy) (`has` false: lets go). */
function steer(has: boolean, dx: number, dy: number, input: InputState.InputState, now: number): void {
  const x = has ? clamp(dx / Tuning.fullStick, -1, 1) : 0
  const y = has ? clamp(dy / Tuning.fullStick, -1, 1) : 0
  const S = InputState.InputSource.script
  InputState.set(input, Controls.Action.right, x > 0.05, S, Math.max(0, x), now)
  InputState.set(input, Controls.Action.left, x < -0.05, S, Math.max(0, -x), now)
  InputState.set(input, Controls.Action.down, y > 0.05, S, Math.max(0, y), now)
  InputState.set(input, Controls.Action.forward, y < -0.05, S, Math.max(0, -y), now)
}

/** This autopilot as a `LevelAutopilot` (Swift's protocol conformance). Load time: it makes closures. */
export function levelAutopilot(p: DragonsAutopilot): StoryAutopilot.LevelAutopilot {
  if (p.record !== null) return p.record
  p.record = {
    holding: (dt) => holding(p, dt),
    drive: (game, input, dt, now, out) => drive(p, game, input, dt, now, out),
    beatsSeen: () => beatsSeen(p),
    finished: () => finished(p),
  }
  return p.record
}
