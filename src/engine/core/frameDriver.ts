// Port of FairyWings/Engine/Core/FrameDriver.swift
// The iOS driver is the MTKView's delegate; this one runs from `requestAnimationFrame`. The Metal
// command buffer, drawable and present are the renderer's business here (`Quads.endFrame`), there
// is no GPU timing on the web (`gpuMilliseconds` is gone), and a hidden tab makes the loop forget
// its time history.
import * as Quads from '../render/quads'
import * as GameLoop from './gameLoop'
import * as PresentClock from './presentClock'

/**
 * A game (or demo) the frame driver runs. Everything happens in this order every displayed frame:
 * `frameBegan` → `step` × n → `render` → `frameEnded`. Build one with `withDefaults`, which fills
 * the two optional hooks with no-ops (the Swift protocol extension's defaults).
 */
export type GameScene = {
  /** Once per displayed frame before the steps: poll input here (`InputSystem.beginFrame`). */
  frameBegan: (loop: GameLoop.GameLoop, frameDt: number) => void
  /** One fixed 1/120 s simulation step; `now` is the simulated clock (seconds). */
  step: (dt: number, now: number) => void
  /** Draw the frame: `alpha` blends between the previous and the latest step. */
  render: (r: Quads.Quads, alpha: number) => void
  /** Once per displayed frame after rendering (`InputSystem.endFrame`). */
  frameEnded: () => void
}

/** What `withDefaults` takes: `step` and `render` are required, the hooks optional. Load time. */
export type GameSceneParts = {
  frameBegan?: GameScene['frameBegan']
  step: GameScene['step']
  render: GameScene['render']
  frameEnded?: GameScene['frameEnded']
}

/** The numbers for the stats overlay, refreshed every frame (averages over about half a second). */
export type FrameStats = {
  /** Displayed frames per second. */
  fps: number
  /** CPU per frame: simulation + building quads + submitting them, milliseconds. */
  cpuMilliseconds: number
  /** Of that, the simulation steps alone. */
  simMilliseconds: number
  /** The last frame's CPU and simulation time alone (not averaged), milliseconds: for peaks. */
  frameCpuMilliseconds: number
  frameSimMilliseconds: number
  quads: number
  draws: number
  glowDraws: number
  glowLayers: number
  /** Screen area the glow-layer composites blended, in screens. */
  glowArea: number
  droppedQuads: number
  /** Drawable size in pixels and the render-scale knob: the renderer fills these, the driver never does. */
  drawableWidth: number
  drawableHeight: number
  renderScale: number
  /** Simulation steps run last frame. */
  steps: number
}

/** The part of `document` the driver uses (injectable so tests can fake a hidden tab). */
export type VisibilitySource = {
  readonly visibilityState: DocumentVisibilityState
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

/** The browser services the driver needs, injectable so its logic runs under `bun test`. */
export type Host = {
  /** Wall clock, seconds (`performance.now() / 1000`). */
  now: () => number
  /** `requestAnimationFrame`. */
  requestFrame: (callback: () => void) => number
  /** `cancelAnimationFrame`. */
  cancelFrame: (handle: number) => void
  /** Where `visibilitychange` comes from; null = never hidden. */
  visibility: VisibilitySource | null
}

/** Tunables. */
export const Tuning = {
  /** Seconds over which the stats are averaged. */
  statsWindow: 0.5,
  /** With `logsDisplayRate`, a line this often, seconds. */
  displayRateEvery: 1,
} as const

/** What the `[fps]` line measures here: frames drawn (the web has no present times). */
const RATE_SOURCE = 'drawn (web: no present times)'

/** Runs a `GameScene` once per animation frame and keeps `stats` for the overlay. */
export type FrameDriver = {
  readonly renderer: Quads.Quads
  readonly loop: GameLoop.GameLoop
  /** What runs. Set before `start`. */
  scene: GameScene | null
  /** Latest stats. The driver writes every field except the drawable size and render scale. */
  readonly stats: FrameStats
  /**
   * Logs once a second the rate frames were drawn (`[fps] …`). Diagnostic only. The iOS line
   * measures present times; the web has none, so this counts frames as the iOS simulator does.
   */
  logsDisplayRate: boolean
  readonly host: Host
  /** True between `start` and `stop`. Read only. */
  running: boolean
  // Private.
  accFrames: number
  accCPU: number
  accSim: number
  accStart: number
  lastFrame: number
  rateLoggedAt: number
  readonly presentClock: PresentClock.PresentClock
  handle: number
  readonly tick: () => void
  readonly onVisibility: () => void
}

const rateWindow = PresentClock.makeWindow()

/** Fills the optional hooks with no-ops. Load time. */
export function withDefaults(parts: GameSceneParts): GameScene {
  return {
    frameBegan: parts.frameBegan ?? noFrameBegan,
    step: parts.step,
    render: parts.render,
    frameEnded: parts.frameEnded ?? noFrameEnded,
  }
}

function noFrameBegan(_loop: GameLoop.GameLoop, _frameDt: number): void {}

function noFrameEnded(): void {}

/** The real browser: `performance.now`, `requestAnimationFrame`, `document`. Tests pass their own `Host`. */
export function browserHost(): Host {
  return {
    now: () => performance.now() / 1000,
    requestFrame: (callback) => requestAnimationFrame(callback),
    cancelFrame: (handle) => cancelAnimationFrame(handle),
    visibility: document,
  }
}

/** Makes the driver for a renderer. Nothing runs until `start` (or `frame` by hand). */
export function create(renderer: Quads.Quads, host: Host = browserHost()): FrameDriver {
  const d: FrameDriver = {
    renderer, loop: GameLoop.create(), scene: null, stats: makeStats(), logsDisplayRate: false, host, running: false,
    accFrames: 0, accCPU: 0, accSim: 0, accStart: 0, lastFrame: 0, rateLoggedAt: 0,
    presentClock: PresentClock.create(), handle: 0,
    tick: () => tick(d),
    onVisibility: () => visibilityChanged(d),
  }
  return d
}

function makeStats(): FrameStats {
  return {
    fps: 0, cpuMilliseconds: 0, simMilliseconds: 0, frameCpuMilliseconds: 0, frameSimMilliseconds: 0,
    quads: 0, draws: 0, glowDraws: 0, glowLayers: 0, glowArea: 0, droppedQuads: 0,
    drawableWidth: 0, drawableHeight: 0, renderScale: 1, steps: 0,
  }
}

/** Starts running a frame per `requestAnimationFrame` and listening for the tab being hidden. */
export function start(d: FrameDriver): void {
  if (d.running) return
  d.running = true
  d.host.visibility?.addEventListener('visibilitychange', d.onVisibility)
  d.handle = d.host.requestFrame(d.tick)
}

/** Stops the frames and the visibility listener. Safe from inside a frame (it cancels the next one). */
export function stop(d: FrameDriver): void {
  if (!d.running) return
  d.running = false
  d.host.cancelFrame(d.handle)
  d.host.visibility?.removeEventListener('visibilitychange', d.onVisibility)
}

/**
 * The next frame is requested before this one runs, so `d.handle` is always the one pending
 * request: a scene calling `stop` (and `start`) mid-frame cancels (and replaces) exactly that, and
 * a frame that throws does not end the loop.
 */
function tick(d: FrameDriver): void {
  if (!d.running) return
  d.handle = d.host.requestFrame(d.tick)
  frame(d, d.host.now())
}

/**
 * A hidden tab gets no frames; when it comes back the loop starts over as on its very first frame
 * (one step) instead of catching up, and the driver's own frame gap restarts with it.
 */
function visibilityChanged(d: FrameDriver): void {
  if (d.host.visibility?.visibilityState !== 'hidden') return
  GameLoop.reset(d.loop)
  d.lastFrame = 0
}

/**
 * One displayed frame at wall time `t0` (seconds, the host clock's timebase): input, the fixed
 * steps, the quads, the stats. `start` calls it per animation frame; tests and automation call it
 * by hand (a hidden browser pane throttles `requestAnimationFrame`).
 */
export function frame(d: FrameDriver, t0: number): void {
  const scene = d.scene
  if (scene === null) return
  const clock0 = d.host.now()
  const frameDt = d.lastFrame > 0 ? Math.min(t0 - d.lastFrame, 0.25) : GameLoop.dt
  d.lastFrame = t0
  const steps = GameLoop.beginFrame(d.loop, t0)
  scene.frameBegan(d.loop, frameDt)
  for (let i = 0; i < steps; i++) {
    scene.step(GameLoop.dt, d.loop.now)
    GameLoop.endStep(d.loop)
  }
  const clock1 = d.host.now()
  const simMs = (clock1 - clock0) * 1000

  const r = d.renderer
  Quads.beginFrame(r)
  scene.render(r, d.loop.alpha)
  Quads.endFrame(r)
  const renderMs = (d.host.now() - clock1) * 1000
  if (d.logsDisplayRate) PresentClock.add(d.presentClock, t0)
  scene.frameEnded()
  if (d.logsDisplayRate && t0 - d.rateLoggedAt >= Tuning.displayRateEvery) logDisplayRate(d, t0)
  updateStats(d, t0, steps, simMs, simMs + renderMs)
}

function updateStats(d: FrameDriver, t0: number, steps: number, simMs: number, cpuMs: number): void {
  const stats = d.stats
  const r = d.renderer
  d.accFrames += 1
  d.accCPU += cpuMs
  d.accSim += simMs
  stats.frameCpuMilliseconds = cpuMs
  stats.frameSimMilliseconds = simMs
  if (d.accStart === 0) d.accStart = t0
  const elapsed = t0 - d.accStart
  stats.quads = r.quadCount
  stats.draws = r.drawCount
  stats.glowDraws = r.glowDrawCount
  stats.glowLayers = r.glowLayerCount
  stats.glowArea = r.glowCompositeArea
  stats.droppedQuads = r.droppedQuads
  stats.steps = steps
  if (elapsed < Tuning.statsWindow) return
  stats.fps = d.accFrames / elapsed
  stats.cpuMilliseconds = d.accCPU / d.accFrames
  stats.simMilliseconds = d.accSim / d.accFrames
  d.accFrames = 0
  d.accCPU = 0
  d.accSim = 0
  d.accStart = t0
}

/** One `[fps]` line: frames drawn per second and the spread of the gaps between them. */
function logDisplayRate(d: FrameDriver, now: number): void {
  d.rateLoggedAt = now
  const s = PresentClock.take(d.presentClock, rateWindow)
  if (!(s.frames > 1 && s.last > s.first)) return
  const fps = (s.frames - 1) / (s.last - s.first)
  const st = d.stats
  console.log(
    `[fps] ${RATE_SOURCE} ${fps.toFixed(1)} fps over ${s.frames} frames ` +
      `(gaps ${(s.minGap * 1000).toFixed(2)}–${(s.maxGap * 1000).toFixed(2)} ms, ${s.dropped} not shown) · ` +
      `drawable ${st.drawableWidth}×${st.drawableHeight} · render scale ${st.renderScale.toFixed(2)}`,
  )
}
