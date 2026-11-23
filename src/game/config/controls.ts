// Port of FairyWings/Game/Config/Controls.swift
// SKELETON: signatures only
// (Everything here is constant data built from the engine's makers, so it is ported in full.)
import { createGamepadBinding, GamepadButton, type GamepadBinding } from '../../engine/input/gamepadInput'
import { createKeyBinding, type KeyBinding } from '../../engine/input/keyboardInput'
import {
  createStickActions, createStickConfig, createTouchButton, createTouchIcon, createTouchLayout, type TouchLayout,
} from '../../engine/input/touchController'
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
export const keys: KeyBinding[] = [
  createKeyBinding('ArrowLeft', Action.left), createKeyBinding('KeyA', Action.left),
  createKeyBinding('ArrowRight', Action.right), createKeyBinding('KeyD', Action.right),
  createKeyBinding('ArrowDown', Action.down), createKeyBinding('KeyS', Action.down),
  createKeyBinding('Space', Action.jump), createKeyBinding('ArrowUp', Action.jump), createKeyBinding('KeyW', Action.jump),
  createKeyBinding('KeyF', Action.forward), createKeyBinding('KeyR', Action.forward),
  createKeyBinding('ShiftLeft', Action.run), createKeyBinding('ShiftRight', Action.run),
  createKeyBinding('KeyJ', Action.attack), createKeyBinding('KeyZ', Action.attack),
  createKeyBinding('KeyL', Action.capture),
  createKeyBinding('KeyK', Action.cast), createKeyBinding('KeyX', Action.cast),
  createKeyBinding('KeyE', Action.wings), createKeyBinding('KeyC', Action.wings),
  createKeyBinding('KeyH', Action.hurt),
  createKeyBinding('KeyM', Action.mute),
  createKeyBinding('KeyN', Action.music),
  createKeyBinding('Backquote', Action.debug), createKeyBinding('F3', Action.debug),
  createKeyBinding('Slash', Action.help), createKeyBinding('F1', Action.help),
  createKeyBinding('Enter', Action.skip), createKeyBinding('NumpadEnter', Action.skip),
]

/**
 * Game controllers, standard mapping (spec 6.1): A jump, X wand, Y catch, B spell, LB wings,
 * RB/RT run, Back/Select stats, Start help.
 */
export const gamepad: GamepadBinding[] = [
  createGamepadBinding(GamepadButton.dpadLeft, Action.left), createGamepadBinding(GamepadButton.leftStickLeft, Action.left),
  createGamepadBinding(GamepadButton.dpadRight, Action.right),
  createGamepadBinding(GamepadButton.leftStickRight, Action.right),
  createGamepadBinding(GamepadButton.dpadDown, Action.down), createGamepadBinding(GamepadButton.leftStickDown, Action.down),
  createGamepadBinding(GamepadButton.dpadUp, Action.forward), createGamepadBinding(GamepadButton.leftStickUp, Action.forward),
  createGamepadBinding(GamepadButton.a, Action.jump),
  createGamepadBinding(GamepadButton.rightShoulder, Action.run), createGamepadBinding(GamepadButton.rightTrigger, Action.run),
  createGamepadBinding(GamepadButton.x, Action.attack),
  createGamepadBinding(GamepadButton.y, Action.capture),
  createGamepadBinding(GamepadButton.b, Action.cast),
  createGamepadBinding(GamepadButton.leftShoulder, Action.wings),
  createGamepadBinding(GamepadButton.options, Action.debug),
  createGamepadBinding(GamepadButton.menu, Action.help),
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
export const touchLayout: TouchLayout = createTouchLayout(
  createStickConfig(),
  createStickActions(Action.left, Action.right, Action.down, Action.run, Action.forward),
  [
    // Jump: an up arrow; centre 86 pt in from the corner.
    createTouchButton(Action.jump, 112, 30, 30, Color.hex(0xff9fe6), Color.rgba(255, 140, 225, 0.55),
      createTouchIcon(Shape.arrow, 0.46)),
    // Catch: an open hand, with the gold of the ring that opens when she catches.
    createTouchButton(Action.capture, 84, 194, 70, Color.hex(0xffd36e), Color.rgba(255, 205, 90, 0.5),
      createTouchIcon(Shape.hand, 0.6)),
    // Magic: three twinkles.
    createTouchButton(Action.cast, 76, 158, 176, Color.hex(0x9fd8ff), Color.rgba(140, 205, 255, 0.5),
      createTouchIcon(Shape.twinkles, 0.62)),
    // Wand: a wand with a twinkle at its tip.
    createTouchButton(Action.attack, 84, 58, 198, Color.hex(0xc9a2ff), Color.rgba(190, 140, 255, 0.5),
      createTouchIcon(Shape.wand, 0.62)),
    // Wings: a pair of butterfly wings; small, above the arc; hidden until she owns a pair.
    createTouchButton(Action.wings, 64, 78, 330, Color.hex(0xe8b8ff), Color.rgba(225, 170, 255, 0.5),
      createTouchIcon(Shape.butterfly, 0.62), false),
  ],
)
