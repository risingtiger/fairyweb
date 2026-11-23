// Micro-benchmark of the engine's hot loops under Bun (JavaScriptCore, as in Safari):
//   bun tests/engine/core/bench.ts
// Times a full 4 000-particle pool (update + draw), a 1 200-orb swarm update and 1 000
// Terrain.landing calls, each a few thousand times after a full collection, and reports how much
// the JavaScriptCore heap's capacity grew during the run (it grows in 16 kB blocks as garbage piles
// up between collections, so a loop that allocates even a few bytes per iteration shows tens of kB:
// see the control row) and the objects still alive after another full collection (the measuring
// itself leaves a few hundred: see the baseline row).
// `draw` goes through the headless Quads stub (it only counts quads): the renderer's own cost is
// the render package's to measure.
import { heapStats } from 'bun:jsc'
import * as FrameDriver from '../../../src/engine/core/frameDriver'
import { closed } from '../../../src/engine/core/closedRange'
import * as Rng from '../../../src/engine/core/rng'
import * as Span from '../../../src/engine/core/span'
import * as ParticlePool from '../../../src/engine/fx/particlePool'
import * as Swarm from '../../../src/engine/fx/swarm'
import * as Terrain from '../../../src/engine/physics/terrain'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { Blend, Shape } from '../../../src/engine/render/shape'

const ITERATIONS = 3000
const WARMUP = 1000

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(0).padStart(6)} kB`
}

function measure(name: string, run: () => void): void {
  for (let i = 0; i < WARMUP; i++) run()
  Bun.gc(true)
  const before = heapStats()
  const t0 = Bun.nanoseconds()
  for (let i = 0; i < ITERATIONS; i++) run()
  const t1 = Bun.nanoseconds()
  const dirty = heapStats()
  Bun.gc(true)
  const after = heapStats()
  const us = (t1 - t0) / ITERATIONS / 1000
  console.log(
    `${name.padEnd(46)} ${us.toFixed(1).padStart(6)} µs/iteration | ` +
      `heap capacity grew ${kb(dirty.heapCapacity - before.heapCapacity)} during the run, ` +
      `after GC ${kb(after.heapSize - before.heapSize)}, ${(after.objectCount - before.objectCount).toString().padStart(4)} objects`,
  )
}

// The measuring itself (two heapStats records with their per-type tables) leaves a few hundred
// objects: an empty loop shows how many, and the rows below should match it.
let sink = 0
measure('baseline: an empty loop', () => {
  sink++
})
// And a loop that allocates one small array per iteration, to show the method sees it.
const kept: number[][] = [[0]]
measure('control: one [i, i] per iteration', () => {
  kept[0] = [sink, sink++]
})

// 4 000 particles that never die, a quarter of them additive streaks.
const pool = ParticlePool.create(4000)
const forever = ParticlePool.makeSpray({
  count: 100, shape: Shape.sparkle, speed: closed(10, 40), life: closed(1e6, 1e6), size: closed(20, 40), end: closed(5, 10),
  drag: 0.5, gravity: 30, spin: 3, colors: [Color.rgb(255, 120, 220), Color.rgb(120, 220, 255)],
})
const streaks = ParticlePool.makeSpray({
  count: 100, shape: Shape.glow, param: 1, speed: closed(200, 400), life: closed(1e6, 1e6), size: closed(24, 24), end: closed(8, 8),
  drag: 0.1, stretch: 0.035, colors: [Color.WHITE], blend: Blend.additive,
})
for (let i = 0; i < 30; i++) ParticlePool.spray(pool, i * 10, 0, forever)
for (let i = 0; i < 10; i++) ParticlePool.spray(pool, i * 10, 0, streaks)
const r = Quads.create()
measure(`ParticlePool update + draw (${pool.count} particles)`, () => {
  ParticlePool.update(pool, 1 / 120)
  Quads.beginFrame(r)
  ParticlePool.draw(pool, r)
})
if (r.quadCount !== 4000) throw new Error(`expected 4000 quads, drew ${r.quadCount}`)

// The same pool churning: 40 sprayed and as many dying every step.
const churn = ParticlePool.create(4000)
const short = ParticlePool.makeSpray({ count: 40, life: closed(0.5, 1), shine: [Color.WHITE], shineChance: 0.3 })
measure('ParticlePool spray 40 + update + draw (churn)', () => {
  ParticlePool.spray(churn, 0, 0, short)
  ParticlePool.update(churn, 1 / 120)
  Quads.beginFrame(r)
  ParticlePool.draw(churn, r)
})

// 1 200 orbs, swirling between cloud and shape, with turbulence and tilt (every branch).
const swarm = Swarm.create(1200)
const slots = Array.from({ length: 1200 }, (_, i) => ({ x: (i % 40) / 40 - 0.5, y: Math.floor(i / 40) / 30 - 0.5 }))
Swarm.setFormation(swarm, slots)
swarm.scale = 300
swarm.form = 0.7
swarm.flex = 0.6
swarm.jitter = 2
swarm.turbulence = 120
swarm.tilt = 0.2
Swarm.scatter(swarm, 0, 0, 200, 50, Rng.create(3))
let t = 0
measure(`Swarm update (${swarm.count} orbs)`, () => {
  t += 1 / 120
  swarm.anchor.x = 300 * Math.sin(t)
  Swarm.update(swarm, 1 / 120, t)
})

// 1 000 landings on a course with 6 gaps and 20 platforms.
const platforms = Array.from({ length: 20 }, (_, i) => ({ left: i * 300, right: i * 300 + 200, y: -150 - (i % 4) * 100, moved: 1, movedY: i % 2 }))
const terrain = Terrain.create(0, Array.from({ length: 6 }, (_, i) => Span.create(i * 900 + 400, i * 900 + 560)), platforms)
const support = Terrain.makeSupport()
let landed = 0
measure('Terrain.landing × 1000', () => {
  for (let i = 0; i < 1000; i++) {
    if (Terrain.landing(terrain, (i * 6.1) % 6000, -460 + (i % 7) * 70, -440 + (i % 7) * 70, true, support)) landed++
  }
})
if (landed === 0 || sink === 0) throw new Error('nothing ran')

// The frame driver itself: a 60 Hz frame (two steps) of a scene that does nothing.
let clock = 0
const driver = FrameDriver.create(Quads.create(), {
  now: () => clock, requestFrame: () => 0, cancelFrame: () => {}, visibility: null,
})
driver.scene = FrameDriver.withDefaults({ step: () => {}, render: () => {} })
measure('FrameDriver.frame (empty scene, 2 steps)', () => {
  clock += 1 / 60
  FrameDriver.frame(driver, clock)
})
if (driver.loop.stepCount < 2 * ITERATIONS) throw new Error('the driver did not step')
