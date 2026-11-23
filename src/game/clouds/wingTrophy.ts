// Port of FairyWings/Game/Clouds/WingTrophy.swift
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as ParticlePool from '../../engine/fx/particlePool'
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import { notPorted } from '../notPorted'
import type * as SkyAtlas from './skyAtlas'
import type * as SkyFrame from './skyFrame'

/** Tunables (screen units). */
export const Tuning = {
  /** Orbs to fill the wings. */
  goal: 40,
  /** Each pair's width, in wing-badge heights, so they stand about as tall as the badge. */
  rainbowWidth: 1.3,
  emeraldWidth: 1.15,
  /** The space from the badge to the rainbow pair, and between the pairs (badge heights). */
  gap: 0.2,
  between: 0.12,
  /**
   * The wing badge (screen units from the top left) until the HUD has laid it out: about where it
   * sits on an iPad mini.
   */
  badgeRight: 420,
  badgeMiddle: 65,
  badgeHeight: 82,
  /** The unfilled wings' opacity, and the filled part's. */
  ghost: 0.2,
  /** An orb takes this long to fly up, seconds; the fill eases to its new level this fast. */
  flyFor: 1.2,
  fillRate: 0.6,
  /** Drifting down: seconds, and the sway. */
  driftFor: 3.4,
  sway: 70,
  flyers: 48,
} as const

export type State = 'waiting' | 'glowing' | 'drifting' | 'given'

/**
 * The prize waiting at the top, just right of the HUD's wing badge (docs/level3/DESIGN.md §8):
 * Crystal's rainbow wings and Pip's emerald wings, small, floating there from the start, nearly
 * see-through. Every orb of light she collects flies up to them after a challenge, and the wings
 * fill in from the bottom, more solid with each. Full, they glow, then drift down to the two of
 * them. Screen space: `send` launches an orb; `update`; `draw` in the screen view.
 */
export type WingTrophy = {
  readonly texture: Texture.Texture | null
  readonly rainbow: SkyFrame.SkyFrame | null
  readonly emerald: SkyFrame.SkyFrame | null
  /** Read only. Start 'waiting', 0. */
  state: State
  stateTime: number
  /** Orbs arrived, and the fill shown (0…1). Read only. Start 0. */
  arrived: number
  fill: number
  /** Its sparkles (capacity 900, seed 78), screen space. */
  readonly particles: ParticlePool.ParticlePool
  /**
   * Where each pair is drifting to (screen units; the story sets them every step while they
   * drift: write the fields, never another record): Crystal's back, Pip's back; and how big they
   * should end up (screen width). Start (0, 0), (0, 0), 200, 180.
   */
  readonly rainbowTarget: Vec2
  readonly emeraldTarget: Vec2
  rainbowEndWidth: number
  emeraldEndWidth: number
  /**
   * 0…1: how much the pair shows in the corner (the story fades them right down while a sentence
   * is up there, so they never get in its way). Starts 1.
   */
  veil: number
  // + private state (flyers, pulse, time, rng, screenWidth, badgeRight, badgeMiddle, badgeHeight)
}

/** Its frames `wings-rainbow` and `pip-wings-emerald` from the open-wings atlas. Load time. */
export function create(_atlas: SkyAtlas.SkyAtlas | null): WingTrophy {
  return notPorted('WingTrophy.create')
}

/** The goal arrived. */
export function full(_t: WingTrophy): boolean {
  return notPorted('WingTrophy.full')
}

/** Orbs still flying up. */
export function busy(_t: WingTrophy): boolean {
  return notPorted('WingTrophy.busy')
}

/** The rainbow pair's width while they wait (screen units). */
export function rainbowWidth(_t: WingTrophy): number {
  return notPorted('WingTrophy.rainbowWidth')
}

/** The emerald pair's width while they wait (screen units). */
export function emeraldWidth(_t: WingTrophy): number {
  return notPorted('WingTrophy.emeraldWidth')
}

/** Where pair `k` (0 the rainbow, 1 the emerald) floats: its middle, just right of the badge, into `out`. Frame path. */
export function home(_t: WingTrophy, _k: number, _out: Vec2): Vec2 {
  return notPorted('WingTrophy.home')
}

/**
 * The HUD's wing badge is the rectangle (badgeX, badgeY, badgeWidth, badgeHeight) on a screen
 * screenWidth × screenHeight (all points, from the top left; the game fills the screen). Ignored
 * while either is empty (the badge is hidden). Swift's `sit(besideBadge: CGRect, screen: CGSize)`,
 * spelled out. Called every step.
 */
export function sit(
  _t: WingTrophy, _badgeX: number, _badgeY: number, _badgeWidth: number, _badgeHeight: number, _screenWidth: number,
  _screenHeight: number,
): void {
  return notPorted('WingTrophy.sit')
}

/** An orb flies up from screen point (fromX, fromY) after `delay` seconds. */
export function send(_t: WingTrophy, _fromX: number, _fromY: number, _hue: number, _delay: number): void {
  return notPorted('WingTrophy.send')
}

/** Full and given: they glow (the story then calls `drift`). */
export function glow(_t: WingTrophy): void {
  return notPorted('WingTrophy.glow')
}

/** They set off down to the two of them. */
export function drift(_t: WingTrophy): void {
  return notPorted('WingTrophy.drift')
}

/** True once they've reached their wearers. */
export function arrivedDown(_t: WingTrophy): boolean {
  return notPorted('WingTrophy.arrivedDown')
}

export function given(_t: WingTrophy): void {
  return notPorted('WingTrophy.given')
}

export function update(_t: WingTrophy, _dt: number, _screenWidth: number): void {
  return notPorted('WingTrophy.update')
}

/** Screen view. Frame path. */
export function draw(_t: WingTrophy, _r: Quads.Quads, _alpha: number): void {
  return notPorted('WingTrophy.draw')
}
