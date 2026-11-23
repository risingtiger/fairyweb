// Port of FairyWings/Engine/Render/Camera.swift
// PROVISIONAL STUB of the shared contract (docs/ENGINE-API.md Part 1): the data types only. The
// render package implements the camera itself in this file.

/** The camera's view for one frame: centre and size, world units. */
export type CameraView = { x: number; y: number; width: number; height: number }

export function left(v: CameraView): number {
  return v.x - v.width / 2
}

export function right(v: CameraView): number {
  return v.x + v.width / 2
}

export function top(v: CameraView): number {
  return v.y - v.height / 2
}

export function bottom(v: CameraView): number {
  return v.y + v.height / 2
}

/** What the camera follows each step (spec 2.4 inputs). */
export type CameraTarget = {
  /** Her feet, world units. */
  x: number
  y: number
  /** Her horizontal velocity, units/s. */
  vx: number
  /** +1 facing right, −1 facing left. */
  facing: number
  /** Frozen reading: the lead is held so turning to point at letters doesn't pan. */
  frozen: boolean
  flying: boolean
  ceremonyY: number | null
}
