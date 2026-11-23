// Input demo: the game's controls from FairyWings/Game/Config/Controls.swift bound to
// the canvas, with a text readout of everything the input system knows, refreshed every frame, and
// the touch pad's geometry outlined with Canvas 2D (the real pad is drawn by the renderer through
// `TouchController.draw`; here that call runs headless and only its quad count is shown).
// NOTE: nothing routes to it yet; the coordinator wires `?demo=input` in `src/app/main.ts` after the merge.
// NOTE: the readout builds strings every frame; a demo may, the game's frame path may not.
import * as GamepadInput from '../../engine/input/gamepadInput'
import * as InputState from '../../engine/input/inputState'
import * as InputSystem from '../../engine/input/inputSystem'
import * as KeyboardInput from '../../engine/input/keyboardInput'
import * as Pointer from '../../engine/input/pointer'
import * as Surface from '../../engine/input/surface'
import * as TouchController from '../../engine/input/touchController'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Shape } from '../../engine/render/shape'

/** Controls.swift's `Action`, numbered. */
const Action = {
  left: 0, right: 1, down: 2, jump: 3, forward: 4, run: 5, attack: 6, capture: 7, cast: 8, wings: 9,
  hurt: 10, mute: 11, music: 12, debug: 13, help: 14, ok: 15, skip: 16,
} as const
const ACTION_COUNT = 17
const ACTION_NAMES = Object.keys(Action)

/** Controls.swift's `Buffer`, ms. */
const Buffer = { jump: 130, action: 150, wings: 150, toggle: 250 } as const

/** Controls.swift's `Button`: index of each button in the layout. */
const Button = { jump: 0, capture: 1, cast: 2, attack: 3, wings: 4 } as const

const K = KeyboardInput.createKeyBinding
const keys: KeyboardInput.KeyBinding[] = [
  K('ArrowLeft', Action.left), K('KeyA', Action.left),
  K('ArrowRight', Action.right), K('KeyD', Action.right),
  K('ArrowDown', Action.down), K('KeyS', Action.down),
  K('Space', Action.jump), K('ArrowUp', Action.jump), K('KeyW', Action.jump),
  K('KeyF', Action.forward), K('KeyR', Action.forward),
  K('ShiftLeft', Action.run), K('ShiftRight', Action.run),
  K('KeyJ', Action.attack), K('KeyZ', Action.attack),
  K('KeyL', Action.capture),
  K('KeyK', Action.cast), K('KeyX', Action.cast),
  K('KeyE', Action.wings), K('KeyC', Action.wings),
  K('KeyH', Action.hurt),
  K('KeyM', Action.mute),
  K('KeyN', Action.music),
  K('Backquote', Action.debug), K('F3', Action.debug),
  K('Slash', Action.help), K('F1', Action.help),
  K('Enter', Action.skip), K('NumpadEnter', Action.skip),
]

const G = GamepadInput.createGamepadBinding
const B = GamepadInput.GamepadButton
const gamepad: GamepadInput.GamepadBinding[] = [
  G(B.dpadLeft, Action.left), G(B.leftStickLeft, Action.left),
  G(B.dpadRight, Action.right), G(B.leftStickRight, Action.right),
  G(B.dpadDown, Action.down), G(B.leftStickDown, Action.down),
  G(B.dpadUp, Action.forward), G(B.leftStickUp, Action.forward),
  G(B.a, Action.jump),
  G(B.rightShoulder, Action.run), G(B.rightTrigger, Action.run),
  G(B.x, Action.attack),
  G(B.y, Action.capture),
  G(B.b, Action.cast),
  G(B.leftShoulder, Action.wings),
  G(B.options, Action.debug),
  G(B.menu, Action.help),
]

const T = TouchController
const touchLayout = T.createTouchLayout(
  T.createStickConfig(),
  T.createStickActions(Action.left, Action.right, Action.down, Action.run, Action.forward),
  [
    // Jump: an up arrow; centre 86 pt in from the corner.
    T.createTouchButton(Action.jump, 112, 30, 30, Color.hex(0xff9fe6), Color.rgba(255, 140, 225, 0.55), T.createTouchIcon(Shape.arrow, 0.46)),
    // Catch: an open hand, with the gold of the ring that opens when she catches.
    T.createTouchButton(Action.capture, 84, 194, 70, Color.hex(0xffd36e), Color.rgba(255, 205, 90, 0.5), T.createTouchIcon(Shape.hand, 0.6)),
    // Magic: three twinkles.
    T.createTouchButton(Action.cast, 76, 158, 176, Color.hex(0x9fd8ff), Color.rgba(140, 205, 255, 0.5), T.createTouchIcon(Shape.twinkles, 0.62)),
    // Wand: a wand with a twinkle at its tip.
    T.createTouchButton(Action.attack, 84, 58, 198, Color.hex(0xc9a2ff), Color.rgba(190, 140, 255, 0.5), T.createTouchIcon(Shape.wand, 0.62)),
    // Wings: a pair of butterfly wings; small, above the arc; hidden until she owns a pair.
    T.createTouchButton(Action.wings, 64, 78, 330, Color.hex(0xe8b8ff), Color.rgba(225, 170, 255, 0.5), T.createTouchIcon(Shape.butterfly, 0.62), false),
  ],
)

const PANEL_STYLE =
  'position:fixed;top:8px;right:8px;z-index:2;display:flex;flex-direction:column;gap:6px;padding:8px 10px;' +
  'font:13px/1.3 ui-monospace,monospace;color:#fff;background:rgba(20,10,40,.8);border-radius:8px;pointer-events:auto'
const READOUT_STYLE =
  'position:fixed;left:8px;top:8px;z-index:1;margin:0;padding:8px 10px;font:12px/1.35 ui-monospace,monospace;' +
  'color:#fff;background:rgba(20,10,40,.72);border-radius:8px;pointer-events:none;white-space:pre'

type Demo = {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D | null
  system: InputSystem.InputSystem
  quads: Quads.Quads
  aim: Pointer.PointerAim
  readout: HTMLPreElement
  last: number
  lastAim: string
  taken: string[]
}

export function run(canvas: HTMLCanvasElement): void {
  const system = InputSystem.create(ACTION_COUNT, touchLayout, keys, gamepad)
  const demo: Demo = {
    canvas, ctx: canvas.getContext('2d'), system, quads: Quads.create(), aim: Pointer.createPointerAim(),
    readout: document.createElement('pre'), last: performance.now() / 1000, lastAim: 'none yet', taken: [],
  }
  demo.readout.style.cssText = READOUT_STYLE
  document.body.append(demo.readout, makePanel(system))
  Surface.attach(canvas, system)
  requestAnimationFrame((ms) => frame(demo, ms))
}

function makePanel(system: InputSystem.InputSystem): HTMLDivElement {
  const panel = document.createElement('div')
  panel.style.cssText = PANEL_STYLE
  panel.append(
    toggle('pad enabled', true, (on) => TouchController.setEnabled(system.touch, on)),
    toggle('wings button', false, (on) => TouchController.setButtonVisible(system.touch, Button.wings, on)),
    toggle('direction arrows', false, (on) => { system.touch.showsDirections = on }),
    toggle('hide pad with gamepad', true, (on) => { system.touch.hidesWhenGamepadConnected = on }),
  )
  const field = document.createElement('input')
  field.placeholder = 'HUD text field: keys stay here'
  field.style.cssText = 'font:inherit;padding:4px;width:220px'
  panel.append(field)
  return panel
}

function toggle(label: string, on: boolean, change: (on: boolean) => void): HTMLLabelElement {
  const row = document.createElement('label')
  const box = document.createElement('input')
  box.type = 'checkbox'
  box.checked = on
  box.addEventListener('change', () => change(box.checked))
  row.append(box, ` ${label}`)
  return row
}

function frame(demo: Demo, ms: number): void {
  const now = ms / 1000
  const dt = Math.min(0.1, Math.max(0, now - demo.last))
  demo.last = now
  const system = demo.system
  InputSystem.beginFrame(system, now, dt)
  // One "step" per frame: the aim, and the buffered presses the game would take.
  const size = system.surfaceSize
  const viewWidth = size.height > 0 ? (1080 * size.width) / size.height : 1440
  const aiming = Pointer.takeAim(system.pointer, viewWidth, 1080, demo.aim)
  if (aiming) {
    const a = demo.aim
    demo.lastAim = `x ${a.x.toFixed(0)} y ${a.y.toFixed(0)} from ${a.pressX.toFixed(0)},${a.pressY.toFixed(0)} ` +
      `${a.pressed ? 'pressed' : 'up'} at ${a.pressedAt.toFixed(3)}`
  }
  takeBuffered(demo, now)
  Quads.beginFrame(demo.quads)
  TouchController.draw(system.touch, demo.quads)
  demo.readout.textContent = describe(demo, aiming)
  drawOutline(demo)
  InputSystem.endFrame(system)
  requestAnimationFrame((next) => frame(demo, next))
}

function takeBuffered(demo: Demo, now: number): void {
  const s = demo.system.state
  const asks: [number, number][] = [
    [Action.jump, Buffer.jump], [Action.attack, Buffer.action], [Action.capture, Buffer.action], [Action.cast, Buffer.action],
    [Action.hurt, Buffer.action], [Action.wings, Buffer.wings], [Action.help, Buffer.toggle], [Action.debug, Buffer.toggle],
    [Action.mute, Buffer.toggle], [Action.music, Buffer.toggle], [Action.skip, Buffer.toggle],
  ]
  for (const [action, ms] of asks) {
    if (!InputState.take(s, action, now, ms)) continue
    demo.taken.unshift(`${ACTION_NAMES[action]} @${now.toFixed(3)}`)
    demo.taken.length = Math.min(demo.taken.length, 6)
  }
  if (InputState.typed(s, 'ok', now - 10)) {
    InputState.forgetTyped(s)
    demo.taken.unshift(`typed "ok" @${now.toFixed(3)}`)
  }
}

function describe(demo: Demo, aiming: boolean): string {
  const system = demo.system
  const s = system.state
  const tc = system.touch
  const held: string[] = []
  for (let a = 0; a < ACTION_COUNT; a++) {
    if (InputState.isDown(s, a)) held.push(`${ACTION_NAMES[a]} ${InputState.strength(s, a).toFixed(2)}`)
  }
  const pressed: string[] = []
  for (let i = 0; i < tc.layout.buttons.length; i++) {
    if (TouchController.isPressed(tc, i)) pressed.push(ACTION_NAMES[tc.layout.buttons[i].action])
  }
  const letters: string[] = []
  const capacity = InputState.Tuning.typedCapacity
  for (let k = s.typedCount - 1; k >= 0; k--) {
    letters.push(String.fromCharCode(s.typedLetters[(s.typedHead - 1 - k + capacity * 2) % capacity]))
  }
  const insets = tc.insets
  const gp = system.gamepad
  return [
    `held      ${held.join(', ') || '—'}`,
    `taken     ${demo.taken.join(', ') || '—'}`,
    `stick     ${tc.stickTouch === null ? 'free' : `touch ${tc.stickTouch}`}  vector ${tc.stickVector.x.toFixed(2)}, ` +
      `${tc.stickVector.y.toFixed(2)}  strength ${tc.stickStrength.toFixed(2)}  direction ${tc.stickDirection}`,
    `buttons   ${pressed.join(', ') || '—'}`,
    `pad       ${TouchController.isActive(tc) ? 'active' : 'off'}  fade ${tc.fade.toFixed(2)}  quads ${demo.quads.quadCount}`,
    `pointer   ${system.pointer.touchID === null ? 'up' : `touch ${system.pointer.touchID}`}  ` +
      `${aiming ? 'aiming' : 'no aim'}  last: ${demo.lastAim}`,
    `typed     ${letters.join('') || '—'}`,
    `gamepad   ${gp.isConnected ? `pad ${gp.controller} connected` : 'none (press a button to wake it)'}`,
    `surface   ${system.surfaceSize.width.toFixed(0)} × ${system.surfaceSize.height.toFixed(0)} pt  insets ` +
      `t ${insets.top} l ${insets.left} b ${insets.bottom} r ${insets.right}`,
  ].join('\n')
}

/** The pad's geometry in CSS pixels: sentence zone, stick zone, stick, button targets, the pointer. */
function drawOutline(demo: Demo): void {
  const ctx = demo.ctx
  if (ctx === null) return
  const { canvas, system } = demo
  const tc = system.touch
  const ratio = devicePixelRatio
  const w = system.surfaceSize.width
  const h = system.surfaceSize.height
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.fillStyle = '#1e1436'
  ctx.fillRect(0, 0, w, h)
  const zone = tc.insets.top + tc.layout.sentenceZoneHeight
  ctx.fillStyle = 'rgba(120, 200, 255, 0.12)'
  ctx.fillRect(0, 0, w, zone)
  ctx.fillStyle = 'rgba(255, 140, 225, 0.06)'
  ctx.fillRect(0, zone, w * tc.layout.stick.zoneWidth, h - zone)
  ctx.globalAlpha = tc.fade
  circle(ctx, tc.drawnCentre.x, tc.drawnCentre.y, tc.layout.stick.diameter / 2, 'rgba(255,255,255,0.7)', null)
  circle(ctx, tc.drawnKnob.x, tc.drawnKnob.y, tc.layout.stick.knobDiameter / 2, null, 'rgba(199,140,255,0.9)')
  const c = { x: 0, y: 0 }
  for (let i = 0; i < tc.layout.buttons.length; i++) {
    const b = tc.layout.buttons[i]
    TouchController.buttonCentre(tc, i, c)
    const target = Math.max(b.size, tc.layout.minTarget) / 2 + tc.layout.hitSlop
    ctx.setLineDash(b.isVisible ? [4, 4] : [1, 6])
    circle(ctx, c.x, c.y, target, 'rgba(255,255,255,0.35)', null)
    ctx.setLineDash([])
    if (!b.isVisible) continue
    const fill = TouchController.isPressed(tc, i) ? 'rgba(255,255,255,0.8)' : 'rgba(110,60,190,0.6)'
    circle(ctx, c.x, c.y, b.size / 2, `rgba(${b.ring.r * 255},${b.ring.g * 255},${b.ring.b * 255},1)`, fill)
  }
  ctx.globalAlpha = 1
  const p = system.pointer
  if (p.touchID !== null) circle(ctx, p.u * w, p.v * h, 14, null, 'rgba(255,230,120,0.9)')
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stroke: string | null, fill: string | null): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  if (fill !== null) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke === null) return
  ctx.strokeStyle = stroke
  ctx.lineWidth = 2
  ctx.stroke()
}
