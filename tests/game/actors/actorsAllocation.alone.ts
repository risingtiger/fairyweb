// Port of FairyWingsTests/ActorsAllocationTests.swift: once warmed up, a frame of the actors (the
// fairy with wings, the elf following, Twinkle, the charm, and drawing them all) allocates
// nothing (docs/PORTING.md §4). The Swift frame also runs the meadow's obstacle course and the
// left wall; those modules belong to the world package, so here the terrain has gaps and one
// gliding platform of its own. A second phase drives the cutscene paths the Swift test does not
// reach: levitate / carry / perform, the elf leading, flying, hopping and tossing, the charm
// summoned and excited, the wings celebrating and drawn from a root, the elf drawn from another
// sheet, and every move firing its event.
//
// How (as tests/engine/render/allocation.test.ts): after a full collection, JSC's `heapCapacity`
// grows with every block the allocator takes and only shrinks at the next collection, so it counts
// what a window of frames allocated. The median of five windows of 20 000 frames must be 0: an
// allocation on the frame path shows in every window, while work left running by other test
// files (timers, promises) can add to one or two of them, and a collection that runs mid-window
// can zero one or two, when the whole suite runs. Windows of
// 2 000 frames were too short: one small object a frame could hide in the free cells a collection
// leaves (measured windows [0, 16384, 0, 0, 0]); over 20 000 frames it shows in every window
// (about 600 KB each). A control runs the same frames plus one small object each and must fail.
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Span from '../../../src/engine/core/span'
import type { Vec2 } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import * as Terrain from '../../../src/engine/physics/terrain'
import * as Camera from '../../../src/engine/render/camera'
import * as Quads from '../../../src/engine/render/quads'
import * as Texture from '../../../src/engine/render/texture'
import * as ElfMove from '../../../src/game/actors/elfMove'
import * as Npc from '../../../src/game/actors/npc'
import * as Player from '../../../src/game/actors/player'
import * as Sidekick from '../../../src/game/actors/sidekick'
import * as StarFace from '../../../src/game/actors/starFace'
import * as Controls from '../../../src/game/config/controls'
import * as WingCharm from '../../../src/game/prizes/wingCharm'
import * as Wings from '../../../src/game/prizes/wings'
import * as WingStyle from '../../../src/game/prizes/wingStyle'

/** A sheet decoded from the game's JSON over a small stand-in texture. */
async function sheet(stem: string): Promise<SpriteSheet.SpriteSheet> {
  const json = (await Bun.file(new URL(`../../../assets-src/${stem}.json`, import.meta.url)).json()) as SpriteSheet.SheetFile
  return SpriteSheet.decode(json, Texture.create(null, stem, 64, 64))
}

/** A platform gliding back and forth over the widest gap (stands in for the course's island). */
type Glider = { left: number; right: number; y: number; moved: number; movedY: number; t: number }

function glide(p: Glider, dt: number): void {
  p.t += dt
  const x = 700 + 300 * Math.sin(p.t * 0.8)
  p.moved = x - 185 - p.left
  p.left = x - 185
  p.right = x + 185
}

/** The median of five windows of 20 000 frames, each after a full collection: how far `heapCapacity` grew. */
function measure(frame: (f: number) => void, first: number): number {
  const windows: number[] = []
  for (let w = 0; w < 5; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 20_000; i++) frame(first + w * 20_000 + i)
    windows.push(heapStats().heapCapacity - before)
  }
  windows.sort((a, b) => a - b)
  return windows[2]
}

/** Where the control's per-frame object goes (so it cannot be optimised away). */
const sink: { v: unknown } = { v: null }

test('a frame of actors allocates nothing', async () => {
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 64, 48)
  const fairy = await sheet('sprites/fairy/fairy')
  const elfIdle = await sheet('sprites/elf/elf')
  const elfMoves = await sheet('sprites/elf/elf-moves')
  const starSheet = await sheet('sprites/star/star')
  const purple = await sheet('sprites/wings-purple/wings-purple')
  const rainbow = await sheet('sprites/wings/wings')
  const arts: (Wings.Art | null)[] = [{ sheet: purple, frame: 0 }, { sheet: rainbow, frame: 0 }]

  const island: Glider = { left: 515, right: 885, y: -160, moved: 0, movedY: 0, t: 0 }
  const terrain = Terrain.create(0, [Span.create(150, 330), Span.create(450, 950), Span.create(1500, 1660)], [island])
  const player = Player.createSheet(fairy)
  Player.reset(player, 0, 0, 1)
  let events = 0
  let tipSum = 0
  player.events = Player.playerEventsWithDefaults({
    playerJumped: () => { events += 1 },
    playerLanded: (_p, impact) => { tipSum += impact },
    playerStepped: () => { events += 1 },
    playerAttacked: (_p, x, y) => { tipSum += x + y },
    playerCaptured: (_p, x, y) => { tipSum += x + y },
    playerCast: (_p, x, y) => { tipSum += x + y },
    playerHurt: (_p, x, y) => { tipSum += x + y },
    playerTookOff: () => { events += 1 },
    playerTired: () => { events += 1 },
  })
  const elf = Npc.createSheets(-300, 1, terrain, elfIdle, elfMoves)
  const star = Sidekick.create(starSheet)
  Sidekick.reset(star, player)
  star.onTrail = (x, y) => { tipSum += x + y }
  const wings = Wings.create(arts)
  Wings.earn(wings, 'purple')
  wings.onFlap = (x, y, f) => { tipSum += x + y + f }
  const charm = WingCharm.create(WingStyle.purple, 270, -740, arts[0])
  charm.onCollected = () => { events += 1 }
  const input = InputState.create(Controls.ACTION_COUNT)
  const camera = Camera.create()
  const target: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
  const view: Camera.CameraView = { x: 0, y: 0, width: 0, height: 0 }
  const layers: Npc.Layers = { under: null, underOpacity: 0, topOpacity: 1 }
  const point: Vec2 = { x: 0, y: 0 }
  const reachables: Terrain.Reachable[] = [{ x: 300, centreY: -160, halfWidth: 40, isActive: true }]
  const dt = GameLoop.dt
  let now = 0

  /** Normal play: walking right, jumping and flying with the purple wings, everyone following. */
  const playStep = (k: number): void => {
    InputState.set(input, Controls.Action.right, true, InputState.InputSource.script, 1, now)
    InputState.set(input, Controls.Action.jump, k % 40 < 20, InputState.InputSource.script, 1, now)
    InputState.set(input, Controls.Action.attack, k % 300 === 7, InputState.InputSource.script, 1, now)
    InputState.set(input, Controls.Action.capture, k % 300 === 107, InputState.InputSource.script, 1, now)
    InputState.set(input, Controls.Action.cast, k % 300 === 207, InputState.InputSource.script, 1, now)
    InputState.set(input, Controls.Action.hurt, k % 900 === 450, InputState.InputSource.script, 1, now)
    Player.setFlight(player, Wings.flight(wings))
    Player.step(player, dt, now, input, terrain)
    Player.clampLeft(player, -1000)
    if (player.y > 600) Player.reset(player, 0, 0, 1) // fell down a gap: the course's rescue, roughly
    Wings.update(wings, dt, player)
    Npc.setGreeting(elf, true)
    elf.herIdle = player.idleTime
    Npc.follow(elf, player, null, dt)
    Npc.update(elf, dt)
    Sidekick.update(star, dt, player)
    WingCharm.update(charm, dt, player)
  }

  /** A cutscene: magic carries her, the elf leads, flies and hops, the charm comes down. */
  const cutsceneStep = (k: number): void => {
    if (k % 600 < 300) {
      Player.levitate(player, -430, k % 200 < 100 ? player.x + 50 : null)
    } else {
      Player.carry(player, player.x + 2, -300 + 40 * Math.sin(k * 0.05), 240, 0)
    }
    if (k % 120 === 0) Player.perform(player, k % 240 === 0 ? 'attack' : 'hurt')
    if (k % 120 === 60) Player.perform(player, 'fly')
    Player.walk(player, null)
    Player.step(player, dt, now, null, terrain)
    Wings.celebrate(wings, k % 500 < 250)
    Wings.update(wings, dt, player)
    if (k % 900 < 300) {
      Npc.lead(elf, player, player.x + 1200, dt, 1440)
    } else if (k % 900 < 600) {
      Npc.flyTo(elf, player.x - 200, -300 + 100 * Math.sin(k * 0.02), dt, 700)
    } else if (k % 150 === 0) {
      Npc.hop(elf, 600, 2600)
    } else if (k % 150 === 75) {
      Npc.toss(elf)
    }
    Npc.talk(elf, k % 400 < 200)
    Npc.update(elf, dt)
    if (k % 700 === 0) Sidekick.react(star, StarFace.StarFace.ouch, 0.5, StarFace.StarFace.cheer, 0.4)
    star.talking = k % 300 < 150
    Sidekick.update(star, dt, player)
    charm.excitement = k % 400 < 200 ? 1 : 0
    WingCharm.update(charm, dt, k % 2 === 0 ? player : null)
    Player.nearestInFront(player, reachables)
    Player.wandTip(player, player.rig.cast, point)
    Player.chest(player, point)
    Npc.handPoint(elf, point)
    Npc.backPoint(elf, point)
  }

  const frame = (f: number): void => {
    const cutscene = f % 1200 >= 900
    if (f % 1200 === 0) {
      Player.reset(player, 0, 0, 1)
      Player.release(player)
      Npc.reset(elf, -300, 1)
      WingCharm.emerge(charm, 270, -200, -740)
    }
    if (f % 1200 === 900) {
      Npc.startLead(elf)
      WingCharm.summon(charm, player)
      if (f % 2400 === 900) Wings.cycle(wings) // the rainbow pair (or put away) half the time
    }
    if (f % 1200 === 1199) {
      Player.release(player)
      Npc.play(elf, ElfMove.ElfMove.walk)
      Npc.stand(elf)
    }
    for (let s = 0; s < 2; s++) {
      now += dt
      const k = f * 2 + s
      glide(island, dt)
      if (cutscene) {
        cutsceneStep(k)
      } else {
        playStep(k)
      }
      target.x = player.x
      target.y = player.y
      target.vx = player.vx
      target.facing = player.facing
      target.flying = player.flying
      Camera.update(camera, dt, target)
    }
    InputState.clearEdges(input)
    Quads.beginFrame(r)
    Camera.frame(camera, 0.5, 4 / 3, view)
    Quads.setViewCamera(r, view)
    WingCharm.draw(charm, r, 0.5)
    Npc.drawShadow(elf, r, 0.5)
    Npc.draw(elf, r, 0.5)
    Npc.layers(elf, layers)
    if (cutscene) Npc.drawSheet(elf, r, 0.5, elfMoves, 3)
    Player.updatePose(player, 0.5, Wings.bodyLift(wings, player))
    Player.drawShadow(player, r, terrain)
    Sidekick.updatePose(star, 0.5)
    Sidekick.draw(star, r)
    Wings.draw(wings, r, player, cutscene ? 0.3 : 0)
    if (cutscene) Wings.drawRoot(wings, r, player.x, player.y - 200, 0.5, -1, 0.8, 0.1, 0.2, 0.15)
    Player.drawBody(player, r)
    Player.backSocket(player, point)
    Player.wandSocket(player, point)
    Player.backPoint(player, point)
    Player.socketPoint(player, point.x, point.y, 3, 4, point)
    Npc.backPointAlpha(elf, 0.5, point)
    Quads.endFrame(r)
  }

  for (let f = 0; f < 2400; f++) frame(f) // warm up: JIT, both phases, both wing styles
  const growth = measure(frame, 2400)
  expect(events).toBeGreaterThan(0)
  expect(Number.isFinite(tipSum)).toBe(true)
  expect(r.quadCount).toBeGreaterThan(10) // she, her wings, the elf, Twinkle and the charm drew
  expect(growth).toBe(0)

  // The control: the same frames plus one small object each must be caught.
  const leaky = (f: number): void => {
    frame(f)
    sink.v = { f }
  }
  for (let f = 0; f < 2400; f++) leaky(102_400 + f)
  expect(measure(leaky, 104_800)).toBeGreaterThan(0)
}, 60_000)
