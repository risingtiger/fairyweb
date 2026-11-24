// Port of FairyWings/HUD/StatsOverlay.swift
// A compact monospaced card of performance numbers and the player's state, for whoever is tuning
// the game. Never takes touches.
// NOTE: the Swift's "gpu" cell (GPU time per frame) is not ported: the web has no portable GPU
// timer (docs/GAME-MODULES.md "Left out inside ported files").
import * as Dom from './dom'
import type * as HudModel from './hudModel'

/** The cells, in the Swift's grid order (four rows; "size" spans two columns). */
type Cells = {
  fps: HTMLElement; cpu: HTMLElement; quads: HTMLElement; draws: HTMLElement; parts: HTMLElement
  scale: HTMLElement; size: HTMLElement; state: HTMLElement; x: HTMLElement; h: HTMLElement
}

export type StatsOverlay = {
  readonly root: HTMLElement
  readonly cells: Cells
  /** The numbers shown now (copied from the model's stats as they are written). */
  readonly shown: HudModel.HudStats
}

/** The card; `update` fills it. */
export function create(): StatsOverlay {
  const root = Dom.el('div', 'hud-stats hud-card')
  root.setAttribute('role', 'img')
  root.setAttribute('aria-label', 'Stats')
  const row = (): HTMLElement => Dom.el('div', 'hud-stats-row', root)
  const r1 = row()
  const fps = cell(r1, 'fps')
  const cpu = cell(r1, 'cpu')
  // Where "gpu" was: left empty, so every other cell keeps its column.
  Dom.el('span', 'hud-stats-cell', r1)
  const r2 = row()
  const quads = cell(r2, 'quads')
  const draws = cell(r2, 'draws')
  const parts = cell(r2, 'parts')
  const r3 = row()
  const scale = cell(r3, 'scale')
  const size = cell(r3, 'size', 'hud-stats-span')
  const r4 = row()
  const state = cell(r4, 'state')
  const x = cell(r4, 'x')
  const h = cell(r4, 'h')
  const shown: HudModel.HudStats = {
    fps: NaN, cpuMs: NaN, quads: NaN, draws: NaN, particles: NaN, renderScale: NaN, resolution: '\u0000',
    playerState: '\u0000', playerX: NaN, playerHeight: NaN,
  }
  return { root, cells: { fps, cpu, quads, draws, parts, scale, size, state, x, h }, shown }
}

/** One cell: the label in the accent colour, then its value. Returns the value's element. */
function cell(row: HTMLElement, label: string, className = ''): HTMLElement {
  const c = Dom.el('span', className === '' ? 'hud-stats-cell' : `hud-stats-cell ${className}`, row)
  Dom.el('span', 'hud-stats-label', c, label)
  return Dom.el('span', 'hud-stats-value', c)
}

/** Writes the numbers that changed since the last call (the game refreshes them about four times a
 *  second while the overlay shows; each change formats its number, as the Swift does). */
export function update(overlay: StatsOverlay, stats: HudModel.HudStats): void {
  const s = overlay.shown
  const c = overlay.cells
  if (stats.fps !== s.fps) c.fps.textContent = whole(s.fps = stats.fps)
  if (stats.cpuMs !== s.cpuMs) c.cpu.textContent = ms(s.cpuMs = stats.cpuMs)
  if (stats.quads !== s.quads) c.quads.textContent = String(s.quads = stats.quads)
  if (stats.draws !== s.draws) c.draws.textContent = String(s.draws = stats.draws)
  if (stats.particles !== s.particles) c.parts.textContent = String(s.particles = stats.particles)
  if (stats.renderScale !== s.renderScale) c.scale.textContent = (s.renderScale = stats.renderScale).toFixed(2)
  if (stats.resolution !== s.resolution) c.size.textContent = orDash(s.resolution = stats.resolution)
  if (stats.playerState !== s.playerState) c.state.textContent = orDash(s.playerState = stats.playerState)
  if (stats.playerX !== s.playerX) c.x.textContent = whole(s.playerX = stats.playerX)
  if (stats.playerHeight !== s.playerHeight) c.h.textContent = whole(s.playerHeight = stats.playerHeight)
}

function orDash(text: string): string {
  return text === '' ? '—' : text
}

/** Swift `String(format: "%.0f")`: C's printf rounds half to even and keeps the sign of a small
 *  negative number ("-0"). */
function whole(value: number): string {
  const r = roundHalfEven(value)
  return r === 0 && value < 0 ? '-0' : r.toFixed(0)
}

/** Swift `String(format: "%.2fms")`. */
function ms(value: number): string {
  return `${value.toFixed(2)}ms`
}

function roundHalfEven(value: number): number {
  const r = Math.round(value)
  return Math.abs(value % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}
