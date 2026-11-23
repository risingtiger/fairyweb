// Port of FairyWings/Engine/Input/KeyboardInput.swift
import * as InputState from './inputState'

/**
 * Modifier keys held with a key, as bits (the web's `UIKeyModifierFlags`): the surface builds the
 * mask from `KeyboardEvent.shiftKey` / `ctrlKey` / `altKey` / `metaKey`.
 */
export const Modifier = { shift: 1, control: 2, alternate: 4, command: 8 } as const

/**
 * One hardware-keyboard binding: this key holds this action. `key` is a `KeyboardEvent.code`
 * (`'Space'`, `'ArrowLeft'`, `'KeyZ'`, …): the physical key, whatever the layout, like the
 * `UIKeyboardHIDUsage` it replaces.
 */
export type KeyBinding = { key: string; action: number }

export function createKeyBinding(key: string, action: number): KeyBinding {
  return { key, action }
}

/**
 * Turns hardware-keyboard presses into actions (source `keyboard`) and remembers typed letters
 * (spec 6.1/6.2): keys with Command (Meta) or Control held are ignored; holding two keys bound to
 * the same action keeps it held until both are up; key repeat never re-presses (a repeat arrives
 * while its key is already down and is dropped).
 */
export type KeyboardInput = {
  readonly input: InputState.InputState
  actionsForKey: Map<string, number[]>
  /** Per action: how many of its keys are down. */
  heldCount: Int32Array
  /** The bound actions, each once (the Swift `heldCount.keys`). */
  boundActions: number[]
  downKeys: Set<string>
}

export function create(input: InputState.InputState, bindings: KeyBinding[]): KeyboardInput {
  const actionsForKey = new Map<string, number[]>()
  const boundActions: number[] = []
  for (const b of bindings) {
    InputState.checkAction(input, b.action)
    const list = actionsForKey.get(b.key)
    if (list === undefined) actionsForKey.set(b.key, [b.action])
    else list.push(b.action)
    if (!boundActions.includes(b.action)) boundActions.push(b.action)
  }
  return { input, actionsForKey, heldCount: new Int32Array(input.actionCount), boundActions, downKeys: new Set() }
}

/** Web only: true if `code` holds some action (the surface keeps the browser's default action off it). */
export function isBound(kb: KeyboardInput, code: string): boolean {
  return kb.actionsForKey.has(code)
}

/** A key went down (`down` true) or up. `code` is the `KeyboardEvent.code`; `modifiers` a `Modifier` mask. */
export function handle(kb: KeyboardInput, code: string, down: boolean, modifiers: number, time: number): void {
  if (down) {
    keyDown(kb, code, modifiers, time)
    return
  }
  if (!kb.downKeys.delete(code)) return
  const actions = kb.actionsForKey.get(code)
  if (actions === undefined) return
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i]
    const n = Math.max(0, kb.heldCount[a] - 1)
    kb.heldCount[a] = n
    if (n === 0) InputState.set(kb.input, a, false, InputState.InputSource.keyboard, 1, time)
  }
}

function keyDown(kb: KeyboardInput, code: string, modifiers: number, time: number): void {
  if ((modifiers & (Modifier.command | Modifier.control)) !== 0) return
  if (kb.downKeys.has(code)) return
  kb.downKeys.add(code)
  // Letters a–z ('KeyA'…'KeyZ') are remembered for typed words.
  if (isLetterKey(code) && (modifiers & Modifier.alternate) === 0) {
    InputState.typeLetter(kb.input, code.charCodeAt(3) + 32, time)
  }
  const actions = kb.actionsForKey.get(code)
  if (actions === undefined) return
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i]
    const n = kb.heldCount[a] + 1
    kb.heldCount[a] = n
    if (n === 1) InputState.set(kb.input, a, true, InputState.InputSource.keyboard, 1, time)
  }
}

/** 'KeyA' … 'KeyZ' (the HID usages keyboardA…keyboardZ). */
function isLetterKey(code: string): boolean {
  if (code.length !== 4 || !code.startsWith('Key')) return false
  const c = code.charCodeAt(3)
  return c >= 65 && c <= 90
}

/** Lets go of every key (the app lost focus). */
export function releaseAll(kb: KeyboardInput, time: number): void {
  kb.downKeys.clear()
  for (let i = 0; i < kb.boundActions.length; i++) {
    const a = kb.boundActions[i]
    kb.heldCount[a] = 0
    InputState.set(kb.input, a, false, InputState.InputSource.keyboard, 1, time)
  }
}
