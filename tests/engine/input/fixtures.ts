// Shared fixtures for the input tests: the action numbers and the pad of InputTests.swift.
import type { Vec2 } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import * as TouchController from '../../../src/engine/input/touchController'
import * as Color from '../../../src/engine/render/color'
import { Shape } from '../../../src/engine/render/shape'

export const Act = { left: 0, right: 1, down: 2, run: 3, jump: 4, catchIt: 5, wand: 6, magic: 7, wings: 8 } as const
export const ACT_COUNT = 9

export function makePad(): [TouchController.TouchController, InputState.InputState] {
  const input = InputState.create(ACT_COUNT)
  const W = Color.WHITE
  const layout = TouchController.createTouchLayout(
    undefined,
    TouchController.createStickActions(Act.left, Act.right, Act.down, Act.run),
    [
      TouchController.createTouchButton(Act.jump, 104, 32, 32, W, W, TouchController.createTouchIcon(Shape.arrow)),
      TouchController.createTouchButton(Act.catchIt, 80, 158, 44, W, W, TouchController.createTouchIcon(Shape.heart)),
      TouchController.createTouchButton(Act.magic, 64, 134, 134, W, W, TouchController.createTouchIcon(Shape.star)),
      TouchController.createTouchButton(Act.wand, 80, 44, 158, W, W, TouchController.createTouchIcon(Shape.sparkle)),
      TouchController.createTouchButton(Act.wings, 60, 236, 146, W, W, TouchController.createTouchIcon(Shape.cloud), false),
    ],
    300,
  )
  const pad = TouchController.create(layout, input)
  TouchController.setScreen(pad, 1366, 1024)
  return [pad, input]
}

export function centre(pad: TouchController.TouchController, i: number): Vec2 {
  return TouchController.buttonCentre(pad, i, { x: 0, y: 0 })
}
