// Stands in for game/reading/clueThing in allocation.ts: the toy colours, and a toy as one shape on
// the real renderer (its own drawing is the reading package's).
import * as Quads from '../../../../src/engine/render/quads'
import { Shape } from '../../../../src/engine/render/shape'
import type * as ClueThing from '../../../../src/game/reading/clueThing'
import type * as ThingLook from '../../../../src/game/reading/thingLook'
import { toyColor } from './clueThingStub'

export { toyColor }

export function drawToy(r: Quads.Quads, look: ThingLook.ThingLook, p: ClueThing.Pose): void {
  Quads.shape(r, Shape.box, p.cx, p.cy, p.w, p.h, toyColor(look.color), p.alpha, 0, 0.5, p.rot)
}

export function drawBench(): void {}
