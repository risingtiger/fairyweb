// Stands in for game/reading/clueThing in drawCalls.ts: Swift's `toyColor` table, and the toys'
// own drawing recorded (its body is the reading package's).
import * as Color from '../../../../src/engine/render/color'
import type * as ClueThing from '../../../../src/game/reading/clueThing'
import type * as ThingColor from '../../../../src/game/reading/thingColor'
import * as ThingLook from '../../../../src/game/reading/thingLook'
import { calls } from './recorder'

const colors: Record<ThingColor.ThingColor, Color.Color> = {
  red: Color.rgb(232, 52, 58), blue: Color.rgb(52, 112, 236), green: Color.rgb(64, 184, 84), yellow: Color.rgb(255, 212, 40),
  purple: Color.rgb(146, 74, 222), orange: Color.rgb(255, 138, 30), pink: Color.rgb(255, 116, 196),
}

export function toyColor(c: ThingColor.ThingColor): Color.Color {
  return colors[c]
}

export function drawToy(_r: unknown, look: ThingLook.ThingLook, p: ClueThing.Pose, art: unknown): void {
  calls.push([`toy ${ThingLook.decoyText(look)}${art === null ? ' (no art)' : ''}`, p.cx, p.cy, p.w, p.h, p.rot, p.sq, p.size,
    p.opening, p.t, p.phase, p.zoomSpeed, p.alpha])
}

export function drawBench(_r: unknown, _art: unknown, x: number, groundY: number, seatTop: number, width: number, alpha = 1): void {
  calls.push(['bench', x, groundY, seatTop, width, alpha])
}
