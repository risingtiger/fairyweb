// Port of FairyWings/Game/Clouds/CastleVisit.swift
import * as GameLoop from '../../engine/core/gameLoop'
import { f32, f32Add, fract, lerp, sat, smooth, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import type * as InputState from '../../engine/input/inputState'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import * as Npc from '../actors/npc'
import * as Player from '../actors/player'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import * as Assets from '../assets'
import type * as AudioMix from '../config/audioMix'
import * as Effects from '../fx/effects'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as VoiceCues from '../quest/voiceCues'
import * as CastleArt from './castleArt'
import * as CastleTalk from './castleTalk'
import * as CloudPip from './cloudPip'
import * as CloudsArt from './cloudsArt'
import * as Dragon from './dragon'
import * as FreeFlight from './freeFlight'
import * as Glide from './glide'
import * as SkyAtlas from './skyAtlas'
import type * as SkyCamera from './skyCamera'
import type * as SkyFrame from './skyFrame'
import * as TalkRunner from './talkRunner'
import * as TwinkleFairy from './twinkleFairy'

/** The scene's beats (the raw values are the names). */
export type Beat = 'arrive' | 'meet' | 'talk' | 'land' | 'dragon' | 'charge' | 'done'

/** Tunables (world units: the stage's own, its middle at the camera's home). */
export const Tuning = {
  /** The stage is this tall (Crystal, about 305 tall, is a fifth of it). */
  viewHeight: 1080 * 1.55,
  /**
   * The tower's canvas is drawn this many times the view's height, its left edge this far off the
   * left of the screen.
   */
  towerHeight: 1.04,
  towerTuck: 40,
  /** Where they stand on the balcony, fractions along its floor: Twinkle, Crystal, Pip. */
  twinkleSpot: 0.17,
  herSpot: 0.52,
  pipSpot: 0.87,
  /** The horizon, a fraction of the view's height above its middle. */
  horizon: 0.06,
  /**
   * Fading in from white, seconds; the camera drifts in from this far right (fraction of the
   * view's width) meanwhile.
   */
  fadeIn: 1.8,
  driftIn: 0.05,
  /**
   * Pip glides in from the right and hovers beside the balcony: his spot is this fraction of the
   * way from the balcony's end to the screen's right edge, this high above the floor. She starts
   * this high above the floor too.
   */
  arriveFor: 3.4,
  pipArriveFor: 3.8,
  pipHover: 0.7,
  hoverAbove: 330,
  /**
   * She flies herself until the meeting's over: this fast (units/s), getting to it this quickly,
   * her feet this far inside the screen's left and right edges (she starts at the right one) and
   * its top (her head is about 305 above them) and bottom.
   */
  flySpeed: 950,
  flyAccel: 5200,
  edge: 110,
  edgeTop: 330,
  edgeBottom: 40,
  /** Hovering, they bob this high (rad/s). */
  bob: 12,
  bobRate: 2.4,
  /**
   * Twinkle notices them this long after they arrive, then flies up to meet them (this far along
   * from the balcony's end, this high above the floor) taking this long.
   */
  noticeFor: 0.6,
  meetAt: 0.12,
  meetAbove: 300,
  meetFor: 1.8,
  /** After the meeting's last line they hover this long before flying down. */
  landAfter: 2,
  /** Flying down onto the balcony takes this long; she drops onto it from this high. */
  landFor: 2.4,
  dropFrom: 40,
  /**
   * The dragon comes this long after the talk on the balcony, flying in for this long from just
   * off the right edge (this high above the floor, this small) to hover this far in from the right
   * edge (a fraction of the view's width), this high above the floor.
   */
  dragonAfter: 0.8,
  dragonFor: 6.0,
  dragonFromAbove: 900,
  dragonFromSize: 0.22,
  dragonIn: 0.28,
  dragonAbove: 520,
  /** Meanwhile the camera pans right this far (a fraction of the view's width) over this long. */
  panRight: 0.08,
  panFor: 4,
  /**
   * They turn to face it this long after it appears; Twinkle points this long after; the talking
   * starts this long after; it roars this long after it's there.
   */
  turnAt: 0.7,
  pointAt: 1.2,
  talkAt: 1.6,
  roarAfter: 0.3,
  /**
   * After the talk they wait this long, then fly up toward it for this long (the camera panning on
   * this much further) while the scene fades out to white, starting this long in and taking this
   * long.
   */
  chargeAfter: 0.4,
  chargeFor: 3.2,
  chargePan: 0.08,
  fadeOutAfter: 0.9,
  fadeOutFor: 2.2,
} as const

/** How Crystal and Pip move now: flown by the player (only her), along a glide, hovering in place or standing. */
export type Mode = 'free' | 'glide' | 'hover' | 'stand'

/**
 * Where everything is for a screen of this shape (the tower is pinned to the left edge, so the
 * open sky grows with a wider screen).
 */
export type Layout = {
  width: number
  height: number
  /** The tower's canvas: left, top, size. */
  towerLeft: number
  towerTop: number
  towerW: number
  towerH: number
  /** The balcony's floor. */
  deckY: number
  deckLeft: number
  deckRight: number
}

/** Swift's `Layout(width:manifest:)` (`height` is `Tuning.viewHeight`). Event time. */
export function createLayout(
  width: number, manifest: CastleArt.CastleManifest = CastleArt.createCastleManifest(),
): Layout {
  const height = Tuning.viewHeight
  const towerH = height * Tuning.towerHeight
  const towerW = (towerH * manifest.towerCanvas.x) / manifest.towerCanvas.y
  const towerLeft = -width / 2 - Tuning.towerTuck
  const towerTop = -towerH / 2
  return {
    width, height, towerLeft, towerTop, towerW, towerH,
    deckY: towerTop + manifest.deckY * towerH,
    deckLeft: towerLeft + manifest.deckLeft * towerW,
    deckRight: towerLeft + manifest.deckRight * towerW,
  }
}

/** The stage's right edge (Swift's `Layout.right`). */
export function layoutRight(l: Layout): number {
  return l.width / 2
}

/** A spot on the balcony's floor, `f` along it (Swift's `Layout.deck`). Event time (a new record). */
export function layoutDeck(l: Layout, f: number): Vec2 {
  return { x: lerp(l.deckLeft, l.deckRight, f), y: l.deckY }
}

/**
 * A spot in the open air `f` of the way from the balcony's end to the right edge, `above` the
 * floor (Swift's `Layout.air`). Event time (a new record).
 */
export function layoutAir(l: Layout, f: number, above: number): Vec2 {
  return { x: lerp(l.deckRight, layoutRight(l), f), y: l.deckY - above }
}

/**
 * Level 4, Twinkle's castle (docs/level3/DESIGN.md §10): a scene of its own on a fixed stage,
 * opening from white (Level 3 ends as the flight away over the clouds fades out to white).
 *
 * The stage: the castle framed on the left, one tall tower running off the top and bottom of the
 * screen with a round balcony jutting out to the right; on the right, open sky and the countryside
 * far below to the horizon. Layers, back to front, each moving with the stage's camera at its own
 * rate (parallax): the sky, the far land, far drifting clouds, the bank of cloud the castle floats
 * on, nearer clouds, the castle's other towers, the dragon, the tower and its balcony; then Twinkle
 * and Pip, Crystal (drawn by the game, side-on, her rainbow wings on) and a wisp of cloud in front.
 * The camera drifts in a little as the scene fades in and pans right to frame the dragon.
 *
 * Beats: `arrive` (fading in from white, Crystal at the very right edge of the screen, hers to fly
 * about as she likes until the meeting's talk is over; Pip glides in from the right and hovers
 * beside the balcony) → `meet` (Pip calls to Twinkle as she flies up off her balcony to them) →
 * `talk` (the rest of the meeting, about 17 s from Pip's first words, then a 2 s pause) → `land`
 * (the game takes her over: all three fly down onto the balcony; once they're down, Twinkle tells
 * them about the dragons, about 8 s) → `dragon` (it flies in slowly from the right, they turn to
 * face it; about 7 s of talk) → `charge` (all three fly up off the balcony toward it while the
 * scene fades and blurs out to white) → `done` (the level is over).
 */
export type CastleVisit = {
  readonly player: Player.Player
  readonly elf: Npc.Npc
  readonly star: Sidekick.Sidekick
  readonly effects: Effects.Effects
  readonly sound: SpectacleProtocols.SoundPlayer | null
  readonly terrain: Terrain.Terrain
  readonly camera: SkyCamera.SkyCamera
  readonly pip: CloudPip.CloudPip
  readonly twinkle: TwinkleFairy.TwinkleFairy
  readonly dragon: Dragon.Dragon
  readonly talk: TalkRunner.TalkRunner
  /** Read only. Start 'arrive', 0. */
  beat: Beat
  beatTime: number
  /** 0 … 1: how far the scene is faded (and blurred) out to white. Read only. Starts 1. */
  whiteout: number
  /** The stage as laid out for the screen's shape. Read only. Starts `createLayout(1440 * 1.55)`. */
  stage: Layout
  /** Read only. Start 'free', 'glide'. */
  herMode: Mode
  pipMode: Mode
  manifest: CastleArt.CastleManifest
  layers: Map<string, Texture.Texture>
  things: SkyAtlas.SkyAtlas | null
  drifters: Drifter[]
  aspect: number
  time: number
  now: number
  /** The camera's centre: where it's going and where it started going there from. */
  camX: number
  camFrom: number
  camTo: number
  camTime: number
  camFor: number
  herGlide: Glide.Glide
  pipGlide: Glide.Glide
  herHover: Vec2
  pipHover: Vec2
  /** Her flight while it's hers, and where it has her (before the bob). */
  herFlight: FreeFlight.FreeFlight
  herAt: Vec2
  input: InputState.InputState | null
  herFacing: number
  /** Where Pip looks while he stands or hovers. */
  pipLook: number
  lastSpeaker: CastleTalk.Speaker | null
  /**
   * How long the talk has been over (after the meeting they hover a moment before flying down,
   * after the balcony's the dragon comes a moment later). A Swift `Float`.
   */
  quietFor: number
  dragonStrokes: number
  roared: boolean
  talkedOnBalcony: boolean
  talkedAtDragon: boolean
}

/** A background cloud drifting across (the sky-things clouds), at a parallax depth. */
type Drifter = {
  frame: SkyFrame.SkyFrame
  x: number
  y: number
  scale: number
  /** How much it moves with the camera (1: with the stage). */
  depth: number
  speed: number
  alpha: number
}

/** Makes Twinkle, the dragon and the talk runner from `assets` (`CastleArt` names). Load time. */
export function create(
  player: Player.Player, elf: Npc.Npc, star: Sidekick.Sidekick, effects: Effects.Effects,
  sound: SpectacleProtocols.SoundPlayer | null, voice: VoiceCues.VoicePlayer | null, terrain: Terrain.Terrain,
  camera: SkyCamera.SkyCamera, pip: CloudPip.CloudPip, things: SkyAtlas.SkyAtlas | null, assets: Assets.Assets,
): CastleVisit {
  const layers = new Map<string, Texture.Texture>()
  for (const name of CastleArt.layers) {
    const t = Assets.texture(assets, name)
    if (t !== null) layers.set(name, t)
  }
  return {
    player, elf, star, effects, sound, terrain, camera, pip,
    twinkle: TwinkleFairy.create(Assets.sheet(assets, CastleArt.twinkle), Assets.sheet(assets, CastleArt.twinkleWings)),
    dragon: Dragon.create(Assets.sheet(assets, CastleArt.dragon)),
    talk: TalkRunner.create(voice),
    beat: 'arrive', beatTime: 0, whiteout: 1, stage: createLayout(1440 * 1.55), herMode: 'free', pipMode: 'glide',
    manifest: CastleArt.createCastleManifest(Assets.data(assets, CastleArt.manifest)), layers, things, drifters: [],
    aspect: 4.0 / 3.0, time: 0, now: 0, camX: 0, camFrom: 0, camTo: 0, camTime: 0, camFor: 1,
    herGlide: Glide.create(0, 0, 0, 0, 1), pipGlide: Glide.create(0, 0, 0, 0, 1),
    herHover: { x: 0, y: 0 }, pipHover: { x: 0, y: 0 },
    herFlight: FreeFlight.create(Tuning.flySpeed, Tuning.flyAccel), herAt: { x: 0, y: 0 }, input: null,
    herFacing: -1, pipLook: 0, lastSpeaker: null, quietFor: 0, dragonStrokes: 0, roared: false,
    talkedOnBalcony: false, talkedAtDragon: false,
  }
}

// MARK: Starting

function setStageTarget(v: CastleVisit): void {
  v.camera.stageTarget.x = v.camX
  v.camera.stageTarget.y = 0
  v.camera.hasStageTarget = true
}

/**
 * Sets the stage (under a full white veil): Crystal at the very right edge of the screen, hers to
 * fly; Pip off to the right, about to glide in; Twinkle on her balcony. Event time.
 */
export function begin(v: CastleVisit, aspect: number, now: number): void {
  v.aspect = aspect
  v.now = now
  v.stage = createLayout(Tuning.viewHeight * aspect, v.manifest)
  v.camX = Tuning.driftIn * v.stage.width
  moveCamera(v, 0, Tuning.fadeIn + 1.2)
  v.camera.stageHeight = Tuning.viewHeight
  setStageTarget(v)
  v.terrain.platforms = []
  v.terrain.groundY = 1_000_000
  v.player.ignoresControls = true
  v.player.ignoresPlatforms = false
  v.player.hidden = false
  const hover = layoutAir(v.stage, Tuning.pipHover, Tuning.hoverAbove + 40)
  v.pipHover.x = hover.x
  v.pipHover.y = hover.y
  v.herAt.x = v.camX + v.stage.width / 2 - Tuning.edge
  v.herAt.y = v.stage.deckY - Tuning.hoverAbove
  v.herFlight.velocity.x = 0
  v.herFlight.velocity.y = 0
  v.herMode = 'free'
  v.herFacing = -1
  Player.carry(v.player, v.herAt.x, v.herAt.y)
  v.player.facing = -1
  Sidekick.reset(v.star, v.player)
  const fromX = layoutRight(v.stage) + 560
  const fromY = v.pipHover.y - 280
  v.pipGlide = Glide.create(fromX, fromY, v.pipHover.x, v.pipHover.y, Tuning.pipArriveFor, -40)
  v.pipMode = 'glide'
  snapPip(v, fromX, fromY)
  v.pipLook = v.stage.deckLeft
  const t = layoutDeck(v.stage, Tuning.twinkleSpot)
  TwinkleFairy.put(v.twinkle, t.x, t.y, 1)
  layOutDrifters(v)
  enter(v, 'arrive')
  v.whiteout = 1
}

/** Far clouds low over the land, nearer ones at the balcony's height and below: name, depth, below, scale, alpha. */
const DRIFTER_PLAN: readonly (readonly [string, number, number, number, number])[] = [
  ['cloud-wispy-1', 0.2, 0.12, 0.9, 0.85], ['cloud-wispy-3', 0.22, 0.2, 0.8, 0.8],
  ['cloud-small-2', 0.25, 0.05, 0.7, 0.9], ['cloud-small-7', 0.28, 0.3, 0.8, 0.9],
  ['cloud-puffy-2', 0.5, 0.28, 1.3, 0.95], ['cloud-puffy-4', 0.55, 0.42, 1.5, 0.95],
  ['cloud-puffy-6', 0.6, 0.12, 1.2, 0.9],
]

/** Swift's `rng.range(a, b)` in `Float`. */
function range32(rng: Rng.Rng, a: number, b: number): number {
  return f32(a + f32(f32(b - a) * Rng.next(rng)))
}

function layOutDrifters(v: CastleVisit): void {
  v.drifters.length = 0
  const things = v.things
  if (things === null) return
  const rng = Rng.create(77)
  const w = v.stage.width
  const h = v.stage.height
  const horizonY = -Tuning.horizon * h
  for (const [name, depth, below, scale, alpha] of DRIFTER_PLAN) {
    const f = SkyAtlas.frame(things, name)
    if (f === null) continue
    const x = range32(rng, f32(-0.6 * w), f32(0.6 * w))
    const speed = -range32(rng, 6, 16) * (0.5 + depth)
    v.drifters.push({ frame: f, x, y: horizonY + below * h, scale, depth, speed, alpha })
  }
}

// MARK: Step

function enter(v: CastleVisit, b: Beat): void {
  v.beat = b
  v.beatTime = 0
}

function moveCamera(v: CastleVisit, x: number, time: number): void {
  v.camFrom = v.camX
  v.camTo = x
  v.camTime = 0
  v.camFor = time
}

const gp = { x: 0, y: 0 }

/** Before she steps: the stick, her glide or her hover carries her. */
export function beforePlayer(v: CastleVisit, dt: number): void {
  if (v.herMode === 'free') {
    flyHer(v, dt)
  } else if (v.herMode === 'glide') {
    Glide.step(v.herGlide, dt, gp)
    Player.carry(v.player, gp.x, gp.y)
    if (Glide.done(v.herGlide)) arrived(v)
  } else if (v.herMode === 'hover') {
    Player.carry(v.player, v.herHover.x, v.herHover.y - Tuning.bob * Math.sin(Tuning.bobRate * v.time + 1))
  }
  v.player.facing = v.herFacing
}

/** The stick moves her anywhere on the screen, turning her the way she goes; left alone she bobs where she is. */
function flyHer(v: CastleVisit, dt: number): void {
  const w = v.stage.width
  const h = v.stage.height
  FreeFlight.step(v.herFlight, v.herAt.x, v.herAt.y, v.input, dt, v.camX - w / 2 + Tuning.edge, v.camX + w / 2 - Tuning.edge,
    -h / 2 + Tuning.edgeTop, h / 2 - Tuning.edgeBottom, v.herAt)
  const vel = v.herFlight.velocity
  if (Math.abs(vel.x) > 30) v.herFacing = vel.x > 0 ? 1 : -1
  const still = 1 - sat((Math.abs(vel.x) + Math.abs(vel.y)) / Tuning.flySpeed)
  Player.carry(v.player, v.herAt.x, v.herAt.y - still * Tuning.bob * Math.sin(Tuning.bobRate * v.time + 1))
}

/** Her glide is over: she hovers there, or (onto the balcony) drops the last bit and stands, facing Twinkle. */
function arrived(v: CastleVisit): void {
  if (v.beat === 'land') {
    v.terrain.groundY = v.stage.deckY
    Player.release(v.player)
    v.herMode = 'stand'
    v.herFacing = -1
    return
  }
  v.herHover.x = v.herGlide.to.x
  v.herHover.y = v.herGlide.to.y
  v.herMode = 'hover'
}

export function update(v: CastleVisit, dt: number, now: number, aspect: number, input: InputState.InputState | null): void {
  v.now = now
  v.input = input
  v.time += dt
  v.beatTime = f32Add(v.beatTime, dt)
  if (Math.abs(aspect - v.aspect) > 0.01) reshape(v, aspect)
  TalkRunner.update(v.talk, dt, now)
  stepBeat(v, dt, now)

  // Who's talking: Twinkle and Pip move their mouths; the star perks up when Crystal speaks.
  const speaker = TalkRunner.speaker(v.talk)
  v.twinkle.talking = speaker === 'twinkle'
  v.twinkle.greeting = speaker === 'twinkle' && TalkRunner.line(v.talk)?.file === CastleTalk.helloFile
  Npc.talk(v.elf, speaker === 'pip')
  if (speaker !== v.lastSpeaker && speaker === 'crystal') Sidekick.react(v.star, StarFace.StarFace.cheer, 1.2)
  v.lastSpeaker = speaker

  stepPip(v, dt)
  TwinkleFairy.update(v.twinkle, dt)
  const strokes = v.dragon.strokes
  Dragon.update(v.dragon, dt)
  if (v.dragon.strokes !== strokes && v.dragon.visible) play(v, 'wings', 0.18 + 0.3 * v.dragon.size, 0.55)
  stepCamera(v, dt)
  // The clouds drift left; one gone off the left comes round again from the right.
  for (let i = 0; i < v.drifters.length; i++) {
    const d = v.drifters[i]
    d.x += d.speed * dt
    const half = 0.6 * v.stage.width + 0.5 * d.frame.w * d.scale
    if (d.x - v.camX * d.depth < -half) d.x += 2 * half
  }
}

function stepBeat(v: CastleVisit, dt: number, now: number): void {
  switch (v.beat) {
    case 'arrive':
      v.whiteout = 1 - sat(v.beatTime / Tuning.fadeIn)
      if (v.pipMode === 'hover' && v.beatTime >= f32(f32(Tuning.arriveFor) + f32(Tuning.noticeFor))) meetThem(v)
      return
    case 'meet':
      if (!TwinkleFairy.moving(v.twinkle) && v.beatTime >= f32(Tuning.meetFor)) enter(v, 'talk')
      return
    case 'talk':
      // She may be anywhere by now: Twinkle turns to talk to her.
      if (Math.abs(v.player.x - v.twinkle.x) > 40) v.twinkle.facing = v.player.x > v.twinkle.x ? 1 : -1
      v.quietFor = TalkRunner.done(v.talk) ? f32Add(v.quietFor, dt) : 0
      if (v.quietFor >= f32(Tuning.landAfter)) flyDown(v)
      return
    case 'land': {
      const down = v.herMode === 'stand' && v.player.grounded && v.pipMode === 'stand' && !v.twinkle.flying
      if (down && v.beatTime >= f32(Tuning.landFor) && !v.talkedOnBalcony) {
        v.talkedOnBalcony = true
        TalkRunner.start(v.talk, CastleTalk.balcony, now)
      }
      v.quietFor = v.talkedOnBalcony && TalkRunner.done(v.talk) ? f32Add(v.quietFor, dt) : 0
      if (v.quietFor >= f32(Tuning.dragonAfter)) dragonComes(v)
      return
    }
    case 'dragon':
      stepDragonBeat(v)
      return
    case 'charge':
      // In `Float`, as Swift: the scene is over on the step the veil is whole.
      v.whiteout = sat(f32(f32(v.beatTime - f32(Tuning.fadeOutAfter)) / f32(Tuning.fadeOutFor)))
      if (v.whiteout >= 1) enter(v, 'done')
      return
    case 'done':
      return
  }
}

/**
 * The screen changed shape: the stage is laid out again (everyone where they stand keeps their
 * place on it relative to the balcony; only stand-still spots are recomputed).
 */
function reshape(v: CastleVisit, a: number): void {
  v.aspect = a
  v.stage = createLayout(Tuning.viewHeight * a, v.manifest)
}

function stepCamera(v: CastleVisit, dt: number): void {
  v.camTime += dt
  v.camX = lerp(v.camFrom, v.camTo, smooth(sat(v.camTime / v.camFor)))
  setStageTarget(v)
}

// MARK: The beats

/** Twinkle sees them and flies up to meet them; the meeting's talk starts (Pip calling to her). */
function meetThem(v: CastleVisit): void {
  TalkRunner.start(v.talk, CastleTalk.meeting, v.now)
  v.quietFor = 0
  const at = layoutAir(v.stage, Tuning.meetAt, Tuning.meetAbove)
  TwinkleFairy.fly(v.twinkle, at.x, at.y, Tuning.meetFor, 110)
  Effects.tookOff(v.effects, v.twinkle.x, v.twinkle.y)
  play(v, 'wings', 0.5, 1.1)
  Sidekick.react(v.star, StarFace.StarFace.happy, 1.5)
  v.pipLook = at.x
  enter(v, 'meet')
}

/**
 * The meeting's over, the game takes her over wherever she has flown to: they all fly down onto
 * the balcony: Twinkle by the tower (turning to face Crystal once she's down), Crystal in the
 * middle, Pip at the end.
 */
function flyDown(v: CastleVisit): void {
  const her = layoutDeck(v.stage, Tuning.herSpot)
  v.herGlide = Glide.create(v.player.x, v.player.y, her.x, her.y - Tuning.dropFrom, Tuning.landFor, 60)
  v.herMode = 'glide'
  v.herFacing = her.x >= v.player.x ? 1 : -1
  const p = layoutDeck(v.stage, Tuning.pipSpot)
  v.pipGlide = Glide.create(v.elf.x, v.elf.y, p.x, p.y, Tuning.landFor + 0.2, 50)
  v.pipMode = 'glide'
  v.pipLook = v.stage.deckLeft
  const t = layoutDeck(v.stage, Tuning.twinkleSpot)
  TwinkleFairy.land(v.twinkle, t.x, t.y, Tuning.landFor - 0.1, 70, 1)
  play(v, 'wings', 0.45, 1.0)
  enter(v, 'land')
}

/** The dragon flies in from the right; the camera pans to frame it. */
function dragonComes(v: CastleVisit): void {
  const w = v.stage.width
  const pan = Tuning.panRight * w
  moveCamera(v, pan, Tuning.panFor)
  Dragon.approach(v.dragon, pan + w / 2 + 260, v.stage.deckY - Tuning.dragonFromAbove, Tuning.dragonFromSize,
    pan + w / 2 - Tuning.dragonIn * w, v.stage.deckY - Tuning.dragonAbove, Tuning.dragonFor)
  v.roared = false
  enter(v, 'dragon')
}

function stepDragonBeat(v: CastleVisit): void {
  const t = v.beatTime
  if (t >= f32(Tuning.turnAt) && v.herFacing < 0) {
    v.herFacing = 1
    v.twinkle.facing = 1
    v.pipLook = layoutRight(v.stage) + 2000
    Sidekick.react(v.star, StarFace.StarFace.ouch, 1)
  }
  if (t >= f32(Tuning.pointAt)) v.twinkle.pointing = true
  if (t >= f32(Tuning.talkAt) && !v.talkedAtDragon) {
    v.talkedAtDragon = true
    TalkRunner.start(v.talk, CastleTalk.dragon, v.now)
  }
  if (Dragon.arrived(v.dragon) && !v.roared && t >= f32(f32(Tuning.dragonFor) + f32(Tuning.roarAfter))) {
    v.roared = true
    Dragon.roar(v.dragon)
    play(v, 'stomp', 0.6, 0.5)
    Sidekick.react(v.star, StarFace.StarFace.ouch, 1.2, StarFace.StarFace.curious, 2)
  }
  const chargeAt = f32(f32(f32(Tuning.talkAt) + CastleTalk.length(CastleTalk.dragon)) + f32(Tuning.chargeAfter))
  if (v.talkedAtDragon && TalkRunner.done(v.talk) && Dragon.arrived(v.dragon) && t >= chargeAt) charge(v)
}

/** Off the balcony, up and toward the dragon, all three together. */
function charge(v: CastleVisit): void {
  v.twinkle.pointing = false
  const dx = v.dragon.x
  const dy = v.dragon.y
  const reach = 0.42 * Dragon.Tuning.width
  v.terrain.groundY = 1_000_000
  v.herGlide = Glide.create(v.player.x, v.player.y, dx - reach, dy - 40, Tuning.chargeFor, 160, true)
  v.herMode = 'glide'
  v.pipGlide = Glide.create(v.elf.x, v.elf.y, dx - reach + 160, dy + 120, Tuning.chargeFor + 0.15, 120, true)
  v.pipMode = 'glide'
  TwinkleFairy.fly(v.twinkle, dx - reach - 120, dy - 260, Tuning.chargeFor, 180, true)
  Effects.tookOff(v.effects, v.player.x, v.player.y)
  Effects.tookOff(v.effects, v.elf.x, v.elf.y)
  Effects.tookOff(v.effects, v.twinkle.x, v.twinkle.y)
  play(v, 'wings', 0.7)
  Sidekick.react(v.star, StarFace.StarFace.spin, 1.2, StarFace.StarFace.cheer, 2)
  moveCamera(v, v.camX + Tuning.chargePan * v.stage.width, Tuning.chargeFor)
  enter(v, 'charge')
}

// MARK: Pip

function snapPip(v: CastleVisit, x: number, y: number): void {
  const dx = x - v.elf.x
  const dy = y - v.elf.y
  const d = Math.sqrt(dx * dx + dy * dy)
  Npc.flyTo(v.elf, x, y, GameLoop.dt, d / GameLoop.dt + 10)
}

function stepPip(v: CastleVisit, dt: number): void {
  if (v.pipMode === 'glide') {
    Glide.step(v.pipGlide, dt, gp)
    snapPip(v, gp.x, gp.y)
    if (Glide.done(v.pipGlide)) {
      if (v.beat === 'land') {
        v.pipMode = 'stand'
        Npc.stand(v.elf)
      } else {
        v.pipHover.x = v.pipGlide.to.x
        v.pipHover.y = v.pipGlide.to.y
        v.pipMode = 'hover'
      }
    }
  } else if (v.pipMode === 'hover') {
    snapPip(v, v.pipHover.x, v.pipHover.y - Tuning.bob * Math.sin(Tuning.bobRate * v.time + 2.2))
    Npc.lookAt(v.elf, v.pipLook)
  } else {
    Npc.lookAt(v.elf, v.pipLook)
  }
  v.pip.hovering = v.pipMode === 'hover'
  CloudPip.flutter(v.pip, dt, v.pipMode !== 'stand')
  Npc.update(v.elf, dt)
}

// MARK: Talking

export function talking(v: CastleVisit): boolean {
  return TalkRunner.speaker(v.talk) !== null
}

export function skipTalk(v: CastleVisit): void {
  TalkRunner.skip(v.talk)
}

// MARK: Drawing
// NOTE: each layer's stand-in (drawn by Swift only without its texture or cut) is not ported: the art exists.

/** The stage behind everyone: sky, land, clouds, the far towers, the dragon, the tower. Frame path. */
export function drawBackdrop(v: CastleVisit, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  Quads.setViewCamera(r, view)
  const cx = view.x
  const w = v.stage.width
  const h = v.stage.height
  const horizonY = -Tuning.horizon * h
  // The sky, all but still.
  const sky = v.layers.get(CastleArt.sky) ?? null
  if (sky !== null) {
    const sc = Math.max((w * 1.08) / 1536, (h * 1.04) / 1024)
    Quads.image(r, sky, cx * 0.98, 0, 1536 * sc, 1024 * sc)
  }
  drawLand(v, r, CastleArt.landFar, 0.12, cx, horizonY)
  drawDrifters(v, r, cx, 0, 0.3)
  drawLand(v, r, CastleArt.cloudBank, 0.3, cx, horizonY)
  drawDrifters(v, r, cx, 0.3, 1)
  drawBackTowers(v, r, cx)
  Dragon.draw(v.dragon, r, alpha)
  drawTower(v, r)
}

/** Twinkle and Pip (behind Crystal). Frame path. */
export function drawWorld(v: CastleVisit, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  Quads.setViewCamera(r, view)
  TwinkleFairy.draw(v.twinkle, r, alpha)
  CloudPip.drawSide(v.pip, r, alpha, 1, v.pipMode !== 'stand')
}

/** A wisp of cloud low in front. Frame path. */
export function drawFront(v: CastleVisit, r: Quads.Quads, view: Camera.CameraView, _alpha: number): void {
  const things = v.things
  if (things === null) return
  const f = SkyAtlas.frame(things, 'cloud-wispy-5')
  if (f === null) return
  Quads.setViewCamera(r, view)
  const depth = 1.35
  const span = v.stage.width * 1.6
  const x = span / 2 - fract(0.012 * v.time + 0.3) * span + view.x * (1 - depth)
  CloudsArt.skyFrame(r, things.texture, f, x, v.stage.height * 0.47, 1.8, Color.WHITE, 0.7)
}

/**
 * The land far below, or the cloud bank: as wide as the screen and then some, the land's horizon
 * on the stage's horizon, the cloud bank's top a little below it.
 */
function drawLand(v: CastleVisit, r: Quads.Quads, name: string, depth: number, cx: number, horizonY: number): void {
  const w = v.stage.width
  const h = v.stage.height
  const x = cx * (1 - depth)
  const tex = v.layers.get(name) ?? null
  const cut = v.manifest.cuts.get(name) ?? null
  if (tex === null || cut === null) return
  const sc = Math.max(w * 1.25, 1.6 * h) / cut.canvas.x
  // The canvas's horizon row (the land) or the cloud bank's top row sits on the stage's horizon
  // (the cloud bank a little lower).
  const anchorRow = name === CastleArt.landFar ? v.manifest.horizon * cut.canvas.y : cut.y
  const lineY = name === CastleArt.landFar ? horizonY : horizonY + 0.12 * h
  const top = lineY + (cut.y - anchorRow) * sc
  Quads.image(r, tex, x + (cut.x + cut.w / 2 - cut.canvas.x / 2) * sc, top + (cut.h * sc) / 2, cut.w * sc, cut.h * sc)
}

function drawDrifters(v: CastleVisit, r: Quads.Quads, cx: number, lo: number, hi: number): void {
  const things = v.things
  if (things === null) return
  for (let i = 0; i < v.drifters.length; i++) {
    const d = v.drifters[i]
    if (!(d.depth >= lo && d.depth < hi)) continue
    CloudsArt.skyFrame(r, things.texture, d.frame, d.x + cx * (1 - d.depth), d.y, d.scale, Color.WHITE, d.alpha)
  }
}

/** The castle's other towers, further back on the left. */
function drawBackTowers(v: CastleVisit, r: Quads.Quads, cx: number): void {
  const w = v.stage.width
  const h = v.stage.height
  const depth = 0.7
  const ox = cx * (1 - depth)
  const tex = v.layers.get(CastleArt.towersBack) ?? null
  const cut = v.manifest.cuts.get(CastleArt.towersBack) ?? null
  if (tex === null || cut === null) return
  // Its canvas 1.9 tower canvases wide (the castle spreads to the middle of the screen behind the
  // tower and its balcony), its left edge just off the screen's left, its bottom just below the
  // stage's bottom.
  const sc = (1.9 * v.stage.towerW) / cut.canvas.x
  const left = ox - w / 2 - 0.08 * v.stage.towerW
  const top = h / 2 + 0.04 * h - cut.canvas.y * sc
  Quads.image(r, tex, left + (cut.x + cut.w / 2) * sc, top + (cut.y + cut.h / 2) * sc, cut.w * sc, cut.h * sc)
}

/** The tower and its balcony. */
function drawTower(v: CastleVisit, r: Quads.Quads): void {
  const s = v.stage
  const tex = v.layers.get(CastleArt.tower) ?? null
  const cut = v.manifest.cuts.get(CastleArt.tower) ?? null
  if (tex === null || cut === null) return
  const sc = s.towerW / cut.canvas.x
  Quads.image(r, tex, s.towerLeft + (cut.x + cut.w / 2) * sc, s.towerTop + (cut.y + cut.h / 2) * sc, cut.w * sc, cut.h * sc)
}

function play(v: CastleVisit, name: AudioMix.SoundName, volume = 1, rate = 1): void {
  v.sound?.play(name, volume, rate)
}
