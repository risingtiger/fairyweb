// Port of FairyWings/Game/Config/Controls.swift
// SKELETON: signatures only
// (Everything here is constant data built from the engine's makers, so it is ported in full.)
import * as GamepadInput from '../../engine/input/gamepadInput'
import * as KeyboardInput from '../../engine/input/keyboardInput'
import * as TouchController from '../../engine/input/touchController'
import * as Color from '../../engine/render/color'
import { Shape } from '../../engine/render/shape'

/**
 * Everything the child (or a grown-up) can ask the game to do (spec 6.1). Keys, gamepad buttons
 * and the touch pad all hold these; the game only ever asks about actions. Numbered without gaps
 * for `InputState` (docs/engine/input.md "Actions are integers").
 */
export const Action = {
  /** Walk (or run) left / right; crouch on the ground, dive while flying. */
  left: 0,
  right: 1,
  down: 2,
  /** Hold for a higher jump; press again in the air to fly (with wings on), hold to climb. */
  jump: 3,
  /**
   * Toward the distance: in the clouds (Level 3), held as she jumps (or steps off) to fly on to
   * the next cloud — the stick pushed up, up-left or up-right (forward with left or right held).
   */
  forward: 4,
  /** Run instead of walk (fly fast while flying). */
  run: 5,
  /** Wave the wand (bops a clue thing). */
  attack: 6,
  /** Catch the thing in front of her. */
  capture: 7,
  /** A spell, just for fun. */
  cast: 8,
  /** Cycle the wings she owns, then put them away. */
  wings: 9,
  /** A demo tumble (H). */
  hurt: 10,
  /** Sound on/off (everything but the elf's voice), music on/off. */
  mute: 11,
  music: 12,
  /** The stats overlay. */
  debug: 13,
  /** The controls panel. */
  help: 14,
  /** The grown-up's "ok" (the invisible strip; typing o k on a keyboard goes through `typed`). */
  ok: 15,
  /** Skip the elf's talking. */
  skip: 16,
} as const
export type Action = (typeof Action)[keyof typeof Action]

/** How many actions there are (the `InputState` / `InputSystem` count; Swift `Action.allCases.count`). */
export const ACTION_COUNT = 17

/** How long a press stays "fresh" for `InputState.take`, milliseconds (spec 4.1, 6.2). */
export const Buffer = {
  /** A jump pressed up to this long before it's possible still counts. */
  jump: 130,
  /** Wand, catch, spell, tumble. */
  action: 150,
  /** The wings toggle. */
  wings: 150,
  /** Help, debug, mute, music, skip, ok. */
  toggle: 250,
} as const

/**
 * Hardware keyboard (spec 6.1), by `KeyboardEvent.code` (docs/engine/input.md table). Letters are
 * also fed to the typed-word history (for "ok").
 */
export const keys: KeyboardInput.KeyBinding[] = [
  KeyboardInput.createKeyBinding('ArrowLeft', Action.left), KeyboardInput.createKeyBinding('KeyA', Action.left),
  KeyboardInput.createKeyBinding('ArrowRight', Action.right), KeyboardInput.createKeyBinding('KeyD', Action.right),
  KeyboardInput.createKeyBinding('ArrowDown', Action.down), KeyboardInput.createKeyBinding('KeyS', Action.down),
  KeyboardInput.createKeyBinding('Space', Action.jump), KeyboardInput.createKeyBinding('ArrowUp', Action.jump), KeyboardInput.createKeyBinding('KeyW', Action.jump),
  KeyboardInput.createKeyBinding('KeyF', Action.forward), KeyboardInput.createKeyBinding('KeyR', Action.forward),
  KeyboardInput.createKeyBinding('ShiftLeft', Action.run), KeyboardInput.createKeyBinding('ShiftRight', Action.run),
  KeyboardInput.createKeyBinding('KeyJ', Action.attack), KeyboardInput.createKeyBinding('KeyZ', Action.attack),
  KeyboardInput.createKeyBinding('KeyL', Action.capture),
  KeyboardInput.createKeyBinding('KeyK', Action.cast), KeyboardInput.createKeyBinding('KeyX', Action.cast),
  KeyboardInput.createKeyBinding('KeyE', Action.wings), KeyboardInput.createKeyBinding('KeyC', Action.wings),
  KeyboardInput.createKeyBinding('KeyH', Action.hurt),
  KeyboardInput.createKeyBinding('KeyM', Action.mute),
  KeyboardInput.createKeyBinding('KeyN', Action.music),
  KeyboardInput.createKeyBinding('Backquote', Action.debug), KeyboardInput.createKeyBinding('F3', Action.debug),
  KeyboardInput.createKeyBinding('Slash', Action.help), KeyboardInput.createKeyBinding('F1', Action.help),
  KeyboardInput.createKeyBinding('Enter', Action.skip), KeyboardInput.createKeyBinding('NumpadEnter', Action.skip),
]

/**
 * Game controllers, standard mapping (spec 6.1): A jump, X wand, Y catch, B spell, LB wings,
 * RB/RT run, Back/Select stats, Start help.
 */
export const gamepad: GamepadInput.GamepadBinding[] = [
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.dpadLeft, Action.left), GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.leftStickLeft, Action.left),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.dpadRight, Action.right),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.leftStickRight, Action.right),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.dpadDown, Action.down), GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.leftStickDown, Action.down),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.dpadUp, Action.forward), GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.leftStickUp, Action.forward),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.a, Action.jump),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.rightShoulder, Action.run), GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.rightTrigger, Action.run),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.x, Action.attack),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.y, Action.capture),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.b, Action.cast),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.leftShoulder, Action.wings),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.options, Action.debug),
  GamepadInput.createGamepadBinding(GamepadInput.GamepadButton.menu, Action.help),
]

/** Index of each button in `touchLayout.buttons` (for `TouchController.setButtonVisible`). */
export const Button = {
  jump: 0,
  capture: 1,
  cast: 2,
  attack: 3,
  /** Hidden until she owns wings. */
  wings: 4,
} as const

/**
 * The on-screen pad (points). A floating stick on the left half (walk, run past 55 %, pull
 * down to crouch, push up for "forward", up-left or up-right for forward and that way) and a
 * thumb arc round the bottom-right corner: Jump biggest and lowest,
 * Catch above-left of it, Magic and Wand further up the arc, the small Wings toggle above.
 * `TouchController.create` copies it, so this constant is never edited.
 */
export const touchLayout: TouchController.TouchLayout = TouchController.createTouchLayout(
  TouchController.createStickConfig(),
  TouchController.createStickActions(Action.left, Action.right, Action.down, Action.run, Action.forward),
  [
    // Jump: an up arrow; centre 86 pt in from the corner.
    TouchController.createTouchButton(Action.jump, 112, 30, 30, Color.hex(0xff9fe6), Color.rgba(255, 140, 225, 0.55),
      TouchController.createTouchIcon(Shape.arrow, 0.46)),
    // Catch: an open hand, with the gold of the ring that opens when she catches.
    TouchController.createTouchButton(Action.capture, 84, 194, 70, Color.hex(0xffd36e), Color.rgba(255, 205, 90, 0.5),
      TouchController.createTouchIcon(Shape.hand, 0.6)),
    // Magic: three twinkles.
    TouchController.createTouchButton(Action.cast, 76, 158, 176, Color.hex(0x9fd8ff), Color.rgba(140, 205, 255, 0.5),
      TouchController.createTouchIcon(Shape.twinkles, 0.62)),
    // Wand: a wand with a twinkle at its tip.
    TouchController.createTouchButton(Action.attack, 84, 58, 198, Color.hex(0xc9a2ff), Color.rgba(190, 140, 255, 0.5),
      TouchController.createTouchIcon(Shape.wand, 0.62)),
    // Wings: a pair of butterfly wings; small, above the arc; hidden until she owns a pair.
    TouchController.createTouchButton(Action.wings, 64, 78, 330, Color.hex(0xe8b8ff), Color.rgba(225, 170, 255, 0.5),
      TouchController.createTouchIcon(Shape.butterfly, 0.62), false),
  ],
)
