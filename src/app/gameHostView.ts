// Port of FairyWings/App/GameHostView.swift
import * as FrameDriver from '../engine/core/frameDriver'
import * as RenderScale from '../engine/core/renderScale'
import * as Surface from '../engine/input/surface'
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
  return { host }
}

/**
 * Wires `canvas` up once the host is ready: the render scale from `?renderScale`, the frame driver
 * drawing into it (`FrameDriver.start`), and the canvas's pointer and keyboard events into the
 * scene's input system (`Surface.attach`). Swift `makeUIView(context:)`. Load time.
 */
export function makeUIView(view: GameHostView, canvas: HTMLCanvasElement): void {
  const host = view.host
  const scene = host.scene
  const driver = host.driver
  if (scene === null || driver === null) throw new Error('GameHostView is only shown once the game is loaded.')
  const options = host.options
  scene.renderScale = RenderScale.create(options.renderScalePinned ? options.renderScale : null)
  driver.renderer.renderScale = scene.renderScale.scale
  FrameDriver.start(driver)
  Surface.attach(canvas, scene.input)
}
