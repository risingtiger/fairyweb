// Port of FairyWings/Engine/Input/GameSurfaceView.swift (its input half; the drawable belongs to the renderer)
import * as GamepadInput from './gamepadInput'
import * as InputSystem from './inputSystem'
import * as KeyboardInput from './keyboardInput'

/** The phase of one touch, as the surface reports it. */
export type TouchPhase = 'began' | 'moved' | 'ended' | 'cancelled'

const PROBE_STYLE =
  'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
  'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'

/** What one attached canvas tracks between events (event time only; nothing here runs per frame). */
type Binding = {
  canvas: HTMLCanvasElement
  system: InputSystem.InputSystem
  /** Pointers that went down on the canvas and have not lifted: the touches the game knows about. */
  fingers: Set<number>
  /** The canvas's place in the viewport, CSS pixels (refreshed on layout). */
  left: number
  top: number
  probe: HTMLDivElement
}

/**
 * Binds a canvas to an `InputSystem`: Pointer Events on the canvas (every finger by `pointerId`;
 * a mouse is one finger), keys on `window`, focus loss, resizes and safe-area insets. Keeps from
 * the game what Safari does to a page under a child's thumbs (scrolling, zooming, the long-press
 * callout and selection, context menus). Returns the function that undoes all of it.
 * Event timestamps are seconds in the `performance.now()` timebase (`event.timeStamp / 1000`).
 */
export function attach(canvas: HTMLCanvasElement, system: InputSystem.InputSystem): () => void {
  const probe = document.createElement('div')
  probe.style.cssText = PROBE_STYLE
  document.body.append(probe)
  const b: Binding = { canvas, system, fingers: new Set(), left: 0, top: 0, probe }
  const previousTouchAction = canvas.style.touchAction
  canvas.style.touchAction = 'none'

  const onPointerDown = (e: PointerEvent) => pointerDown(b, e)
  const onPointerMove = (e: PointerEvent) => pointerMove(b, e)
  const onPointerUp = (e: PointerEvent) => pointerEnd(b, e, 'ended')
  const onPointerCancel = (e: PointerEvent) => pointerEnd(b, e, 'cancelled')
  const onKeyDown = (e: KeyboardEvent) => key(b, e, true)
  const onKeyUp = (e: KeyboardEvent) => key(b, e, false)
  const onLostFocus = () => lostFocus(b)
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') lostFocus(b)
  }
  const onFocusIn = (e: FocusEvent) => {
    if (isEditable(e.target)) lostFocus(b)
  }
  const onLayout = () => layout(b)
  const onGamepad = () => GamepadInput.refresh(system.gamepad)
  const resizeObserver = new ResizeObserver(onLayout)

  const active: AddEventListenerOptions = { passive: false }
  canvas.addEventListener('pointerdown', onPointerDown, active)
  canvas.addEventListener('pointermove', onPointerMove, active)
  canvas.addEventListener('pointerup', onPointerUp, active)
  canvas.addEventListener('pointercancel', onPointerCancel, active)
  canvas.addEventListener('lostpointercapture', onPointerCancel)
  for (const type of CANVAS_DEFAULTS) canvas.addEventListener(type, preventDefault, active)
  for (const type of GESTURES) document.addEventListener(type, preventDefault, active)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onLostFocus)
  window.addEventListener('pagehide', onLostFocus)
  document.addEventListener('visibilitychange', onVisibility)
  document.addEventListener('focusin', onFocusIn)
  window.addEventListener('resize', onLayout)
  window.addEventListener('orientationchange', onLayout)
  window.addEventListener('gamepadconnected', onGamepad)
  window.addEventListener('gamepaddisconnected', onGamepad)
  resizeObserver.observe(canvas)
  // The probe's padding is the insets, so its border box changes when they do, even at the same
  // size (the Swift `safeAreaInsetsDidChange`).
  resizeObserver.observe(probe, { box: 'border-box' })
  layout(b)
  GamepadInput.refresh(system.gamepad)

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointercancel', onPointerCancel)
    canvas.removeEventListener('lostpointercapture', onPointerCancel)
    for (const type of CANVAS_DEFAULTS) canvas.removeEventListener(type, preventDefault)
    for (const type of GESTURES) document.removeEventListener(type, preventDefault)
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onLostFocus)
    window.removeEventListener('pagehide', onLostFocus)
    document.removeEventListener('visibilitychange', onVisibility)
    document.removeEventListener('focusin', onFocusIn)
    window.removeEventListener('resize', onLayout)
    window.removeEventListener('orientationchange', onLayout)
    window.removeEventListener('gamepadconnected', onGamepad)
    window.removeEventListener('gamepaddisconnected', onGamepad)
    resizeObserver.disconnect()
    probe.remove()
    canvas.style.touchAction = previousTouchAction
    // Nothing arrives any more: let go of whatever was held.
    lostFocus(b)
  }
}

/**
 * Default actions cancelled on the canvas: the touch events' (Safari's scrolling, double-tap zoom,
 * text-selection loupe and the mouse events it synthesises after a touch), the long-press menu,
 * selection, double-click and drag-and-drop of the canvas image.
 */
const CANVAS_DEFAULTS = ['touchstart', 'touchmove', 'touchend', 'contextmenu', 'selectstart', 'dblclick', 'dragstart'] as const

/** Safari's pinch and rotate gestures (WebKit only; the page's `touch-action: none` covers the rest). */
const GESTURES = ['gesturestart', 'gesturechange', 'gestureend'] as const

function preventDefault(e: Event): void {
  if (e.cancelable) e.preventDefault()
}

// MARK: Touches

function pointerDown(b: Binding, e: PointerEvent): void {
  // A mouse is one finger: its main button only.
  if (e.pointerType === 'mouse' && e.button !== 0) return
  e.preventDefault()
  // Cancelling pointerdown also keeps focus where it was: give up a HUD text field the way a tap
  // elsewhere does on any page, so the keys come back to the game.
  const focused = document.activeElement
  if (isEditable(focused)) focused.blur()
  if (b.fingers.has(e.pointerId)) return
  b.fingers.add(e.pointerId)
  try {
    b.canvas.setPointerCapture(e.pointerId)
  } catch {
    // NOTE: capture fails only for a pointer already gone; its pointerup/cancel still follows.
  }
  touch(b, 'began', e)
}

function pointerMove(b: Binding, e: PointerEvent): void {
  if (!b.fingers.has(e.pointerId)) return
  e.preventDefault()
  touch(b, 'moved', e)
}

function pointerEnd(b: Binding, e: PointerEvent, phase: TouchPhase): void {
  if (!b.fingers.delete(e.pointerId)) return
  touch(b, phase, e)
}

function touch(b: Binding, phase: TouchPhase, e: PointerEvent): void {
  InputSystem.surfaceTouch(b.system, phase, e.pointerId, e.clientX - b.left, e.clientY - b.top, e.timeStamp / 1000)
}

// MARK: Hardware keyboard

function key(b: Binding, e: KeyboardEvent, down: boolean): void {
  // A text field (the HUD's) takes the keys while it's being typed in (key events target the
  // focused element, so the focus is the one thing to check).
  if (isEditable(document.activeElement)) return
  if (e.code === '') return
  // Let system shortcuts (Command / Control combinations) through; keep the browser's own use of
  // a game key (Space scrolls, '/' and F3 search, F1 help) away from it.
  if (!e.metaKey && !e.ctrlKey && KeyboardInput.isBound(b.system.keyboard, e.code)) e.preventDefault()
  // NOTE: auto-repeat key-downs are dropped, always: after the Command-up release below, a key still held stays up until pressed again.
  if (down && e.repeat) return
  const modifiers = (e.shiftKey ? KeyboardInput.Modifier.shift : 0) | (e.ctrlKey ? KeyboardInput.Modifier.control : 0) |
    (e.altKey ? KeyboardInput.Modifier.alternate : 0) | (e.metaKey ? KeyboardInput.Modifier.command : 0)
  InputSystem.surfaceKey(b.system, e.code, down, modifiers, e.timeStamp / 1000)
  // macOS sends no key-up for keys let go while Command is held: when Command lifts, let go of every key.
  if (!down && (e.code === 'MetaLeft' || e.code === 'MetaRight')) KeyboardInput.releaseAll(b.system.keyboard, e.timeStamp / 1000)
}

/** `<input>` types that take no typing: a focused checkbox or button leaves the keys to the game. */
const NOT_TEXT = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'])

/** A text field (the iOS `UITextField`): a typing `<input>`, a `<textarea>` or contenteditable. */
function isEditable(target: EventTarget | null): target is HTMLElement {
  if (target instanceof HTMLInputElement) return !NOT_TEXT.has(target.type)
  if (target instanceof HTMLTextAreaElement) return true
  return target instanceof HTMLElement && target.isContentEditable
}

// MARK: Focus and layout

function lostFocus(b: Binding): void {
  b.fingers.clear()
  InputSystem.surfaceLostFocus(b.system, performance.now() / 1000)
}

/** The canvas's size in CSS pixels (points) and the safe-area insets, read through the probe. */
function layout(b: Binding): void {
  const rect = b.canvas.getBoundingClientRect()
  b.left = rect.left
  b.top = rect.top
  const style = getComputedStyle(b.probe)
  // NOTE: the insets are the viewport's; the canvas is assumed to cover the viewport (index.html's #game does).
  InputSystem.surfaceLayout(b.system, rect.width, rect.height, parseFloat(style.paddingTop) || 0,
    parseFloat(style.paddingLeft) || 0, parseFloat(style.paddingBottom) || 0, parseFloat(style.paddingRight) || 0)
}
