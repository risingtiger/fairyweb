// The TypeScript clouds against the real Swift ones (swift-golden/main.swift runs the Swift through
// the same calls in the same order on the shipped sheets and atlases; regenerate golden.json with
// `bun tests/game/clouds/swift-golden/generate.ts`, which needs Xcode's `swiftc`):
//
// - the sky camera over a scripted follow (speed, pan, lift, rise, focus, the castle's stage, a
//   `place`), its interpolated projection, a row's world view, `screen` and `row`;
// - the stepping clouds' layout (the level's, without challenges, three other seeds and row counts)
//   and a decoy: EXACT, the generator works in 32 bits as Swift's `Float`s do; a cloud's squash;
// - `Glide` (in and out, and launching), `FreeFlight` under a scripted stick and moving edges,
//   `HoverLoop`'s frames (blinks included) over 20 s: the loop exactly;
// - Twinkle standing, flying up, greeting, landing, pointing, hovering on a moving point, a fight
//   frame turned, a launch: her state and every quad she draws (wings, then her);
// - the dragon flying in, beating, roaring, turned: its state, its strokes, and its quads;
// - the scenery laid out (every piece exactly), its seeds drifting and respawning, the horizon (sky,
//   castles, sea tiles), the pieces and seeds drawn from moving views, the castles' place;
// - the critters over 50 s (arcs, rests, the calm, her landings scaring them): their state, their
//   order, and their quads.
//
// Tolerance: Swift moves things in `Float`s, the port in doubles. A continuous value matches within
// 5e-4 × |expected| or 0.01 absolute; counts, flags, frames and modes exactly. Quads are compared
// float by float (the web renderer stores them as 32-bit floats).
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import type * as Camera from '../../../src/engine/render/camera'
import * as ParallaxBackground from '../../../src/engine/render/parallaxBackground'
import * as Quads from '../../../src/engine/render/quads'
import { QUAD_VEC4S, QUADS_BASE } from '../../../src/engine/render/shaderTypes'
import * as Texture from '../../../src/engine/render/texture'
import * as Assets from '../../../src/game/assets'
import * as CloudCourse from '../../../src/game/clouds/cloudCourse'
import * as CloudsArt from '../../../src/game/clouds/cloudsArt'
import * as Dragon from '../../../src/game/clouds/dragon'
import * as FreeFlight from '../../../src/game/clouds/freeFlight'
import * as Glide from '../../../src/game/clouds/glide'
import * as HoverLoop from '../../../src/game/clouds/hoverLoop'
import * as SkyAtlas from '../../../src/game/clouds/skyAtlas'
import * as SkyCamera from '../../../src/game/clouds/skyCamera'
import * as SkyCritters from '../../../src/game/clouds/skyCritters'
import * as SkyFrameView from '../../../src/game/clouds/skyFrameView'
import * as SkyScenery from '../../../src/game/clouds/skyScenery'
import * as SteppingCloud from '../../../src/game/clouds/steppingCloud'
import * as TwinkleFairy from '../../../src/game/clouds/twinkleFairy'
import * as Controls from '../../../src/game/config/controls'

type Golden = {
  camera: number[][]
  courses: number[][][]
  flights: { glide: number[]; free: number[]; hover: number[] }
  twinkle: number[][]
  dragon: number[][]
  scenery: { pieces: number[][]; start: number[]; frames: number[][]; presence: number[][] }
  critters: number[][]
}
const g = (await Bun.file(`${import.meta.dir}/golden.json`).json()) as Golden
const root = `${import.meta.dir}/../../..`
const dt = GameLoop.dt
const f32 = Math.fround
const challengeRows = new Set([3, 9, 15, 21, 27])

function near(actual: number, expected: number, at: string, tolerance = 5e-4, floor = 0.01): void {
  if (!(Math.abs(actual - expected) <= Math.max(floor, tolerance * Math.abs(expected)))) {
    throw new Error(`${at}: ${actual}, expected ${expected}`)
  }
}
function nearRow(actual: readonly number[], expected: readonly number[], at: string, exact: ReadonlySet<number> = new Set()): void {
  if (actual.length !== expected.length) throw new Error(`${at}: ${actual.length} values, expected ${expected.length}`)
  actual.forEach((v, i) => {
    if (exact.has(i) && v !== expected[i]) throw new Error(`${at}[${i}]: ${v}, expected ${expected[i]}`)
    near(v, expected[i], `${at}[${i}]`)
  })
}
const b = (x: boolean): number => (x ? 1 : 0)

/** The row up to the −9 separator, and the quads after it. */
function split(row: readonly number[]): [number[], number[]] {
  const k = row.indexOf(-9)
  return [row.slice(0, k), row.slice(k + 1)]
}
/** Every quad written since `from`, 16 floats each (the shape byte alone in the last). */
function readQuads(r: Quads.Quads, from = 0): number[] {
  const out: number[] = []
  for (let q = from; q < r.quadCount; q++) {
    const o = (QUADS_BASE + q * QUAD_VEC4S) * 4
    for (let i = 0; i < 15; i++) out.push(r.data[o + i])
    out.push(r.data[o + 15] % 256)
  }
  return out
}
function quadsMatch(actual: readonly number[], expected: readonly number[], at: string): void {
  if (actual.length !== expected.length) throw new Error(`${at}: ${actual.length / 16} quads, expected ${expected.length / 16}`)
  // A quad's size scales its tolerance (a picture 3 000 units wide drifts by more than a hundredth).
  for (let q = 0; q < actual.length; q += 16) {
    const size = Math.max(Math.abs(expected[q + 6]), Math.abs(expected[q + 7]), 1)
    for (let i = 0; i < 16; i++) near(actual[q + i], expected[q + i], `${at} quad ${q / 16}[${i}]`, 5e-4, i >= 4 && i < 8 ? 0.01 + 2e-6 * size : 2e-3)
  }
}
function frameQuads(): Quads.Quads {
  const r = Quads.create(null)
  r.glowLayersEnabled = false
  Quads.beginFrame(r)
  Quads.setView(r, 0, 0, 1440, 1080)
  return r
}

function pngSize(folder: string, name: string): [number, number] {
  const png = new DataView(new Uint8Array(readFileSync(`${root}/assets-src/${folder}/${name}.png`)).buffer)
  return [png.getUint32(16), png.getUint32(20)]
}
function texture(folder: string, name: string): Texture.Texture {
  const [w, h] = pngSize(folder, name)
  return Texture.create(null, name, w, h)
}
async function json(path: string): Promise<Assets.Json> {
  return (await Bun.file(`${root}/assets-src/${path}`).json()) as Assets.Json
}
async function sheet(name: string): Promise<SpriteSheet.SpriteSheet> {
  const file = (await json(`sprites/${name}/${name}.json`)) as unknown as SpriteSheet.SheetFile
  return SpriteSheet.decode(file, texture(`sprites/${name}`, name))
}
async function atlas(name: string): Promise<Assets.Atlas> {
  return { texture: texture(`sprites/${name}`, name), json: await json(`sprites/${name}/${name}.json`) }
}

describe('the clouds against the Swift', () => {
  test('the sky camera, its projection and its views', () => {
    const cam = SkyCamera.create(-1.5, -1160, -1.25)
    const target: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
    const s = SkyFrameView.create(0, 0, 0)
    const f = { x: 0, y: 0, width: 0, height: 0 }
    const v = { x: 0, y: 0, width: 0, height: 0 }
    const p = { x: 0, y: 0 }
    const q = { x: 0, y: 0 }
    const c = { x: 0, y: 0 }
    let k = 0
    for (let i = 0; i < 900; i++) {
      const t = f32(i * f32(dt))
      cam.speed = i < 200 ? 0.6 : i < 400 ? -0.3 : 1.1
      cam.liftTarget = i >= 150 && i < 500 ? 165 : 0
      cam.riseTarget = i >= 450 ? 120 : 0
      cam.panLimit = i >= 600 ? 2600 : SkyCamera.Tuning.panLimit
      cam.focusTarget = -1.25 + 0.004 * i
      if (i === 700) {
        cam.stageTarget.x = 80
        cam.stageTarget.y = -40
        cam.hasStageTarget = true
      }
      if (i > 700) {
        cam.stageTarget.x = 80 + (i - 700)
        cam.stageTarget.y = -40
        cam.hasStageTarget = true
        cam.stageHeight = 1674
      }
      if (i === 820) cam.hasStageTarget = false
      if (i === 350) SkyCamera.place(cam, 2, 300)
      target.x = 900 * Math.sin(0.8 * t)
      target.vx = 720 * Math.cos(0.8 * t)
      SkyCamera.update(cam, dt, target)
      if (i % 3 !== 0) continue
      SkyCamera.sky(cam, 0.5, 1.6, s)
      SkyCamera.frame(cam, 0.5, 1.6, f)
      SkyFrameView.view(s, 1.3, v)
      SkyFrameView.screen(s, -300, -60, 2.2, p)
      SkyFrameView.row(s, p.x, p.y, 2.2, q)
      SkyCamera.centre(cam, c)
      nearRow([i, cam.depth, cam.x, cam.focus, cam.lift, cam.rise, s.x, s.depth, s.lift, s.rise, f.x, f.y, f.width, f.height,
        v.x, v.y, v.width, v.height, p.x, p.y, q.x, q.y, c.x, c.y], g.camera[k], `camera at ${i}`, new Set([0]))
      k += 1
    }
    expect(k).toBe(g.camera.length)
  })

  test('the stepping clouds are laid out exactly as the Swift lays them out; a decoy; a squash', () => {
    const runs: [number, number, Set<number>][] = [[CloudCourse.Tuning.seed, CloudCourse.Tuning.rows, challengeRows],
      [CloudCourse.Tuning.seed, CloudCourse.Tuning.rows, new Set()], [1, 60, new Set([5, 11])], [77, 90, challengeRows],
      [2024, 45, new Set([2, 3, 30])]]
    runs.forEach(([seed, rows, ch], n) => {
      const c = CloudCourse.create(CloudCourse.cloudLookFallback, seed, rows, ch)
      const got = c.clouds.map((s) => [s.row, s.look, s.size, s.x, s.y, s.halfWalk, s.standIn, s.artScale, s.lean, s.left, s.right])
      expect(got.length).toBe(g.courses[n].length)
      got.forEach((row, i) => row.forEach((v, j) => {
        if (v !== f32(g.courses[n][i][j])) throw new Error(`course ${n} cloud ${i}[${j}]: ${v}, expected ${g.courses[n][i][j]}`)
      }))
    })
    const c = CloudCourse.create(CloudCourse.cloudLookFallback, CloudCourse.Tuning.seed, CloudCourse.Tuning.rows, challengeRows)
    const decoy = CloudCourse.decoy(c, 4, 700, -320, 2, f32(1.1), 1)
    expect([decoy.halfWalk, decoy.standIn, decoy.artScale]).toEqual(g.courses[5][0].map(f32))
    const cl = c.clouds[3]
    SteppingCloud.landed(cl, 1500)
    const sq: number[] = []
    for (let i = 0; i < 130; i++) {
      SteppingCloud.update(cl, dt)
      sq.push(SteppingCloud.squash(cl))
    }
    sq.forEach((v, i) => near(v, g.courses[6][0][i], `squash ${i}`, 1e-3, 1e-6))
  })

  test('glides, the free flight and the hover loop', async () => {
    const out = { x: 0, y: 0 }
    const glide: number[] = []
    const a = Glide.create(-200, 40, 500, -300, 1.7, 120)
    for (let i = 0; i < 220; i++) {
      Glide.step(a, dt, out)
      glide.push(out.x, out.y, b(Glide.done(a)))
    }
    const l = Glide.create(0, 0, -900, -100, 3.2, 160, true)
    for (let i = 0; i < 400; i++) {
      Glide.step(l, dt, out)
      glide.push(out.x, out.y, b(Glide.done(l)))
    }
    glide.forEach((v, i) => (i % 3 === 2 ? expect(v).toBe(g.flights.glide[i]) : near(v, g.flights.glide[i], `glide ${i}`)))

    const input = InputState.create(Controls.ACTION_COUNT)
    const A = Controls.Action
    const S = InputState.InputSource
    const f = FreeFlight.create(950, 5200)
    out.x = 300
    out.y = -200
    for (let i = 0; i < 720; i++) {
      const now = i * dt
      InputState.set(input, A.left, i < 150 || (i > 400 && i < 470), S.script, 1, now)
      InputState.set(input, A.right, i >= 200 && i < 300, S.script, 1, now)
      InputState.set(input, A.jump, i >= 250 && i < 330, S.script, 1, now)
      InputState.set(input, A.down, i >= 500 && i < 600, S.touch, 0.6, now)
      InputState.set(input, A.forward, i >= 600 && i < 650, S.touch, 0.4, now)
      FreeFlight.step(f, out.x, out.y, i % 97 === 5 ? null : input, dt, -700 + 0.5 * i, 700, -500, 480, out)
      nearRow([out.x, out.y, f.velocity.x, f.velocity.y], g.flights.free.slice(i * 4, i * 4 + 4), `free flight ${i}`)
    }

    const hover = HoverLoop.create(await sheet('pip-hover'), 405)
    if (hover === null) throw new Error('pip-hover has no loop')
    const frames: number[] = []
    for (let i = 0; i < 2400; i++) {
      HoverLoop.step(hover, dt)
      frames.push(HoverLoop.frame(hover))
    }
    expect(frames).toEqual(g.flights.hover)
  })

  test('Twinkle: her moves and every quad she draws', async () => {
    const t = TwinkleFairy.create(await sheet('twinkle'), await sheet('twinkle-wings'), await sheet('twinkle-fight'))
    TwinkleFairy.put(t, 100, 0, 1)
    let k = 0
    for (let i = 0; i < 1500; i++) {
      if (i === 60) TwinkleFairy.fly(t, 500, -320, 1.8, 110)
      if (i === 320) {
        t.greeting = true
        t.talking = true
      }
      if (i === 420) t.greeting = false
      if (i === 450) TwinkleFairy.land(t, 80, 0, 2.3, 70, 1)
      if (i === 800) t.pointing = true
      if (i === 900) {
        t.pointing = false
        TwinkleFairy.hover(t, 300, -200)
      }
      if (i === 1100) t.fightFrame = 2
      if (i === 1300) {
        TwinkleFairy.place(t, 260, -150)
        TwinkleFairy.fly(t, -400, -600, 2.0, 180, true)
      }
      if (i > 900 && i < 1300) TwinkleFairy.hover(t, 300 + (i - 900), -200)
      TwinkleFairy.update(t, dt)
      if (i % 4 !== 0) continue
      const r = frameQuads()
      TwinkleFairy.draw(t, r, 0.5, i >= 1100 ? f32(0.002 * f32(i - 1100)) : 0)
      const [state, quads] = split(g.twinkle[k])
      nearRow([i, t.x, t.y, t.facing, b(t.flying), b(TwinkleFairy.moving(t))], state, `Twinkle at ${i}`, new Set([0, 3, 4, 5]))
      quadsMatch(readQuads(r), quads, `Twinkle at ${i}`)
      k += 1
    }
    expect(k).toBe(g.twinkle.length)
  })

  test('the dragon flies in, beats its wings, roars: its state and its quads', async () => {
    const d = Dragon.create(await sheet('dragon'))
    Dragon.approach(d, 1400, -900, 0.22, 600, -500, 6)
    let k = 0
    for (let i = 0; i < 1100; i++) {
      if (i === 780) Dragon.roar(d)
      if (i === 1000) d.facing = 1
      Dragon.update(d, dt)
      if (i % 4 !== 0) continue
      const r = frameQuads()
      Dragon.draw(d, r, 0.5)
      const [state, quads] = split(g.dragon[k])
      nearRow([i, d.x, d.y, d.size, d.strokes, b(Dragon.arrived(d)), b(Dragon.roaring(d))], state, `dragon at ${i}`,
        new Set([0, 4, 5, 6]))
      quadsMatch(readQuads(r), quads, `dragon at ${i}`)
      k += 1
    }
    expect(k).toBe(g.dragon.length)
  })

  test('the scenery: its layout exactly, the seeds drifting, the horizon, pieces and seeds drawn', async () => {
    const textures = new Map<string, Texture.Texture>()
    for (const n of [CloudsArt.sky, CloudsArt.castles, ...CloudsArt.seas]) textures.set(n, texture(CloudsArt.sceneFolder, n))
    const atlases = new Map([[CloudsArt.things, await atlas(CloudsArt.things)]])
    const data = new Map([[CloudsArt.manifest, await json('scenes/clouds/clouds.json')]])
    const assets = Assets.create(ParallaxBackground.create([]), null, null, null, null, [], null, null, textures, new Map(), atlases, data)
    const course = CloudCourse.create(CloudCourse.cloudLookFallback, CloudCourse.Tuning.seed, CloudCourse.Tuning.rows, challengeRows)
    const s = SkyScenery.create(assets, course)
    const pieces = s.pieces.map((p) => [p.frame.u0, p.frame.v0, p.frame.u1, p.frame.v1, p.frame.w, p.frame.h, p.frame.anchor.x,
      p.frame.anchor.y, p.x, p.y, p.depth, p.scale, p.alpha, p.bobPhase])
    expect(pieces.length).toBe(g.scenery.pieces.length)
    pieces.forEach((row, i) => row.forEach((v, j) => {
      const want = g.scenery.pieces[i][j]
      // The frame's uv is a Float division on iOS, a double one here; the rest is laid out in Float.
      if (j < 4) near(v, want, `piece ${i}[${j}]`, 1e-6, 1e-7)
      else if (f32(v) !== f32(want)) throw new Error(`piece ${i}[${j}]: ${v}, expected ${want}`)
    }))
    const seedsNow = (): number[] => [...s.seeds.flatMap((d) => [d.x, d.y, d.depth, d.vx, d.vy, d.phase, d.size]), ...s.seedOrder]
    nearRow(seedsNow(), g.scenery.start, 'the seeds at the start')
    const presence: number[][] = []
    for (let x = -0.5; x < 9; x += 0.25) presence.push([SkyScenery.presence(x), SkyScenery.haze(x)])
    presence.forEach((p, i) => nearRow(p, g.scenery.presence[i], `presence ${i}`))

    let camDepth = f32(-1.5)
    let k = 0
    for (let i = 0; i < 1800; i++) {
      camDepth = f32(camDepth + f32(0.5 * f32(dt)))
      SkyScenery.update(s, dt, camDepth)
      if (i % 30 !== 0) continue
      const view = SkyFrameView.create(400 * Math.sin(f32(0.003 * i)), camDepth, i % 60 === 0 ? 1440 : 1920, i > 900 ? 165 : 0,
        i > 1200 ? 80 : 0)
      const r = frameQuads()
      SkyScenery.drawHorizon(s, r, view)
      const horizon = r.quadCount
      for (let p = 0; p < s.pieces.length; p++) if (Math.abs(s.pieces[p].depth - view.depth) < 8) SkyScenery.drawPiece(s, r, p, view)
      const piecesEnd = r.quadCount
      for (const p of s.seedOrder) SkyScenery.drawSeed(s, r, p, view)
      const c = SkyScenery.castlesOnScreen(s, view)
      const [state, quads] = split(g.scenery.frames[k])
      nearRow([i, view.x, view.depth, view.screenWidth, view.lift, view.rise, c.x, c.y, horizon, piecesEnd, ...seedsNow()], state,
        `scenery at ${i}`, new Set([0, 8, 9, ...s.seedOrder.map((_, n) => 10 + 7 * s.seeds.length + n)]))
      quadsMatch(readQuads(r), quads, `scenery at ${i}`)
      k += 1
    }
    expect(k).toBe(g.scenery.frames.length)
  })

  test('the critters: arcs, rests, the calm and her landings; their order and their quads', async () => {
    const course = CloudCourse.create(CloudCourse.cloudLookFallback, CloudCourse.Tuning.seed, CloudCourse.Tuning.rows, challengeRows)
    const things = SkyAtlas.create(await atlas(CloudsArt.things))
    const c = SkyCritters.create(things, course, -1.5)
    let camDepth = f32(-1.5)
    let k = 0
    const view = SkyFrameView.create(0, 0, 0)
    for (let i = 0; i < 6000; i++) {
      camDepth = f32(camDepth + f32((i % 1000 < 600 ? 0.25 : 0) * f32(dt)))
      view.x = 300 * Math.sin(f32(0.0011 * i))
      view.depth = camDepth
      view.screenWidth = 1440 + (i % 3) * 120
      view.lift = i > 3000 ? 165 : 0
      c.calm = i >= 2000 && i < 2600
      if (i % 700 === 350) {
        const n = Math.min(course.clouds.length - 1, Math.ceil(camDepth) + 2)
        SkyCritters.herLanding(c, course.clouds[n], course.clouds[n].x + 50, view)
      }
      SkyCritters.update(c, dt, view)
      if (i % 10 !== 0) continue
      const r = frameQuads()
      for (const n of c.order) SkyCritters.draw(c, r, n, view, 0.5)
      const mode = (m: SkyCritters.Mode): number => (m === 'away' ? 0 : m === 'arc' ? 1 : 2)
      const state = [i, camDepth, ...c.critters.flatMap((x) => [x.kind, mode(x.mode), x.depth, x.x, x.y, x.shown, x.facing, x.cloud,
        x.wait, x.modeTime]), ...c.order]
      const [want, quads] = split(g.critters[k])
      const exact = new Set([0])
      for (let n = 0; n < c.critters.length; n++) for (const j of [0, 1, 6, 7]) exact.add(2 + 10 * n + j)
      for (let n = 0; n < c.order.length; n++) exact.add(2 + 10 * c.critters.length + n)
      // Their flutter (y) rides `sin(4.5 × phase)`, and `phase` is a double here (PORTING §5: a phase
      // that only feeds `sin`), a `Float` adding 1/120 each step on iOS: over a long arc the two drift
      // apart by up to a few thousandths of a radian, so y (and the quad's y) gets half a unit.
      const flutter = new Set<number>()
      for (let n = 0; n < c.critters.length; n++) flutter.add(2 + 10 * n + 4)
      state.forEach((v, j) => {
        if (exact.has(j) && v !== want[j]) throw new Error(`critters at ${i}[${j}]: ${v}, expected ${want[j]}`)
        if (flutter.has(j)) near(v, want[j], `critters at ${i}[${j}]`, 0, 0.5)
        else near(v, want[j], `critters at ${i}[${j}]`)
      })
      expect(state.length).toBe(want.length)
      const got = readQuads(r)
      expect(got.length).toBe(quads.length)
      got.forEach((v, j) => near(v, quads[j], `critters at ${i} quad ${j >> 4}[${j & 15}]`, 5e-4, (j & 15) === 5 ? 0.5 : 2e-3))
      k += 1
    }
    expect(k).toBe(g.critters.length)
  })
})
