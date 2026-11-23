// Port of FairyWings/App/GameHostView.swift
// SKELETON: signatures only
import { notPorted } from '../game/notPorted'
import type * as GameHost from './gameHost'

/**
 * Hosts the game's drawing surface and wires it to the frame driver (drawing) and the scene's input
 * system (pointer, keys). On iOS a SwiftUI `UIViewRepresentable` around an `MTKView`; on the web the
 * page's canvas is the surface.
 */
export type GameHostView = {
  readonly host: GameHost.GameHost
}

/** Swift's memberwise `GameHostView(host:)`. Load time. */
export function create(host: GameHost.GameHost): GameHostView {
  void host
  return notPorted('GameHostView.init')
}

/**
 * Wires `canvas` up once the host is ready: the render scale from `?renderScale`, the frame driver
 * drawing into it (`FrameDriver.start`), and the canvas's pointer and keyboard events into the
 * scene's input system (`Surface.attach`). Swift `makeUIView(context:)`. Load time.
 */
export function makeUIView(view: GameHostView, canvas: HTMLCanvasElement): void {
  void [view, canvas]
  return notPorted('GameHostView.makeUIView')
}
