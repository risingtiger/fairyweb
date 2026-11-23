// Port of FairyWings/Game/Battle/FairylandSky.swift
// SKELETON: signatures only
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Assets from '../assets'
import type * as SkyAtlas from '../clouds/skyAtlas'
import { notPorted } from '../notPorted'

/**
 * The dragon fights' backdrop (docs/level4/DESIGN.md §2): high in a sunny sky over fairyland.
 * Back to front, each layer moving with the camera at its own rate (parallax): the sky and its
 * sun, far snowy peaks, woodland hills with brooks, the lands below (meadows, streams, little
 * houses, fairies, gnomes and wildlife), a bank of puffy cloud over the lands (thick in places,
 * thin in others, gone in others), sparkles in the sunshine, and near clouds drifting past in
 * front of everyone. The layers loop sideways forever (the camera pans right between fights).
 * Painted layers (`BattleArt.layers`) are used when they're there; until then the land is drawn
 * from shapes and the clouds are the clouds' own painted puffs.
 */
export type FairylandSky = {
  // + private state (layers by name, things, puffs, wisps, time): nothing here is read from outside
}

/** A painted layer's place: where its bottom is (fraction of the stage's height below its
 *  middle) and how tall it's drawn (fraction of that height). */
export type LayerPlace = { readonly bottom: number; readonly height: number }

/** Tunables (world units: the stage's, its middle at the camera's height). */
export const Tuning = {
  /** How much of the camera's sideways move each layer follows (1: with the stage). */
  skyDepth: 0.02,
  peaksDepth: 0.07,
  hillsDepth: 0.16,
  landsDepth: 0.3,
  bankDepth: 0.5,
  nearDepth: 1.35,
  /** The horizon, a fraction of the stage's height below its middle. */
  horizon: 0.04,
  /** The clouds drift left this fast on their own, units/s (the bank, and the near ones). */
  bankDrift: 14,
  nearDrift: 40,
  /** Sparkles in the sunshine. */
  motes: 36,
  /** The painted layers, as the delivery's stage mock-up placed them
   *  (art-incoming/level4/delivery-report.md, "Stage placement"): the land layers loop every
   *  1.33 stage heights (a 4:3 screen's width). */
  peaks: { bottom: 0.225, height: 0.445 } as LayerPlace,
  hills: { bottom: 0.368, height: 0.445 } as LayerPlace,
  lands: { bottom: 0.55, height: 0.445 } as LayerPlace,
  bank: { bottom: 0.536, height: 0.333 } as LayerPlace,
  // (Lower than the mock-up's, so they pass under the friends rather than over Pip.)
  near: { bottom: 0.86, height: 0.445 } as LayerPlace,
} as const

/** Finds the painted layers among the level's textures; the sky things' puffs and wisps. Load time. */
export function create(_assets: Assets.Assets, _things: SkyAtlas.SkyAtlas | null): FairylandSky {
  return notPorted('FairylandSky.create')
}

export function update(_sky: FairylandSky, _dt: number): void {
  return notPorted('FairylandSky.update')
}

/** The sky, the peaks, the hills and the lands (everything far behind the dragon when it
 *  passes in the distance). Sets the view to `view`. Frame path. */
export function drawFar(_sky: FairylandSky, _r: Quads.Quads, _view: Camera.CameraView): void {
  return notPorted('FairylandSky.drawFar')
}

/** The bank of cloud over the lands, then the sparkles in the sun. Frame path. */
export function drawBank(_sky: FairylandSky, _r: Quads.Quads, _view: Camera.CameraView): void {
  return notPorted('FairylandSky.drawBank')
}

/** The near clouds drifting past in front of everyone. Frame path. */
export function drawNear(_sky: FairylandSky, _r: Quads.Quads, _view: Camera.CameraView): void {
  return notPorted('FairylandSky.drawNear')
}

/** `a` modulo `m`, always 0 ≤ result < m. */
export function positiveMod(_a: number, _m: number): number {
  return notPorted('positiveMod')
}
