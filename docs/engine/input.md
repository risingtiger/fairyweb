# Input

`src/engine/input/` is the web edition of the iOS `Engine/Input/`: the action state, the touch pad,
the reading pointer, the keyboard, the gamepad, the object that ties them together, and the canvas
binding. Everything in the iOS `docs/ENGINE-API.md` "Input" still holds; this page lists the
functions and what differs.

```ts
import * as InputSystem from '../../engine/input/inputSystem'
import * as Surface from '../../engine/input/surface'

const input = InputSystem.create(ACTION_COUNT, Controls.touchLayout, Controls.keys, Controls.gamepad)
const detach = Surface.attach(canvas, input)
// each displayed frame:
InputSystem.beginFrame(input, now, dt)          // before the steps
//   each step: Pointer.takeAim(input.pointer, viewWidth, 1080, aim) → game.step(…, input.state, aim)
TouchController.draw(input.touch, r)            // in the screen view, last
InputSystem.endFrame(input)                     // after the steps
```

## Units and time

- Touch positions and all pad metrics are **points = CSS pixels** (the canvas's `getBoundingClientRect`).
- Times are **seconds** in the `performance.now() / 1000` timebase, the web's `CACurrentMediaTime()`.
  The surface stamps events with `event.timeStamp / 1000`, which is the same clock (both are
  `DOMHighResTimeStamp`s from the page's time origin); `requestAnimationFrame`'s timestamp is too.

## Actions are integers

The Swift classes are generic over the game's `Action: Hashable` enum. Here an action is a small
integer: the game declares

```ts
export const Action = { left: 0, right: 1, down: 2, jump: 3, /* … */ skip: 16 } as const
export const ACTION_COUNT = 17
```

numbered `0, 1, 2, …` without gaps, and passes the count to `InputState.create` /
`InputSystem.create` (first argument: it stands where the generic parameter stood). Every
per-action field is a typed array indexed by the action number (`held: Uint8Array`, `strength:
Float64Array` of `count × 4` sources, `pressedAt`, …), so reading or writing input hashes and
allocates nothing. Every binding (keys, gamepad, pad buttons, stick actions) is checked against the
count when the input object that uses it is created (`KeyboardInput.create`, `GamepadInput.create`,
`TouchController.create`, so `InputSystem.create`); a number outside `0..<count` throws there,
never on the frame path. The binding records themselves (`createKeyBinding`, …) are not checked.

## Naming

Modules are namespaces (`docs/PORTING.md`). Each module's main record is `create`d; the data-only
types that share its Swift file are made with `create<Type>` (`createTouchButton`, `createKeyBinding`,
…), arguments positional in Swift order with the Swift defaults. Where a Swift default sits before a
required argument (`InputState.set`'s `strength`, `releaseAll`'s `source`, `takeAim`'s
`viewHeight`), the default is kept and reached by passing `undefined`. Fields the Swift marks
`private(set)` are plain fields: read them, never write them outside their module.

A Swift stored property with a `didSet` is a **`readonly` field plus a setter**: the pad's
`isEnabled` and `gamepadConnected` are read directly (`tc.isEnabled`), and changed only with
`TouchController.setEnabled(tc, enabled)` / `setGamepadConnected(tc, connected)`, which run the
release the `didSet` ran. Writing the field fails to typecheck. (iOS `input.touch.isEnabled =
enabled` becomes `TouchController.setEnabled(input.touch, enabled)`.) No other property in this
package has an observer; `GameSurfaceView.renderScale`'s belongs to the renderer.

## `inputState.ts` — `InputState`

| Export | |
|---|---|
| `InputSource` | `{ keyboard: 0, gamepad: 1, touch: 2, script: 3 }`; an action is down if any source holds it. |
| `Tuning` | `typedCapacity` 16 letters, `typedGapMs` 2000. |
| `create(actionCount)` | The state for actions `0..<actionCount`. |
| `checkAction(s, action)` | Web only, load time: throws unless `action` is in range. |
| `set(s, action, held, source, strength = 1, time)` | A source holds/releases an action (strength clamped 0…1). A press is recorded when nobody held it before. |
| `releaseAll(s, source = null, time)` | Let go of one source, or of all of them (focus lost). |
| `clearEdges(s)` | Forget pressed/released edges (`InputSystem.endFrame` calls it). |
| `isDown(s, action)` | Any source holds it. |
| `strength(s, action)` | Strongest holding source, 0…1. |
| `wasPressed(s, action)` / `wasReleased(s, action)` | Edges since the last `clearEdges`. |
| `pressedAt(s, action)` | Time of the latest press (−∞ if never). |
| `take(s, action, now, bufferMs)` | **Buffered press**: true once per press if it happened within `bufferMs` of `now`; consumes it. A failed (late) ask does not consume it. |
| `typeLetter(s, ascii, time)` | Remember a letter (char code a–z/A–Z; others ignored). |
| `typed(s, word, since, gapMs = 2000)` | The latest letters spell `word` (ASCII, any case), all after `since`, ≤ `gapMs` apart. |
| `forgetTyped(s)` | Clear the letter history. |

## `pointer.ts` — `Pointer`, `PointerAim`

| Export | |
|---|---|
| `PointerAim` | `x, y, pressX, pressY, pressed, pressedAt`: screen space, world units centred on the screen. |
| `createPointerAim()` | A zeroed aim for the caller's reusable `out`. |
| `create()` | The pointer: `touchID`, `u`, `v`, `pressed`, `inside`, `pressStartU/V/At`, `pressSerial`. |
| `began(p, id, u, v, time)` | A finger landed (ignored while another finger is the pointer). |
| `moved(p, id, u, v)` | Its finger moved (followed even off the edge). |
| `ended(p, id)` | Its finger lifted or was cancelled. |
| `reset(p)` | Drop the finger (focus lost). |
| `takeAim(p, viewWidth, viewHeight = 1080, out)` | **Once per step**: fills `out` and returns true, or false if nothing points. A tap that began and ended between steps is still seen once (`pressed` true). |

## `touchController.ts` — `TouchController` and its layout

| Export | |
|---|---|
| `TouchIcon`, `createTouchIcon(shape, scale = 0.5, rotation = 0, param = 0, twinkles = 0)` | The white picture on a button. |
| `TouchButton`, `createTouchButton(action, size, right, bottom, ring, glow, icon, isVisible = true)` | One round button; `right`/`bottom` are points from the screen's corner (inside the safe area) to the button's edge. |
| `StickConfig`, `createStickConfig(changes = {})` | The stick's feel: `zoneWidth` 0.5, `diameter` 136, `knobDiameter` 66, `reach` 64, `deadZone` 12, `runAt` 0.55, `downAt` 0.6, `upAt` 0.6, `straightUp` π/8, `upDiagonal` 3π/8, `restLeft`/`restBottom` 140, `returnTime` 0.25 s. `changes` stands for the labelled memberwise init. |
| `StickActions`, `createStickActions(left, right, down, run, up = null)` | The actions the stick holds. |
| `TouchLayout`, `createTouchLayout(stick = createStickConfig(), stickActions, buttons, sentenceZoneHeight = 300, minTarget = 72, hitSlop = 16, fadeTime = 0.3)` | The pad as data. |
| `create(layout, input)` | The pad. It **copies** the layout (Swift copies the struct), so `setButtonVisible` never edits the game's constant. |
| `isActive(tc)` | Responds to touches: enabled and not hidden by a gamepad. |
| `tc.isEnabled`, `tc.gamepadConnected` | `readonly`: change them only through the two setters below. |
| `setGamepadConnected(tc, connected)` | The Swift `gamepadConnected` setter: connecting hides and releases the pad (unless `hidesWhenGamepadConnected` is false). |
| `setEnabled(tc, enabled)` | The Swift `isEnabled` setter: false fades out and releases everything (while frozen reading). |
| `tc.hidesWhenGamepadConnected`, `tc.showsDirections` | Plain fields (true / false): keep the pad with a controller; draw the six direction arrows. |
| `setScreen(tc, width, height, top = 0, left = 0, bottom = 0, right = 0)` | Screen size and safe-area insets (`InputSystem` does it). |
| `setButtonVisible(tc, index, visible)` | E.g. Wings once owned. Hiding releases it. |
| `restPoint(tc, out)` / `buttonCentre(tc, i, out)` | Geometry, points. |
| `isInSentenceZone(tc, x, y)` / `isInStickZone(tc, x, y)` | Routing geometry. |
| `hitTest(tc, x, y)` | Nearest visible button whose target (max(size, minTarget)/2 + hitSlop) contains the point, or null. |
| `began(tc, id, x, y, t)` → boolean, `moved(tc, id, x, y, t)`, `ended(tc, id, t)`, `releaseAll(tc, t)` | Touch feed. |
| `isPressed(tc, i)` | Button `i` is held. State fields: `stickVector`, `stickStrength`, `stickCentre`, `knob`, `stickDirection` (0 left, 1 up-left, 2 up, 3 up-right, 4 right, 5 down, −1 none). |
| `update(tc, dt)` | Fades, the stick gliding home, glows; once per frame (`InputSystem.beginFrame`). |
| `draw(tc, r)` | Draws the pad through `Quads.shape` after `Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)`, last. Same shapes, colours, sizes and order as the Swift. |

Stick behaviour (unchanged): it appears where the thumb lands in the stick zone; nothing until the
thumb is `deadZone` across; walking strength 0.45 just past the dead zone rising to 1 at `runAt`,
where `run` is held too; pull down ≥ `downAt` and more down than across to crouch; pushed ≥ `upAt`,
within `straightUp` of up is `up` alone, to `upDiagonal` is `up` plus a side; dragged past `reach`
the whole stick follows the thumb.

## `keyboardInput.ts` — `KeyboardInput`

| Export | |
|---|---|
| `Modifier` | `{ shift: 1, control: 2, alternate: 4, command: 8 }` (the `UIKeyModifierFlags` bits). |
| `KeyBinding`, `createKeyBinding(key, action)` | `key` is a `KeyboardEvent.code`. |
| `create(input, bindings)` | |
| `handle(kb, code, down, modifiers, time)` | A key went down or up. Command/Control downs are ignored; two keys on one action hold it until both are up; a repeat (down while down) is dropped; `KeyA`…`KeyZ` (without Option) feed `typeLetter`, bound or not. |
| `releaseAll(kb, time)` | Let go of every key. |
| `isBound(kb, code)` | Web only: the surface cancels the browser's default only for bound keys. |

`KeyboardEvent.code` names the physical key, like `UIKeyboardHIDUsage`, so bindings and typed
letters follow key positions, not the layout: on AZERTY the key labelled Q sends `KeyA` and walks
left (ZQSD, the French WASD). O and K sit in the same place on the common layouts, so "ok" still works.

| `Controls.swift` (`UIKeyboardHIDUsage`) | `KeyboardEvent.code` | Action |
|---|---|---|
| `keyboardLeftArrow`, `keyboardA` | `ArrowLeft`, `KeyA` | left |
| `keyboardRightArrow`, `keyboardD` | `ArrowRight`, `KeyD` | right |
| `keyboardDownArrow`, `keyboardS` | `ArrowDown`, `KeyS` | down |
| `keyboardSpacebar`, `keyboardUpArrow`, `keyboardW` | `Space`, `ArrowUp`, `KeyW` | jump |
| `keyboardF`, `keyboardR` | `KeyF`, `KeyR` | forward |
| `keyboardLeftShift`, `keyboardRightShift` | `ShiftLeft`, `ShiftRight` | run |
| `keyboardJ`, `keyboardZ` | `KeyJ`, `KeyZ` | attack |
| `keyboardL` | `KeyL` | capture |
| `keyboardK`, `keyboardX` | `KeyK`, `KeyX` | cast |
| `keyboardE`, `keyboardC` | `KeyE`, `KeyC` | wings |
| `keyboardH` | `KeyH` | hurt |
| `keyboardM` | `KeyM` | mute |
| `keyboardN` | `KeyN` | music |
| `keyboardGraveAccentAndTilde`, `keyboardF3` | `Backquote`, `F3` | debug |
| `keyboardSlash`, `keyboardF1` | `Slash`, `F1` | help |
| `keyboardReturnOrEnter`, `keypadEnter` | `Enter`, `NumpadEnter` | skip |

Letters: `keyboardA`…`keyboardZ` (HID 4…29) → `KeyA`…`KeyZ`, fed as `'a'`…`'z'`.

## `gamepadInput.ts` — `GamepadInput`

| Export | |
|---|---|
| `GamepadButton` | `a b x y leftShoulder rightShoulder leftTrigger rightTrigger dpadUp dpadDown dpadLeft dpadRight leftStickUp leftStickDown leftStickLeft leftStickRight menu options`, numbered. |
| `GamepadBinding`, `createGamepadBinding(button, action)` | |
| `Tuning` | `stickThreshold` 0.35. |
| `GamepadLike`, `PadSource`, `browserPads()` | What is read of a `Gamepad`; where pads come from (`navigator.getGamepads()`; tests pass their own). |
| `create(input, bindings, pads = browserPads)` | Picks a controller at once (`refresh`). |
| `refresh(gp)` | Re-pick the controller: the first connected pad with `mapping === 'standard'`. A change calls `onConnectionChange`; losing it releases every gamepad hold. The surface calls it on `gamepadconnected` / `gamepaddisconnected`. |
| `poll(gp, time)` | Once per frame (`InputSystem.beginFrame`): each bound action held at its strongest control's value. |
| `gp.isConnected`, `gp.onConnectionChange` | |

Standard mapping: A 0, B 1, X 2, Y 3, LB 4, RB 5, LT 6, RT 7, Back/Select/View 8 (`options`),
Start/Options/Menu 9 (`menu`), d-pad 12–15; left stick axes 0 (x, right +) and 1 (y, **down +**,
the opposite of GameController). Buttons count when `pressed` (the browser's own trigger
threshold, as `isPressed` is GameController's); stick directions past 0.35 count with their value
(capped at 1) as strength.

## `inputSystem.ts` — `InputSystem`

| Export | |
|---|---|
| `create(actionCount, touchLayout, keys, gamepad, pads = browserPads)` | The one object the game makes: `state`, `touch`, `pointer`, `gamepad`, `keyboard`, `surfaceSize`. |
| `beginFrame(system, time, dt)` | Poll the gamepad, animate the pad. Before the steps. |
| `endFrame(system)` | Clear edges. After the steps. |
| `surfaceTouch(system, phase, id, x, y, timestamp)` | One touch change (points). |
| `surfaceKey(system, code, down, modifiers, timestamp)` | One key change. |
| `surfaceLayout(system, width, height, top, left, bottom, right)` | Size and safe area, points. |
| `surfaceLostFocus(system, timestamp)` | Release keys, pad, pointer and every source. |

**Touch routing** (unchanged from iOS):

1. A touch that **begins** in the sentence zone (`y < insets.top + sentenceZoneHeight`, 300 pt) goes
   to the pointer — the first such finger only; others there go nowhere until it lifts.
2. While the pad is inactive (`setEnabled(false)` while she reads, or hidden by a gamepad) **every**
   touch goes to the pointer, wherever it begins.
3. Any other touch goes to the pad: the nearest button whose target holds it, else the stick if it
   is free and the touch is in the left `zoneWidth` of the screen, else nowhere.
4. A touch stays with what it began on: moves and lifts are routed by id, so a thumb sliding off a
   button keeps it held, and a pointer finger dragged down into the stick zone still reads.

## `surface.ts` — `attach(canvas, system): () => void`

The web's `GameSurfaceView` (input half; the drawable size, render scale and frame rate belong to
the renderer). Also exports `TouchPhase` (`'began' | 'moved' | 'ended' | 'cancelled'`).

- **Pointer Events** on the canvas, every finger by `pointerId`, captured with `setPointerCapture`
  so a finger leaving the canvas keeps reporting. `pointerup` → ended, `pointercancel` and a
  `lostpointercapture` without an up → cancelled. A mouse is one finger (main button only; hover
  moves are ignored); a pen is a finger.
- **Keys** on `window` (`keydown`/`keyup`, `code`, the modifier mask, `timeStamp`); `event.repeat` key-downs are dropped. Ignored while an
  `<input>`, `<textarea>` or contenteditable has focus; focusing one releases everything (the iOS
  `textDidBeginEditing` handler). Command/Control combinations reach the browser untouched; bound
  keys otherwise have their default cancelled (Space, arrows, `/` and F3 quick-find, F1 help).
- **Focus**: `blur`, `pagehide` and `visibilitychange` to hidden → `surfaceLostFocus`. Detaching does
  too.
- **Layout**: a `ResizeObserver` on the canvas and on the inset probe's border box (its padding is
  the insets, so an inset change alone resizes it: the Swift `safeAreaInsetsDidChange`), plus
  `resize`/`orientationchange` → size from
  `getBoundingClientRect` (CSS pixels) and the safe-area insets read from a hidden fixed probe
  element padded with `env(safe-area-inset-*)`.
- **Gamepads**: `gamepadconnected`/`gamepaddisconnected` → `GamepadInput.refresh`.

### Safari behaviours suppressed

| Behaviour | How |
|---|---|
| Scrolling, rubber-banding, pinch zoom | `touch-action: none` on the page and canvas (`hud.css`; `attach` also sets it on its canvas and restores it on detach); `touchstart`/`touchmove` default cancelled on the canvas (listeners registered `passive: false`). |
| Double-tap zoom, the synthetic mouse events and `click` after a tap | `touchend` default cancelled; `pointerdown` default cancelled (no compatibility mouse events); `dblclick` cancelled. |
| WebKit pinch/rotate gestures | `gesturestart`/`gesturechange`/`gestureend` cancelled on `document`. |
| Long-press callout, loupe and text selection | `-webkit-touch-callout: none` and `user-select: none` (`hud.css`); `contextmenu`, `selectstart` and `dragstart` cancelled on the canvas. |
| A HUD text field keeping focus after the canvas is tapped | Cancelling `pointerdown` also cancels the focus change, so `attach` blurs a focused editable itself, as a tap elsewhere would on any page. |

## What differs from iOS, and why

- **Actions are integers in typed arrays** instead of a generic `Hashable` dictionary: nothing
  hashes or allocates per frame.
- **Properties with `didSet`** (`gamepadConnected`, `isEnabled`) are `readonly` fields changed by
  `setGamepadConnected` / `setEnabled`. There are no property observers without classes, and a
  writable field would let a direct write skip the release (the stick held while she reads).
- **`TouchController.create` copies the layout** explicitly: Swift structs copy on assignment,
  JavaScript objects alias, and `setButtonVisible` writes into it.
- **Results that were structs** are `out` records (`takeAim`, `restPoint`, `buttonCentre`); Vec2
  arguments are spelled `x, y`.
- **Keys are `KeyboardEvent.code` strings**, the `Modifier` mask replaces `UIKeyModifierFlags`, and
  `isBound` exists so the surface knows which defaults to cancel. iOS keeps every press without
  Command/Control from the system; the web cancels only bound keys, so Tab, F5, F11, F12 and the
  like keep working in a browser.
- **"A text field has focus"** means a typing `<input>` (not a checkbox, radio, button, range…), a
  `<textarea>` or a contenteditable element; a focused checkbox in a HUD panel leaves the keys to
  the game.
- **macOS loses the key-up of a key released while ⌘ is held.** When a Meta key comes up, the
  surface lets go of every key.
- **Auto-repeat key-downs (`event.repeat`) are dropped by the surface, always.** iPadOS sends no
  repeats; the browser does. After the ⌘-up release a key still physically held therefore stays
  up until it is pressed again — it never comes back as a fresh press (a phantom second Jump is a
  flight).
- **Gamepad selection**: GameController's `current` controller has no web equivalent; the first
  connected standard-mapping pad is used. Browsers only expose a pad after a button is pressed
  on it (privacy), so `isConnected` turns true on first use, not at plug-in. `getGamepads()` in
  Chrome returns new snapshot objects on every call; that allocation is the browser's, and `poll`
  calls it only while a pad is connected (never on an iPad with no controller).
- **Gamepad connect/disconnect** listeners live in `surface.ts` (the one module that touches the
  DOM), not in `GamepadInput`; the gamepad's `refresh` time stamp is `performance.now() / 1000`.
- **`SurfaceInputHandler`** is gone: the surface calls `InputSystem.surface*` directly.
- **Lost touches**: the surface forgets its fingers on focus loss; their later events are ignored
  (on iOS they reach handlers that ignore them; same result).

## Not verified on an iPad

Real multi-touch and Safari's gestures cannot be produced from a desktop browser. On an iPad check:
edge swipes (Safari's back swipe from the left edge, the home indicator at the bottom — neither can
be cancelled by a page), that cancelling `touchstart`/`touchend` does not cost any `pointer*`
events, two-thumb play (stick + Jump) with a third finger in the sentence zone, and the
safe-area insets in standalone (home-screen) mode versus a Safari tab.
