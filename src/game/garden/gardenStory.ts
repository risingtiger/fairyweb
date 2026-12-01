// Level 5 (The Castle Gardens): story coordinator.
// Opens fading in from Level 4's whiteout on the sunlit castle garden lawn with Twinkle, Pip,
// Crystal, and Rhonoa. After the opening dialogue, Crystal walks, hops, and flies up on floating
// garden platforms to find glowing enchanted carrot patches. Each patch triggers a random reading
// challenge from the full phrase pool (including the 10 new 2nd-grade phrases); reading it pops
// sparkling carrots into her picnic basket! Returning to Rhonoa once she has enough carrots (or
// after finding them all) triggers the Unicorn Rainbow Thank-You Show finale.
import * as Bundle from '../../engine/core/bundle'
import { f32, f32Add, sat } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Npc from '../actors/npc'
import * as Player from '../actors/player'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import * as Assets from '../assets'
import * as BattleArt from '../battle/battleArt'
import * as PipWings from '../climb/pipWings'
import * as ReadingCast from '../climbReading/readingCast'
import * as CastleArt from '../clouds/castleArt'
import * as CastleTalk from '../clouds/castleTalk'
import * as CloudsArt from '../clouds/cloudsArt'
import * as TalkRunner from '../clouds/talkRunner'
import * as TwinkleFairy from '../clouds/twinkleFairy'
import type * as AudioMix from '../config/audioMix'
import * as PhonicsSettings from '../config/phonicsSettings'
import * as Effects from '../fx/effects'
import * as StarOrbs from '../fx/starOrbs'
import * as Game from '../game'
import * as PhrasePool from '../pool/phrasePool'
import * as Phrases from '../pool/phrases'
import * as PhraseSettings from '../pool/phraseSettings'
import * as Story from '../quest/story'
import * as ReadingTurn from '../reading/readingTurn'
import * as GardenArt from './gardenArt'
import * as GardenBackdrop from './gardenBackdrop'
import * as GardenCamera from './gardenCamera'
import * as GardenCourse from './gardenCourse'
import * as GardenFinale from './gardenFinale'
import * as GardenRhonoa from './gardenRhonoa'
import * as GardenTalk from './gardenTalk'

export type Phase = 'fadeIn' | 'intro' | 'explore' | 'read' | 'harvest' | 'banter' | 'finale' | 'done'

export const allPhases: readonly Phase[] = [
  'fadeIn', 'intro', 'explore', 'read', 'harvest', 'banter', 'finale', 'done',
]

export const phaseNames: readonly string[] = allPhases

export const Tuning = {
  /** Fade-in duration from Level 4's whiteout, seconds. */
  fadeInFor: 1.5,
  /** Opening & finale courtyard ground positions (world x, ground y = 0; generous spacing so Pip is never hidden behind Crystal's rainbow wings). */
  twinkleX: -340,
  pipX: -120,
  crystalX: 190,
  rhonoaX: 610,
  /** Camera center during intro and finale to frame all four friends symmetrically on the lawn. */
  courtyardCamX: 160,
  courtyardCamY: -335,
  /** Pause after carrots burst out of a patch before resuming explore/banter, seconds. */
  harvestHold: 1.05,
  /** Pip's emerald wings flap gently while standing. */
  pipWingsRest: 0.28,
  /** Reading mode default for Level 5 (honors the grown-up's override in PhonicsSettings). */
  defaultReadingMode: 'wholeSentence' as PhonicsSettings.ReadingMode,
} as const

export type GardenStory = {
  readonly player: Player.Player
  readonly elf: Npc.Npc
  readonly star: Sidekick.Sidekick
  readonly effects: Effects.Effects
  readonly sound: Game.Game['sound']
  readonly voice: TalkRunner.TalkRunner['voice']
  readonly art: GardenArt.GardenArt
  readonly backdrop: GardenBackdrop.GardenBackdrop
  readonly course: GardenCourse.GardenCourse
  readonly twinkle: TwinkleFairy.TwinkleFairy
  readonly rhonoa: GardenRhonoa.GardenRhonoa
  readonly pipWings: PipWings.PipWings
  readonly talk: TalkRunner.TalkRunner
  readonly reading: ReadingTurn.ReadingTurn
  readonly finale: GardenFinale.GardenFinale
  /** Recorded audio files already present (lines missing their MP3 also display a caption). */
  readonly recorded: ReadonlySet<string>
  // State (read by tests and autopilot)
  phase: Phase
  phaseTime: number
  clock: number
  whiteout: number
  carrots: number
  harvestedCount: number
  activePatch: GardenCourse.CarrotPatch | null
  // Milestone banter flags
  saidFirst: boolean
  saidHigh: boolean
  saidEnough: boolean
  saidGolden: boolean
  saidAll: boolean
  // Private
  game: Game.Game | null
  events: Story.StoryEvents | null
  lastNow: number
  readonly usedPhrases: Set<string>
  readonly fallbackPool: PhraseSettings.PhraseSettings
  readonly finaleCallbacks: GardenFinale.GardenFinaleCallbacks
  storyRecord: Story.Story | null
}

const phaseIndexes: ReadonlyMap<Phase, number> = new Map(allPhases.map((p, i) => [p, i]))
const stories = new WeakMap<Story.Story, GardenStory>()

export function create(setup: Story.StorySetup): GardenStory {
  const assets = setup.assets
  const art = GardenArt.create(assets)
  const backdrop = GardenBackdrop.create(art.scenes)
  const course = GardenCourse.create()
  const twinkle = TwinkleFairy.create(
    Assets.sheet(assets, CastleArt.twinkle),
    Assets.sheet(assets, CastleArt.twinkleWings),
  )
  const rhonoa = GardenRhonoa.create(
    Assets.sheet(assets, BattleArt.rhonoa),
    Assets.sheet(assets, GardenArt.rhonoaEat),
    Tuning.rhonoaX, 0, -1,
  )
  const pipWings = PipWings.create(Assets.sheet(assets, CloudsArt.emerald))
  const talk = TalkRunner.create(setup.voice)
  const cast = ReadingCast.create(setup.player, setup.star, setup.effects, setup.sound)
  const reading = ReadingTurn.create(cast, StarOrbs.create())
  reading.dissolves = true
  reading.levelMode = Tuning.defaultReadingMode
  const finale = GardenFinale.create()

  const recorded = new Set<string>()
  for (const line of GardenTalk.all) {
    if (Bundle.hasAudio(`voice/${line.file}`)) recorded.add(line.file)
  }

  const g: GardenStory = {
    player: setup.player, elf: setup.elf, star: setup.star, effects: setup.effects,
    sound: setup.sound, voice: setup.voice,
    art, backdrop, course, twinkle, rhonoa, pipWings, talk, reading, finale, recorded,
    phase: 'fadeIn', phaseTime: 0, clock: 0, whiteout: 1, carrots: 0, harvestedCount: 0,
    activePatch: null,
    saidFirst: false, saidHigh: false, saidEnough: false, saidGolden: false, saidAll: false,
    game: null, events: null, lastNow: 0, usedPhrases: new Set(),
    fallbackPool: PhraseSettings.create(false, 505),
    finaleCallbacks: {
      playSound: (name, volume = 1, rate = 1) => play(g, name, volume, rate),
      startTalk: (which) => startFinaleTalk(g, which),
      talkDone: () => TalkRunner.done(g.talk),
    },
    storyRecord: null,
  }
  return g
}

export function story(g: GardenStory): Story.Story {
  if (g.storyRecord !== null) return g.storyRecord
  const s = Story.withDefaults({
    start: (game) => start(g, game),
    makeCamera: (level) => GardenCamera.levelCamera(GardenCamera.create(level.playerStart.x, level.restY, level.cameraTopLimit)),
    update: (dt, now, view, aim, input) => update(g, dt, now, view, aim, input),
    starSwirl: () => g.reading.starOrbs,
    beforePlayer: (dt) => beforePlayer(g, dt),
    cameraTarget: (base, out) => cameraTarget(g, base, out),
    drawBackdrop: (r, view, _alpha) => drawBackdrop(g, r, view),
    drawWorld: (r, _view, alpha) => drawWorld(g, r, alpha),
    drawFront: (r, _view, alpha) => drawFront(g, r, alpha),
    drawScreen: (r, alpha) => drawScreen(g, r, alpha),
    phaseNames: () => phaseNames,
    phaseIndex: () => phaseIndex(g),
    phaseTime: () => g.phaseTime,
    talking: () => talking(g),
    skipTalk: () => skipTalk(g),
    grownUpOk: () => grownUpOk(g),
    canSkipReading: () => g.phase === 'read',
    skipReading: () => skipReading(g),
    confirmReading: (what) => ReadingTurn.confirm(g.reading, what),
    readingMode: () => Tuning.defaultReadingMode,
    whiteout: () => g.whiteout,
    attacked: () => onInteract(g),
    captured: () => onInteract(g),
  })
  g.storyRecord = s
  stories.set(s, g)
  return s
}

export function fromStory(s: Story.Story): GardenStory | null {
  return stories.get(s) ?? null
}

export function phaseIndex(g: GardenStory): number {
  return phaseIndexes.get(g.phase) ?? 0
}

export function talking(g: GardenStory): boolean {
  return !TalkRunner.done(g.talk)
}

export function readyForFinale(g: GardenStory): boolean {
  return g.carrots >= GardenCourse.Tuning.minCarrots
}

/** Shortcut for `?level=garden&ending` and tests: jumps right to Rhonoa's rainbow thank-you finale! */
export function skipToFinale(g: GardenStory): void {
  TalkRunner.skipAll(g.talk)
  g.whiteout = 0
  if (g.carrots < GardenCourse.Tuning.minCarrots) g.carrots = 12
  beginFinale(g)
}

// MARK: Story lifecycle

export function start(g: GardenStory, game: Game.Game): void {
  g.game = game
  g.events = Game.storyEvents(game)
  g.events.storyStars(0, 0)
  GardenCourse.attachTerrain(g.course, game.terrain)

  // Place all four friends on the ground in the castle garden courtyard!
  g.player.x = Tuning.crystalX
  g.player.y = 0
  g.player.facing = 1
  g.elf.x = Tuning.pipX
  g.elf.y = 0
  g.elf.facing = 1
  TwinkleFairy.put(g.twinkle, Tuning.twinkleX, 0, 1)
  g.rhonoa.x = Tuning.rhonoaX
  g.rhonoa.y = 0
  g.rhonoa.facing = -1

  // Pip wears his emerald wings from Level 3!
  PipWings.fasten(g.pipWings)
  g.pipWings.excitement = Tuning.pipWingsRest

  // Wire ReadingTurn into HUD phonics settings & star row.
  ReadingTurn.setSettings(g.reading, game.hud?.phonics ?? null)
  g.reading.events = {
    readingStars: (count, goal) => g.events?.storyStars(count, goal),
    readingSentence: (id, locked) => g.events?.storySentence(id, locked),
    readingFinished: () => {},
  }
  g.whiteout = 1
  enter(g, 'fadeIn')
}

export function beforePlayer(g: GardenStory, dt: number): void {
  GardenBackdrop.update(g.backdrop, dt)
  GardenCourse.stepPlatforms(g.course, dt)
}

export function cameraTarget(g: GardenStory, base: Camera.CameraTarget, out: Camera.CameraTarget): Camera.CameraTarget {
  out.x = base.x
  out.y = base.y
  out.vx = base.vx
  out.facing = base.facing
  out.frozen = base.frozen
  out.flying = base.flying
  out.ceremonyY = base.ceremonyY
  if (g.phase === 'fadeIn' || g.phase === 'intro' || g.phase === 'finale' || g.phase === 'done') {
    out.x = Tuning.courtyardCamX
    out.y = 0
    out.vx = 0
    out.facing = 1
    out.frozen = false
    out.flying = false
  } else if (g.phase === 'read') {
    out.frozen = true
  }
  return out
}

const readingView: Story.QuestView = Story.createQuestView(0, 0, 1440, 1080)

export function update(
  g: GardenStory, dt: number, now: number, view: Story.QuestView, aim: Pointer.PointerAim | null,
  input: InputState.InputState | null,
): void {
  g.lastNow = now
  g.clock = f32Add(g.clock, dt)
  g.phaseTime = f32Add(g.phaseTime, dt)
  Story.setQuestView(readingView, view.x, view.y, view.width, view.height)

  TalkRunner.update(g.talk, dt, now)
  GardenCourse.update(g.course, dt, g.player.x, g.player.y)
  TwinkleFairy.update(g.twinkle, dt)
  GardenRhonoa.update(g.rhonoa, dt)
  PipWings.update(g.pipWings, dt, g.player, g.star)
  ReadingTurn.update(g.reading, dt, now, readingView, g.phase === 'read' ? aim : null, g.phase === 'read' ? input : null)

  // Character mouths & orientations follow whoever is speaking!
  const who = TalkRunner.speaker(g.talk)
  g.twinkle.talking = who === 'twinkle' || who === 'everyone'
  g.rhonoa.talking = who === 'rhonoa' || who === 'everyone'
  Npc.talk(g.elf, who === 'pip' || who === 'everyone')
  Npc.lookAt(g.elf, g.phase === 'explore' ? g.player.x : g.rhonoa.x)
  g.twinkle.facing = g.player.x >= g.twinkle.x ? 1 : -1

  // Sync speech captions to HUD (shown while a line's MP3 recording isn't on disk yet).
  syncCaption(g)

  // Hold Crystal still during cutscenes, reading, and finale; free roam in `explore`!
  g.player.still = g.phase !== 'explore'

  switch (g.phase) {
    case 'fadeIn':
      g.whiteout = 1 - sat(g.phaseTime / Tuning.fadeInFor)
      if (g.phaseTime >= f32(Tuning.fadeInFor)) {
        g.whiteout = 0
        TalkRunner.start(g.talk, GardenTalk.opening, now)
        enter(g, 'intro')
      }
      break

    case 'intro':
      if (TalkRunner.done(g.talk)) {
        Sidekick.react(g.star, StarFace.StarFace.cheer, 1.2)
        enter(g, 'explore')
      }
      break

    case 'explore':
      stepExplore(g, view)
      break

    case 'read':
      if (g.reading.phase === 'done') completeHarvest(g)
      break

    case 'harvest':
      if (g.phaseTime >= f32(Tuning.harvestHold)) afterHarvest(g)
      break

    case 'banter':
      if (TalkRunner.done(g.talk)) enter(g, 'explore')
      break

    case 'finale':
      GardenFinale.update(g.finale, dt, g.rhonoa, g.effects, g.finaleCallbacks)
      if (g.finale.stage === 'done') enter(g, 'done')
      break

    case 'done':
      GardenFinale.update(g.finale, dt, g.rhonoa, g.effects, g.finaleCallbacks)
      break
  }
}

function enter(g: GardenStory, p: Phase): void {
  if (g.phase === p) return
  g.phase = p
  g.phaseTime = 0
  console.log(`[garden] phase ${p} (carrots ${g.carrots})`)
}

// MARK: Exploration, reading, and carrot harvest

function stepExplore(g: GardenStory, view: Story.QuestView): void {
  // Automatically start reading when Crystal lands/walks onto an unharvested carrot patch!
  const patch = GardenCourse.nearbyPatch(g.course, g.player.x, g.player.y)
  if (patch !== null && g.player.grounded) {
    startPatchReading(g, patch, view)
    return
  }
  // Returning to Rhonoa's glowing picnic basket once she has enough carrots starts the finale!
  if (readyForFinale(g) && g.player.grounded && GardenCourse.atBasket(g.player.x, g.player.y)) {
    beginFinale(g)
  }
}

/** Wand wave / catch button can also trigger a nearby patch (even while hovering!) or start the finale at the basket. */
function onInteract(g: GardenStory): void {
  if (g.phase !== 'explore') return
  const patch = GardenCourse.nearbyPatch(g.course, g.player.x, g.player.y)
  if (patch !== null) {
    startPatchReading(g, patch, readingView)
    return
  }
  if (readyForFinale(g) && GardenCourse.atBasket(g.player.x, g.player.y)) beginFinale(g)
}

function startPatchReading(g: GardenStory, patch: GardenCourse.CarrotPatch, view: Story.QuestView): void {
  g.activePatch = patch
  g.player.still = true
  g.player.facing = patch.x >= g.player.x ? 1 : -1

  const poolSettings = g.game?.hud?.pool ?? g.fallbackPool
  const mode = PhonicsSettings.modeLevelDefault(g.game?.hud?.phonics ?? PhonicsSettings.create(), Tuning.defaultReadingMode)
  const gaps = patch.tier === 'golden' ? PhrasePool.moreGaps : PhrasePool.fewGaps
  const choice = PhrasePool.pickOne(poolSettings, mode, gaps, g.usedPhrases)
    ?? PhrasePool.choice(Phrases.all[0]!, poolSettings, mode, gaps)
  g.usedPhrases.add(choice.phrase.id)

  ReadingTurn.preparePhrase(g.reading, choice)
  const originX = patch.x - view.x
  const originY = patch.y - 60 - view.y
  ReadingTurn.tossFrom(g.reading, originX, originY, view)
  play(g, 'toss', 0.75, 1.1)
  Sidekick.react(g.star, StarFace.StarFace.curious, 1.0)
  enter(g, 'read')
}

function completeHarvest(g: GardenStory): void {
  const patch = g.activePatch
  g.activePatch = null
  g.events?.storyStars(0, 0)
  if (patch === null) {
    enter(g, 'explore')
    return
  }
  const gained = GardenCourse.harvest(g.course, patch, g.player.x, g.player.y - 260)
  g.carrots += gained
  g.harvestedCount += 1
  Effects.earnBurst(g.effects, patch.x, patch.y - 40, patch.tier === 'golden' ? Color.rgb(255, 224, 92) : Color.rgb(255, 152, 62))
  play(g, 'collect', 0.9, 1.05)
  play(g, 'star', 0.85, patch.tier === 'golden' ? 1.3 : 1.1)
  Sidekick.react(g.star, StarFace.StarFace.spin, 1.0, StarFace.StarFace.cheer, 1.5)
  enter(g, 'harvest')
}

function afterHarvest(g: GardenStory): void {
  const remaining = GardenCourse.remainingPatches(g.course)
  if (remaining === 0 && !g.saidAll) {
    g.saidAll = true
    TalkRunner.start(g.talk, GardenTalk.allFound, g.lastNow)
    enter(g, 'banter')
    return
  }
  if (!g.saidFirst && g.harvestedCount >= 1) {
    g.saidFirst = true
    TalkRunner.start(g.talk, GardenTalk.firstHarvest, g.lastNow)
    enter(g, 'banter')
    return
  }
  if (!g.saidGolden && hasHarvestedTier(g.course, 'golden')) {
    g.saidGolden = true
    TalkRunner.start(g.talk, GardenTalk.goldenFound, g.lastNow)
    enter(g, 'banter')
    return
  }
  if (!g.saidHigh && hasHarvestedTier(g.course, 'floating')) {
    g.saidHigh = true
    TalkRunner.start(g.talk, GardenTalk.highPlatforms, g.lastNow)
    enter(g, 'banter')
    return
  }
  if (!g.saidEnough && readyForFinale(g)) {
    g.saidEnough = true
    TalkRunner.start(g.talk, GardenTalk.enoughCarrots, g.lastNow)
    enter(g, 'banter')
    return
  }
  enter(g, 'explore')
}

function hasHarvestedTier(course: GardenCourse.GardenCourse, tier: GardenCourse.PatchTier): boolean {
  for (let i = 0; i < course.patches.length; i++) {
    const p = course.patches[i]!
    if (p.harvested && p.tier === tier) return true
  }
  return false
}

// MARK: Finale

function beginFinale(g: GardenStory): void {
  g.player.x = Tuning.crystalX
  g.player.y = 0
  g.player.vx = 0
  g.player.vy = 0
  g.player.facing = 1
  g.player.still = true
  g.rhonoa.facing = -1
  g.twinkle.facing = 1
  g.elf.x = Tuning.pipX
  g.elf.y = 0
  Npc.lookAt(g.elf, g.rhonoa.x)
  GardenFinale.begin(g.finale, g.carrots, g.finaleCallbacks)
  enter(g, 'finale')
}

function startFinaleTalk(g: GardenStory, which: 'arrive' | 'thanks' | 'hooray'): void {
  const lines = which === 'arrive' ? GardenTalk.finaleArrive
    : which === 'thanks' ? GardenTalk.finaleThankYou
    : GardenTalk.finaleHooray
  TalkRunner.start(g.talk, lines, g.lastNow)
}

// MARK: Grown-up & skip hooks

export function skipTalk(g: GardenStory): void {
  TalkRunner.skip(g.talk)
}

export function grownUpOk(g: GardenStory): void {
  if (g.phase === 'read') ReadingTurn.grownUpOk(g.reading)
}

export function skipReading(g: GardenStory): void {
  if (g.phase === 'read') ReadingTurn.skipReading(g.reading)
}

function syncCaption(g: GardenStory): void {
  const game = g.game
  const hud = game === null ? null : game.hud
  if (hud === null) return
  const line = TalkRunner.line(g.talk)
  const show = line !== null && !g.recorded.has(line.file)
  const words = show ? line.words : null
  const who = show ? CastleTalk.displayName(line.speaker) : null
  if (hud.caption !== words) hud.caption = words
  if (hud.captionWho !== who) hud.captionWho = who
}

// MARK: Drawing (zero allocations on frame path)

export function drawBackdrop(g: GardenStory, r: Quads.Quads, view: Camera.CameraView): boolean {
  // When the level's 5 painted layers are loaded in `game.background`, let `ParallaxBackground.draw`
  // render them directly with GPU repeating UVs and atmospheric styling.
  if (g.game !== null && g.game.background.layers.length > 0) return false
  GardenBackdrop.draw(g.backdrop, r, view)
  return true
}

export function drawWorld(g: GardenStory, r: Quads.Quads, alpha: number): void {
  GardenFinale.drawBehind(g.finale, r, g.art.things)
  GardenCourse.drawWorld(g.course, r, g.art.things, g.carrots, readyForFinale(g))
  // Pip's emerald wings sit behind Pip (`elf`), drawn right before the cast.
  PipWings.draw(g.pipWings, r, alpha)
  TwinkleFairy.draw(g.twinkle, r, alpha)
  GardenRhonoa.draw(g.rhonoa, r, alpha)
}

export function drawFront(g: GardenStory, r: Quads.Quads, _alpha: number): void {
  GardenCourse.drawFront(g.course, r, g.art.things)
  GardenFinale.drawFront(g.finale, r, g.art.things)
}

const BADGE_BG = Color.rgba(34, 24, 52, 0.56)
const BADGE_BORDER = Color.rgba(255, 224, 138, 0.85)
const BADGE_READY = Color.rgba(255, 232, 118, 0.96)
const DIGIT_WHITE = Color.rgb(255, 250, 242)

export function drawScreen(g: GardenStory, r: Quads.Quads, alpha: number): void {
  // On-screen carrot basket pill (top-left, clear of the wing badge and HUD controls).
  if (g.phase !== 'fadeIn') drawCarrotCounter(g, r)
  ReadingTurn.drawScreen(g.reading, r, alpha)
}

function drawCarrotCounter(g: GardenStory, r: Quads.Quads): void {
  const x = -540
  const y = -456
  const ready = readyForFinale(g)
  Quads.shape(r, Shape.box, x, y, 168, 66, ready ? BADGE_READY : BADGE_BORDER, 1, Blend.alpha, 0.95)
  Quads.shape(r, Shape.box, x, y, 158, 56, BADGE_BG, 1, Blend.alpha, 0.95)
  GardenCourse.drawCarrotIcon(r, g.art.things, x - 42, y, 42, g.carrots >= 12, -0.22)
  const n = Math.min(99, g.carrots)
  if (n < 10) {
    drawDigit(r, n, x + 20, y, 30)
  } else {
    drawDigit(r, Math.trunc(n / 10), x + 8, y, 28)
    drawDigit(r, n % 10, x + 36, y, 28)
  }
}

// 7-segment bitmasks: top(1), topRight(2), botRight(4), bot(8), botLeft(16), topLeft(32), mid(64)
const DIGIT_MASKS: readonly number[] = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111]

function drawDigit(r: Quads.Quads, d: number, cx: number, cy: number, h: number): void {
  const mask = DIGIT_MASKS[d] ?? 63
  const w = h * 0.56
  const t = h * 0.16
  const hh = h * 0.5
  const hw = w * 0.5
  if ((mask & 1) !== 0) Quads.shape(r, Shape.box, cx, cy - hh, w, t, DIGIT_WHITE, 1, Blend.alpha, 0.9)
  if ((mask & 64) !== 0) Quads.shape(r, Shape.box, cx, cy, w, t, DIGIT_WHITE, 1, Blend.alpha, 0.9)
  if ((mask & 8) !== 0) Quads.shape(r, Shape.box, cx, cy + hh, w, t, DIGIT_WHITE, 1, Blend.alpha, 0.9)
  if ((mask & 32) !== 0) Quads.shape(r, Shape.box, cx - hw, cy - hh * 0.5, t, hh, DIGIT_WHITE, 1, Blend.alpha, 0.9)
  if ((mask & 2) !== 0) Quads.shape(r, Shape.box, cx + hw, cy - hh * 0.5, t, hh, DIGIT_WHITE, 1, Blend.alpha, 0.9)
  if ((mask & 16) !== 0) Quads.shape(r, Shape.box, cx - hw, cy + hh * 0.5, t, hh, DIGIT_WHITE, 1, Blend.alpha, 0.9)
  if ((mask & 4) !== 0) Quads.shape(r, Shape.box, cx + hw, cy + hh * 0.5, t, hh, DIGIT_WHITE, 1, Blend.alpha, 0.9)
}

function play(g: GardenStory, name: AudioMix.SoundName, volume = 1, rate = 1): void {
  if (g.sound !== null) g.sound.play(name, volume, rate)
}
