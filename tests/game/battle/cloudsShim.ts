// `Glide` and `HoverLoop` (TwinkleFairy.swift) for the battle tests while the clouds' own ports
// are still skeletons: installed over clouds/glide and clouds/hoverLoop only when their bodies are
// `notPorted`, so once the clouds land these tests run on the real modules. A line-by-line port of
// the Swift (the golden harness compiles that Swift), the clocks counted in 32 bits as PORTING §5
// says.
import { mock } from 'bun:test'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import { closed } from '../../../src/engine/core/closedRange'
import { f32, f32Add, lerp, sat, smooth } from '../../../src/engine/core/math'
import type { Vec2 } from '../../../src/engine/core/math'
import * as Rng from '../../../src/engine/core/rng'
import * as Glide from '../../../src/game/clouds/glide'
import * as HoverLoop from '../../../src/game/clouds/hoverLoop'

function ported(probe: () => unknown): boolean {
  try {
    probe()
    return true
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Not ported yet')) return false
    throw e
  }
}

type ShimGlide = Glide.Glide

const glide = {
  create(fromX: number, fromY: number, toX: number, toY: number, time: number, arc = 0, launch = false): ShimGlide {
    return { from: { x: fromX, y: fromY }, to: { x: toX, y: toY }, time: f32(Math.max(time, 0.001)), arc, launch, t: 0 }
  },
  u(g: ShimGlide): number {
    return sat(g.t / g.time)
  },
  done(g: ShimGlide): boolean {
    return g.t >= g.time
  },
  point(g: ShimGlide, out: Vec2): Vec2 {
    const u = glide.u(g)
    const e = g.launch ? u * u : smooth(u)
    out.x = lerp(g.from.x, g.to.x, e)
    out.y = lerp(g.from.y, g.to.y, e) - g.arc * Math.sin(Math.PI * u)
    return out
  },
  step(g: ShimGlide, dt: number, out: Vec2): Vec2 {
    g.t = f32Add(g.t, dt)
    return glide.point(g, out)
  },
}

type ShimLoop = HoverLoop.HoverLoop & { t: number; blinkAt: number; blinking: boolean; rng: Rng.Rng }
const blinkEvery = closed(2.5, 5.5)

const hoverLoop = {
  fps: 8,
  blinkEvery,
  create(sheet: SpriteSheet.SpriteSheet | null, seed: number): HoverLoop.HoverLoop | null {
    if (sheet === null) return null
    const frames: number[] = []
    for (let i = 1; i <= 8; i++) {
      const f = SpriteSheet.frame(sheet, `hover-${i}`)
      if (f !== null) frames.push(f)
    }
    const blink = SpriteSheet.frame(sheet, 'hover-blink')
    if (frames.length !== 8 || blink === null) return null
    const rng = Rng.create(seed)
    const loop: ShimLoop = { frames, blink, t: 0, blinkAt: f32(Rng.range(rng, 2.5, 5.5)), blinking: false, rng }
    return loop
  },
  frame(h: HoverLoop.HoverLoop): number {
    const l = h as ShimLoop
    const i = index(l)
    return i === 0 && l.blinking ? l.blink : l.frames[i]
  },
  step(h: HoverLoop.HoverLoop, dt: number): void {
    const l = h as ShimLoop
    const was = index(l)
    l.t = f32Add(l.t, dt)
    if (index(l) !== 0 || was === 0) return
    l.blinking = l.t >= l.blinkAt
    if (l.blinking) l.blinkAt = f32(l.t + Rng.range(l.rng, 2.5, 5.5))
  },
}

function index(l: ShimLoop): number {
  return Math.trunc(f32(l.t * 8)) % l.frames.length
}

/** True when the shims were needed (the clouds' modules are still skeletons). */
export function installCloudsShim(): boolean {
  let used = false
  if (!ported(() => Glide.create(0, 0, 1, 1, 1))) {
    mock.module('../../../src/game/clouds/glide', () => glide)
    used = true
  }
  if (!ported(() => HoverLoop.create(null, 1))) {
    mock.module('../../../src/game/clouds/hoverLoop', () => hoverLoop)
    used = true
  }
  return used
}
