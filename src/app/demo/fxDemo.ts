// The fx package's demo and visual check (`?demo=fx`). No Swift counterpart (the iOS
// SpectacleDemoScene is not ported); it plays each spectacle over the meadow's parallax background
// with simple stand-ins of its own for what other packages own:
//
// - `party`: the party (spec 10.7) with Crystal standing on the grass;
// - `ceremony`: the whole wing ceremony (spec 10.9) — a stand-in player (levitates with the
//   Swift's 0.45 s damped float, falls when released), a stand-in wing charm (a violet butterfly
//   that rises to −520, wakes and glides to her chest when summoned), her eight star orbs (the real
//   `StarOrbs`, escorted and flung), a camera that frames both while `cameraY` says so;
// - `effects`: her moves' effects (spec 10.3) in a 6 s loop;
// - `stream`: the wand stream (spec 10.6) to stand-in letters, in screen space;
// - `door`: the way out, on LevelExit's timeline (the world package owns it; its flash's two quads
//   are copied here): the hint, the door opening (1.4 s), the glare, the flash (0.5 s in), the space
//   between worlds (the flash fading over 1.4 s), her floating there.
//
// The painted door: `OrbDoor` draws it through `CloudsArt.atlasPart` and `SkyAtlas` (the clouds
// package), which are not ported yet, so the demo gives the door no art and paints the leaves and
// frame itself with a copy of `OrbDoor`'s `drawPainted` and Swift's `atlasPart` (after the door,
// so over the hint bubble, unlike the game).
//
// Keys: 1–5 pick a scene, space pauses, R restarts, ←/→ step back/forward 0.1 s. URL: `&scene=`,
// `&t=` (seconds into it), `&paused`. For automated checks (a hidden pane throttles
// requestAnimationFrame): `window.__step(n)` runs n displayed frames (two 120 Hz steps each) and
// draws each; `window.__fx.show(scene, seconds)` restarts a scene, runs it to that time and draws
// one frame; `window.__fx.stats()` returns the last frame's quads, draws and glow layers.
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import * as Bundle from '../../engine/core/bundle'
import * as Damped from '../../engine/core/damped'
import { smooth, sat, approach, type Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as MetalContext from '../../engine/render/metalContext'
import * as ParallaxBackground from '../../engine/render/parallaxBackground'
import * as ParallaxLayer from '../../engine/render/parallaxLayer'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Texture from '../../engine/render/texture'
import * as BetweenWorlds from '../../game/fx/betweenWorlds'
import * as Ceremony from '../../game/fx/ceremony'
import * as Effects from '../../game/fx/effects'
import * as OrbDoor from '../../game/fx/orbDoor'
import * as Party from '../../game/fx/party'
import type * as SpectacleProtocols from '../../game/fx/spectacleProtocols'
import * as StarOrbs from '../../game/fx/starOrbs'
import * as WandStream from '../../game/fx/wandStream'

const DT = 1 / 120
const REST_Y = -335
const SKY = Color.rgb(30, 148, 251)
const FOG = Color.rgb(170, 205, 245)
const CHARM = Color.rgb(196, 140, 255)
const CHARM_GLOW = Color.rgb(230, 170, 255)
const LETTER = Color.rgb(255, 200, 250)
const FLASH = Color.rgb(255, 240, 255)
const FLASH_GLOW = Color.rgb(230, 160, 255)
const DOOR_BURST = Color.rgb(220, 120, 255)

type SceneName = 'party' | 'ceremony' | 'effects' | 'stream' | 'door'
const SCENES: readonly SceneName[] = ['party', 'ceremony', 'effects', 'stream', 'door']
/** How long each runs before it starts over, seconds. */
const LENGTH: Record<SceneName, number> = { party: 5, ceremony: 15, effects: 6, stream: 4, door: 9 }

/** One frame of an atlas, as `SkyFrame` has it (the demo reads the objects atlas itself). */
type Part = { u0: number; v0: number; u1: number; v1: number; w: number; h: number; ax: number; ay: number
  sx: number; sy: number; mx: number; my: number }
type DoorArt = { texture: Texture.Texture; frame: Part; left: Part; right: Part }

type Demo = {
  r: Quads.Quads
  bg: ParallaxBackground.ParallaxBackground
  fairy: SpriteSheet.SpriteSheet
  fairyIdle: number
  star: SpriteSheet.SpriteSheet
  door: DoorArt
  view: Camera.CameraView
  scene: SceneName
  time: number
  paused: boolean
  overlay: HTMLPreElement
  frames: number
  // The spectacles.
  effects: Effects.Effects
  party: Party.Party
  ceremony: Ceremony.Ceremony
  orbs: StarOrbs.StarOrbs
  stream: WandStream.WandStream
  orbDoor: OrbDoor.OrbDoor
  space: BetweenWorlds.BetweenWorlds
  // Stand-ins.
  player: { x: number; y: number; vy: number; grounded: boolean; levitating: boolean; targetY: number
    targetX: number | null; damped: Damped.Damped; dampedX: Damped.Damped }
  charm: { x: number; y: number; excitement: number; summoned: boolean; age: number }
  camY: Damped.Damped
  target: Vec2
  exit: { state: 'waiting' | 'opening' | 'entering' | 'flash' | 'between'; stateTime: number; flash: number
    trailClock: number }
}

let demo: Demo | null = null

export async function run(canvas: HTMLCanvasElement): Promise<void> {
  const params = new URLSearchParams(location.search)
  const overlay = makeOverlay()
  overlay.textContent = 'Loading the fx demo…'
  const context = await MetalContext.create(canvas, params.has('webgl'))
  const r = Quads.create(context.renderer)
  r.glowLayersEnabled = !params.has('noGlowLayer')
  r.clearColor = SKY
  await Bundle.init()
  const loader = Texture.createLoader(r)
  const [sky, hills, forest, ground, fairy, star, objects, objectsJson] = await Promise.all([
    Texture.loadRepeatingU(loader, 'scenes/meadow/sky'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/hills'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/forest'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/ground'),
    SpriteSheet.load(loader, 'sprites/fairy/fairy'),
    SpriteSheet.load(loader, 'sprites/star/star'),
    Texture.load(loader, 'sprites/objects/objects'),
    Bundle.fetchJson<AtlasJson>('sprites/objects/objects.json'),
  ])
  Texture.disposeLoader(loader)
  const bg = ParallaxBackground.create([
    ParallaxLayer.create(sky, 1080 / 724, -875, 0.04, 0.05),
    ParallaxLayer.create(hills, 1.15, -705, 0.22, 0.2, 0.82, FOG, 0.26),
    ParallaxLayer.create(forest, 1.61, -950, 0.5, 0.45, 0.88, FOG, 0.14, 110),
    ParallaxLayer.create(ground, 1.474, -366 * 1.474, 1, 1, 1, Color.WHITE, 0, 0, true),
  ])
  const effects = Effects.create()
  const orbs = StarOrbs.create()
  const d: Demo = {
    r, bg, fairy, fairyIdle: fairy.clips.get('idle')?.frames[0] ?? 0, star, door: doorArt(objects, objectsJson),
    view: { x: 0, y: REST_Y, width: 1440, height: 1080 }, scene: 'party', time: 0, paused: params.has('paused'),
    overlay, frames: 0, effects, party: Party.create(effects), ceremony: makeCeremony(effects, orbs), orbs,
    stream: WandStream.create(), orbDoor: OrbDoor.create(), space: BetweenWorlds.create(),
    player: { x: 0, y: 0, vy: 0, grounded: true, levitating: false, targetY: 0, targetX: null, damped: Damped.create(0),
      dampedX: Damped.create(0) },
    charm: { x: 0, y: -520, excitement: 0, summoned: false, age: 0 }, camY: Damped.create(REST_Y), target: { x: 0, y: 0 },
    exit: { state: 'waiting', stateTime: 0, flash: 0, trailClock: 0 },
  }
  demo = d
  const scene = params.get('scene')
  show(d, SCENES.includes(scene as SceneName) ? (scene as SceneName) : 'party', Number(params.get('t') ?? 0))
  listenToKeys(d)
  exposeHooks(d)
  requestAnimationFrame(tick)
}

// MARK: - The objects atlas (the painted door)

type AtlasJson = { frames: Record<string, { x: number; y: number; w: number; h: number; anchor: number[]; span?: number[]
  mark?: number[] }> }

function part(texture: Texture.Texture, json: AtlasJson, name: string): Part {
  const f = json.frames[name]
  if (!f) throw new Error(`fx demo: the objects atlas has no ${name}`)
  const W = texture.width
  const H = texture.height
  return { u0: f.x / W, v0: f.y / H, u1: (f.x + f.w) / W, v1: (f.y + f.h) / H, w: f.w, h: f.h, ax: f.anchor[0], ay: f.anchor[1],
    sx: f.span?.[0] ?? f.w, sy: f.span?.[1] ?? f.h, mx: f.mark?.[0] ?? 0, my: f.mark?.[1] ?? 0 }
}

function doorArt(texture: Texture.Texture, json: AtlasJson): DoorArt {
  return { texture, frame: part(texture, json, 'door-frame'), left: part(texture, json, 'door-leaf-left'),
    right: part(texture, json, 'door-leaf-right') }
}

/** Swift's `QuadRenderer.atlasPart` (CloudsArt.swift), unrotated. */
function atlasPart(r: Quads.Quads, t: Texture.Texture, f: Part, x: number, y: number, width: number, height: number | null,
  alpha: number, flash: number): void {
  const sx = width / f.sx
  const sy = height === null ? sx : height / f.sy
  Quads.image(r, t, x + (f.w / 2 - f.ax) * sx, y + (f.h / 2 - f.ay) * sy, f.w * sx, f.h * sy, f.u0, f.v0, f.u1, f.v1,
    Color.WHITE, alpha, Blend.alpha, 0, flash)
}

/** `OrbDoor.drawPainted`, copied (see the header). */
function drawPaintedDoor(d: Demo, x: number, y: number): void {
  const door = d.orbDoor
  const art = d.door
  const k = OrbDoor.paintedHeight / art.frame.sy
  const swing = Math.max(0.04, Math.cos(door.open * OrbDoor.Tuning.leafSwing))
  drawLeaf(d, art.left, x, y, k, swing)
  drawLeaf(d, art.right, x, y, k, swing)
  atlasPart(d.r, art.texture, art.frame, x, y, art.frame.sx * k, null, 1, Math.min(0.5, 0.15 * door.hint + 0.35 * door.glare))
}

function drawLeaf(d: Demo, leaf: Part, x: number, y: number, k: number, swing: number): void {
  const door = d.orbDoor
  atlasPart(d.r, d.door.texture, leaf, x + leaf.mx * k, y + leaf.my * k, leaf.sx * k * swing, leaf.sy * k,
    1 - 0.55 * door.open, 0.25 * door.hint)
}

// MARK: - The ceremony's stand-ins

function makeCeremony(effects: Effects.Effects, orbs: StarOrbs.StarOrbs): Ceremony.Ceremony {
  const player: SpectacleProtocols.CeremonyPlayer = {
    x: () => demo?.player.x ?? 0,
    y: () => demo?.player.y ?? 0,
    facing: () => 1,
    grounded: () => demo?.player.grounded ?? true,
    backSocket: (out) => {
      out.x = (demo?.player.x ?? 0) - 25
      out.y = (demo?.player.y ?? 0) - 173
      return out
    },
    levitate: (toY, x) => {
      if (demo === null) return
      const p = demo.player
      if (!p.levitating) {
        p.levitating = true
        p.grounded = false
        Damped.reset(p.damped, p.y)
        Damped.reset(p.dampedX, p.x)
      }
      p.targetY = toY
      p.targetX = x
    },
    release: () => {
      if (demo !== null) demo.player.levitating = false
    },
  }
  const wings: SpectacleProtocols.CeremonyWings = { celebrate: () => {}, flash: () => 0, setFlash: () => {} }
  const ceremonyOrbs: SpectacleProtocols.CeremonyOrbs = {
    escort: (x, y, radius, spin) => StarOrbs.escort(orbs, x, y, radius, spin),
    clearEscort: () => StarOrbs.clearEscort(orbs),
    fling: (x, y, speed) => StarOrbs.fling(orbs, x, y, speed),
  }
  return Ceremony.create(effects, player, wings, ceremonyOrbs)
}

const charm: SpectacleProtocols.CeremonyCharm = {
  x: () => demo?.charm.x ?? 0,
  currentY: () => (demo === null ? 0 : demo.charm.y + 12 * Math.sin(2.2 * demo.charm.age)),
  excitement: () => demo?.charm.excitement ?? 0,
  setExcitement: (v) => {
    if (demo !== null) demo.charm.excitement = v
  },
  summon: () => {
    if (demo !== null) demo.charm.summoned = true
  },
  touchingPlayer: () => {
    if (demo === null) return false
    const c = demo.charm
    const p = demo.player
    return c.summoned && Math.abs(c.x - p.x) < 40 && Math.abs(c.y - (p.y - 160)) < 40
  },
}

function stepPlayer(d: Demo): void {
  const p = d.player
  if (p.levitating) {
    p.y = Damped.follow(p.damped, p.targetY, 0.45, DT)
    if (p.targetX !== null) p.x = Damped.follow(p.dampedX, p.targetX, 0.45, DT)
    return
  }
  if (p.grounded) return
  p.vy += 3600 * DT
  p.y += p.vy * DT
  if (p.y < 0) return
  p.y = 0
  p.vy = 0
  p.grounded = true
}

function stepCharm(d: Demo): void {
  const c = d.charm
  const p = d.player
  c.age += DT
  if (!c.summoned) return
  // A wide lazy sway that narrows, down to her chest (spec 10.11, roughly).
  const k = Math.min(1, 1.6 * DT)
  c.x += (p.x + 90 * Math.sin(3 * c.age) * Math.max(0, 1 - 0.6 * c.age) - c.x) * k
  c.y += (p.y - 160 - c.y) * k
}

// MARK: - Scenes

function show(d: Demo, scene: SceneName, seconds: number): void {
  d.scene = scene
  d.time = 0
  resetScene(d)
  const steps = Math.round(seconds / DT)
  for (let i = 0; i < steps; i++) step(d)
  draw(d)
}

function resetScene(d: Demo): void {
  Effects.update(d.effects, 10) // every particle and spell orb gone
  d.view.x = 0
  Damped.reset(d.camY, REST_Y)
  const p = d.player
  p.x = -150
  p.y = 0
  p.vy = 0
  p.grounded = true
  p.levitating = false
  d.r.clearColor = SKY
  if (d.scene === 'party') Party.start(d.party)
  if (d.scene === 'ceremony') startCeremony(d)
  if (d.scene === 'door') startDoor(d)
}

function startCeremony(d: Demo): void {
  const c = d.charm
  c.x = d.player.x + 170
  c.y = -520
  c.excitement = 0
  c.summoned = false
  c.age = 0
  StarOrbs.clear(d.orbs)
  for (let k = 0; k < 8; k++) StarOrbs.pop(d.orbs, -500 + 80 * k, -560, -500 + 80 * k, -540)
  StarOrbs.roundUp(d.orbs)
  Ceremony.start(d.ceremony, charm, null, () => {})
}

function startDoor(d: Demo): void {
  const door = d.orbDoor
  door.open = 0
  door.hint = 0
  door.glare = 0
  d.exit.state = 'waiting'
  d.exit.stateTime = 0
  d.exit.flash = 0
  d.player.x = -60
}

/** One 120 Hz step of the scene. */
function step(d: Demo): void {
  d.time += DT
  if (d.time >= LENGTH[d.scene]) {
    d.time = 0
    resetScene(d)
  }
  if (d.scene === 'party') Party.update(d.party, DT, d.view)
  if (d.scene === 'ceremony') stepCeremony(d)
  if (d.scene === 'effects') stepEffects(d)
  if (d.scene === 'stream') stepStream(d)
  if (d.scene === 'door') stepDoor(d)
  Effects.headAt(d.effects, d.player.x, d.player.y)
  Effects.update(d.effects, DT)
  Effects.updateMotes(d.effects, DT, d.view)
}

function stepCeremony(d: Demo): void {
  stepPlayer(d)
  stepCharm(d)
  const framing = Ceremony.cameraY(d.ceremony)
  d.view.y = Damped.follow(d.camY, framing ?? REST_Y + 0.3 * d.player.y, 0.35, DT)
  Ceremony.update(d.ceremony, DT, d.view.x, d.view.y, d.view.width, d.view.height)
  StarOrbs.update(d.orbs, DT, d.player.x - 230, d.player.y - 330)
}

/** Her moves, on the beat of a 6 s loop (as tests/game/fx/timelines.ts `herMoves`). */
function stepEffects(d: Demo): void {
  const e = d.effects
  const i = Math.round(d.time / DT)
  const at = (s: number): boolean => i === Math.round(s / DT)
  const x = d.player.x
  if (i % 18 === 0 && d.time < 1) Effects.stepped(e, x, 0, 1, true)
  if (at(0.3)) Effects.jumped(e, x, 0)
  if (at(0.9)) Effects.landed(e, x, 0, 1400)
  if (at(1.2)) Effects.attacked(e, x + 120, -230, 1)
  if (at(1.8)) Effects.cast(e, x + 120, -250, 1)
  if (at(2.6)) Effects.capture(e, x + 120, -220, 1)
  if (at(2.7)) Effects.collect(e, x + 330, -150)
  if (at(3.3)) Effects.hurt(e, x, -180)
  if (at(4.0)) Effects.tookOff(e, x, 0)
  if (d.time > 4 && i % 30 === 0) Effects.flapped(e, x - 25, -173, 1)
  if (at(4.4)) Effects.stomp(e, x + 300, 0)
  if (at(4.6)) Effects.zap(e, x + 420, -100, -1)
  if (at(5.0)) Effects.starGift(e, x + 100, -480)
  if (at(5.3)) Effects.earnBurst(e, x + 300, -400, CHARM)
  if (at(5.5)) Effects.toss(e, x - 250, -260)
  if (i % 4 === 0) Effects.trail(e, x - 230 + 30 * Math.sin(d.time * 3), -330)
}

function stepStream(d: Demo): void {
  const i = Math.floor(d.time / 1)
  const lit = d.time - i < 0.75
  // A letter of the stand-in sentence across the top (150 below the screen top, 130 tall).
  d.target.x = -520 + 260 * i
  d.target.y = -540 + 150 + 65
  const tipX = d.player.x - 110 - d.view.x
  const tipY = d.player.y - 50 - d.view.y
  WandStream.update(d.stream, DT, tipX, tipY, lit ? d.target : null)
}

/** LevelExit's `direct`, simplified: hint, opening, entering, flash, between. */
function stepDoor(d: Demo): void {
  const ex = d.exit
  const door = d.orbDoor
  const p = d.player
  const doorX = 150
  ex.stateTime += DT
  OrbDoor.update(door, DT)
  if (ex.state === 'waiting') {
    door.hint = approach(door.hint, 1, 4 * DT)
    if (ex.stateTime < 0.8) return
    ex.state = 'opening'
    ex.stateTime = 0
    Effects.earnBurst(d.effects, doorX, OrbDoor.middle.y, DOOR_BURST)
    return
  }
  if (ex.state === 'opening') {
    door.hint = approach(door.hint, 0, 4 * DT)
    door.open = smooth(sat(ex.stateTime / 1.4))
    if (ex.stateTime < 1.4) return
    ex.state = 'entering'
    ex.stateTime = 0
    return
  }
  if (ex.state === 'entering') {
    door.open = 1
    door.glare = approach(door.glare, 1, DT)
    p.x = approach(p.x, doorX, 200 * DT)
    if (Math.abs(p.x - doorX) >= 10) return
    ex.state = 'flash'
    ex.stateTime = 0
    Effects.poof(d.effects, p.x, p.y - 150)
    return
  }
  if (ex.state === 'flash') {
    ex.flash = smooth(sat(ex.stateTime / 0.5))
    door.glare = 1
    if (ex.stateTime < 0.5) return
    ex.state = 'between'
    ex.stateTime = 0
    ex.flash = 1
    BetweenWorlds.reset(d.space)
    return
  }
  ex.flash = 1 - smooth(sat(ex.stateTime / 1.4))
  BetweenWorlds.update(d.space, DT)
  p.y = -60 + 28 * Math.sin((2 * Math.PI * ex.stateTime) / 4.4) - 200
  ex.trailClock -= DT
  if (ex.trailClock > 0) return
  ex.trailClock += 0.09
  Effects.trail(d.effects, p.x + 70 * Math.sin(3.1 * d.time), p.y - 120 + 60 * Math.cos(2.3 * d.time))
}

// MARK: - Drawing

function draw(d: Demo): void {
  const r = d.r
  Quads.beginFrame(r)
  d.view.width = Quads.screenWidth(r)
  if (d.scene === 'door' && d.exit.state === 'between') drawBetween(d)
  else drawScene(d)
  Quads.endFrame(r)
  d.frames += 1
  if (d.frames % 15 === 0) updateOverlay(d)
}

const noHoles: { left: number; right: number }[] = []

function drawBeneath(_r: Quads.Quads): void {}

/** The game's world order (FIDELITY-NOTES §10), for what each scene has. */
function drawScene(d: Demo): void {
  const r = d.r
  const v = d.view
  ParallaxBackground.draw(d.bg, r, v, noHoles, drawBeneath)
  if (d.scene === 'door') drawDoor(d)
  if (d.scene === 'party') Party.drawBehind(d.party, r, v)
  if (d.scene === 'ceremony') Ceremony.drawBehind(d.ceremony, r, v)
  if (d.scene === 'ceremony') drawCharm(d)
  Effects.drawShadow(r, d.player.x, 0, 230, null, d.player.grounded ? 0.3 : 0.15)
  if (d.scene === 'ceremony') StarOrbs.draw(d.orbs, r, 1, 'back')
  if (d.scene === 'ceremony' || d.scene === 'effects') drawTwinkle(d)
  drawFairy(d)
  if (d.scene === 'ceremony') StarOrbs.draw(d.orbs, r, 1, 'front')
  Effects.draw(d.effects, r)
  if (d.scene === 'ceremony') Ceremony.drawFront(d.ceremony, r, v)
  if (d.scene === 'party') Party.drawFront(d.party, r, v)
  if (d.scene === 'door') drawFlash(d)
  if (d.scene === 'stream') drawStream(d)
}

function drawFairy(d: Demo): void {
  Quads.sprite(d.r, d.fairy, d.fairyIdle, d.player.x, d.player.y, 1.1)
}

function drawTwinkle(d: Demo): void {
  const p = d.player
  Quads.sprite(d.r, d.star, 0, p.x - 230, p.y - 330 + 10 * Math.sin(2 * d.time), 0.4)
}

/** The wing charm's stand-in: a violet butterfly that grows and glows as it wakes. */
function drawCharm(d: Demo): void {
  // The game equips the wings at contact (the charm is gone); before it the charm is featured.
  const phase = d.ceremony.phase
  if (Ceremony.featured(d.ceremony) === null || !(phase === 'awaken' || phase === 'descend')) return
  const c = d.charm
  const y = charm.currentY()
  const s = 150 * (1 + 0.25 * c.excitement)
  Quads.shape(d.r, Shape.glow, c.x, y, 2.2 * s, 2.2 * s, CHARM_GLOW, 0.5 + 0.3 * c.excitement, Blend.additive, 0.4)
  Quads.shape(d.r, Shape.butterfly, c.x, y, s, s * (0.75 + 0.25 * Math.cos(9 * c.age * (1 + c.excitement))), CHARM, 1)
}

function drawDoor(d: Demo): void {
  const r = d.r
  Quads.beginGlowLayer(r)
  OrbDoor.drawAura(d.orbDoor, r, 150, 0)
  Quads.endGlowLayer(r)
  OrbDoor.draw(d.orbDoor, r, 150, 0)
  drawPaintedDoor(d, 150, 0)
}

/** LevelExit's `drawFlash`, copied (the world package owns it). */
function drawFlash(d: Demo): void {
  const f = d.exit.flash
  if (!(f > 0.002)) return
  const r = d.r
  const v = d.view
  Quads.beginGlowLayer(r)
  Quads.shape(r, Shape.box, v.x, v.y, 1.1 * v.width, 1.1 * v.height, FLASH, f, Blend.alpha, 0)
  Quads.shape(r, Shape.glow, v.x, v.y, 1.6 * v.width, 1.6 * v.width, FLASH_GLOW, 0.8 * f, Blend.additive, 0.2)
  Quads.endGlowLayer(r)
}

/** Between worlds: the space instead of the level, her on top, then the flash. */
function drawBetween(d: Demo): void {
  const r = d.r
  r.clearColor = BetweenWorlds.Tuning.space
  Quads.setViewCamera(r, d.view)
  BetweenWorlds.draw(d.space, r, d.view)
  drawFairy(d)
  Effects.draw(d.effects, r)
  drawFlash(d)
}

/** Screen space: stand-in letters, then the stream (between the sign's backdrop and its letters). */
function drawStream(d: Demo): void {
  const r = d.r
  Quads.setView(r, 0, 0, d.view.width, 1080)
  for (let k = 0; k < 5; k++) {
    Quads.shape(r, Shape.glow, -520 + 260 * k, -325, 120, 120, LETTER, 0.5, Blend.additive, 0.3)
  }
  WandStream.draw(d.stream, r, 1)
}

// MARK: - Driving it

function tick(): void {
  const d = demo
  if (d === null) return
  requestAnimationFrame(tick)
  if (d.paused) return
  step(d)
  step(d)
  draw(d)
}

function listenToKeys(d: Demo): void {
  addEventListener('keydown', (e) => {
    const n = Number(e.key)
    if (n >= 1 && n <= SCENES.length) show(d, SCENES[n - 1], 0)
    if (e.key === ' ') d.paused = !d.paused
    if (e.key === 'r' || e.key === 'R') show(d, d.scene, 0)
    if (e.key === 'ArrowRight') show(d, d.scene, d.time + 0.1)
    if (e.key === 'ArrowLeft') show(d, d.scene, Math.max(0, d.time - 0.1))
  })
}

type Stats = { scene: SceneName; time: number; quads: number; draws: number; glowDraws: number; glowLayers: number
  glowArea: number; particles: number; backend: string }

function stats(d: Demo): Stats {
  const r = d.r
  return { scene: d.scene, time: d.time, quads: r.quadCount, draws: r.drawCount, glowDraws: r.glowDrawCount,
    glowLayers: r.glowLayerCount, glowArea: r.glowCompositeArea, particles: d.effects.particles.count + d.ceremony.big.count,
    backend: r.renderer === null ? 'headless' : MetalContext.backendName(r.renderer) }
}

function exposeHooks(d: Demo): void {
  const w = window as unknown as Record<string, unknown>
  w.__step = (n: number): Stats => {
    for (let i = 0; i < n; i++) {
      step(d)
      step(d)
      draw(d)
    }
    return stats(d)
  }
  w.__fx = {
    show: (scene: SceneName, seconds: number): Stats => {
      d.paused = true
      show(d, scene, seconds)
      return stats(d)
    },
    stats: (): Stats => stats(d),
    play: (): void => {
      d.paused = false
    },
  }
}

function makeOverlay(): HTMLPreElement {
  const pre = document.createElement('pre')
  pre.style.cssText = 'position:fixed;left:8px;bottom:8px;margin:0;padding:6px 10px;font:12px ui-monospace,monospace;'
    + 'color:#fff;background:rgba(20,16,48,0.6);border-radius:8px;pointer-events:none;z-index:10'
  document.body.appendChild(pre)
  return pre
}

function updateOverlay(d: Demo): void {
  const s = stats(d)
  d.overlay.textContent = `fx demo · ${s.scene} ${s.time.toFixed(2)} s · ${s.quads} quads · ${s.draws} draws `
    + `(${s.glowDraws} glow) · ${s.glowLayers} glow layers · ${s.particles} particles · ${s.backend}\n`
    + '1 party  2 ceremony  3 effects  4 stream  5 door · space pause · R restart · ←/→ ±0.1 s'
}
