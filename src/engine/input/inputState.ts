// Port of FairyWings/Engine/Input/InputState.swift
//
// Actions are small integers. The Swift `InputState<Action: Hashable>` is generic over the game's
// enum; here the game declares its actions as a numeric `as const` object (`const Action =
// { left: 0, right: 1, … } as const`, numbered 0, 1, 2, … without gaps) and passes how many there
// are to `create`. Every per-action field is a typed array indexed by the action, so nothing is
// hashed or allocated on the frame path. Bindings are checked against `actionCount` when they are
// made (`checkAction`); an action number outside it is a programming error.

/** Where a held action comes from. An action is down if *any* source holds it. */
export const InputSource = {
  keyboard: 0,
  gamepad: 1,
  touch: 2,
  /** Scripted or test input. */
  script: 3,
} as const
export type InputSource = (typeof InputSource)[keyof typeof InputSource]

/** Number of `InputSource` cases (Swift `InputSource.allCases.count`). */
const SOURCE_COUNT = 4

/** Tunables. */
export const Tuning = {
  /** Typed letters remembered. */
  typedCapacity: 16,
  /** Default largest pause between typed letters of one word, ms. */
  typedGapMs: 2000,
} as const

/**
 * Action-based input (spec 6.2): which actions are held, how strongly, and when each press
 * happened, so a quick tap still counts a little later (buffered presses). Also remembers the
 * letters typed on a hardware keyboard, for the grown-up's "ok".
 *
 * Times are seconds in the `performance.now() / 1000` timebase (the web's `CACurrentMediaTime()`),
 * the same as the game loop's `now` and `event.timeStamp / 1000`.
 */
export type InputState = {
  /** How many actions the game has; actions are 0..<actionCount. */
  readonly actionCount: number
  /** Per action: one bit per `InputSource` holding it. */
  held: Uint8Array
  /** Per action × source (`action * 4 + source`): strength 0...1. */
  strength: Float64Array
  /** Per action: when the latest press happened (−∞ if never), and whether `take` already used it. */
  pressedAt: Float64Array
  pressTaken: Uint8Array
  /** Per action: edges since the last `clearEdges()`. */
  pressedEdge: Uint8Array
  releasedEdge: Uint8Array
  typedLetters: Uint8Array
  typedTimes: Float64Array
  typedCount: number
  /** Index of the next write. */
  typedHead: number
}

/** The Swift `init()`, sized for the game's `actionCount` actions. */
export function create(actionCount: number): InputState {
  return {
    actionCount,
    held: new Uint8Array(actionCount),
    strength: new Float64Array(actionCount * SOURCE_COUNT),
    pressedAt: new Float64Array(actionCount).fill(-Infinity),
    pressTaken: new Uint8Array(actionCount).fill(1),
    pressedEdge: new Uint8Array(actionCount),
    releasedEdge: new Uint8Array(actionCount),
    typedLetters: new Uint8Array(Tuning.typedCapacity),
    typedTimes: new Float64Array(Tuning.typedCapacity),
    typedCount: 0,
    typedHead: 0,
  }
}

/** Web only (load time): throws unless `action` is one of this state's 0..<actionCount. */
export function checkAction(s: InputState, action: number): void {
  if (Number.isInteger(action) && action >= 0 && action < s.actionCount) return
  throw new Error(`[input] action ${action} is not in 0..<${s.actionCount}: number the actions 0, 1, 2, … and pass their count`)
}

// MARK: Feeding it

/**
 * Records that `source` now holds (or no longer holds) `action`, with a strength 0...1 (1 for keys
 * and buttons; the stick's partial value for touch). A press is recorded when the action goes from
 * held by nobody to held; holding it from a second source doesn't re-press.
 * (`strength` keeps its Swift default; before the required `time` it is reached by passing `undefined`.)
 */
export function set(s: InputState, action: number, held: boolean, source: InputSource, strength = 1, time: number): void {
  const bit = 1 << source
  const wasDown = s.held[action] !== 0
  if (held) {
    s.held[action] |= bit
    s.strength[action * SOURCE_COUNT + source] = Math.max(0, Math.min(1, strength))
  } else {
    s.held[action] &= ~bit
    s.strength[action * SOURCE_COUNT + source] = 0
  }
  const isDown = s.held[action] !== 0
  if (isDown && !wasDown) {
    s.pressedAt[action] = time
    s.pressTaken[action] = 0
    s.pressedEdge[action] = 1
    return
  }
  if (!isDown && wasDown) s.releasedEdge[action] = 1
}

/** Releases everything a source holds (or every source, if null), e.g. when the app loses focus. */
export function releaseAll(s: InputState, source: InputSource | null = null, time: number): void {
  for (let action = 0; action < s.actionCount; action++) {
    if (source !== null) {
      set(s, action, false, source, 1, time)
      continue
    }
    for (let src = 0; src < SOURCE_COUNT; src++) set(s, action, false, src as InputSource, 1, time)
  }
}

/** Forgets the "pressed" and "released" edges. Call once per displayed frame, after the steps. */
export function clearEdges(s: InputState): void {
  s.pressedEdge.fill(0)
  s.releasedEdge.fill(0)
}

// MARK: Reading it

/** True while any source holds the action. */
export function isDown(s: InputState, action: number): boolean {
  return s.held[action] !== 0
}

/** The strongest holding source's strength, 0...1 (0 when not held). */
export function strength(s: InputState, action: number): number {
  const i = action * SOURCE_COUNT
  return Math.max(s.strength[i], s.strength[i + 1], s.strength[i + 2], s.strength[i + 3])
}

/** True if the action was pressed since the last `clearEdges()`. */
export function wasPressed(s: InputState, action: number): boolean {
  return s.pressedEdge[action] !== 0
}

/** True if the action was released since the last `clearEdges()`. */
export function wasReleased(s: InputState, action: number): boolean {
  return s.releasedEdge[action] !== 0
}

/** When the latest press happened (−∞ if never). */
export function pressedAt(s: InputState, action: number): number {
  return s.pressedAt[action]
}

/**
 * Buffered press: true **once per press** if it happened within `bufferMs` of `now`, and consumes
 * it. Jump uses 130 ms, actions 150 ms, UI toggles 250 ms (spec 6.2).
 */
export function take(s: InputState, action: number, now: number, bufferMs: number): boolean {
  if (s.pressTaken[action] !== 0) return false
  if (now - s.pressedAt[action] > bufferMs / 1000) return false
  s.pressTaken[action] = 1
  return true
}

// MARK: Typed letters

/** Remembers a typed letter (ASCII a–z or A–Z, as a char code; anything else is ignored). */
export function typeLetter(s: InputState, ascii: number, time: number): void {
  let c = ascii
  if (c >= 65 && c <= 90) c += 32
  if (c < 97 || c > 122) return
  const capacity = s.typedLetters.length
  s.typedLetters[s.typedHead] = c
  s.typedTimes[s.typedHead] = time
  s.typedHead = (s.typedHead + 1) % capacity
  s.typedCount = Math.min(s.typedCount + 1, capacity)
}

/**
 * True if the last letters typed spell `word` (case-insensitive), all typed after `since`, each
 * within `gapMs` of the one before. `word` is ASCII (the Swift compares UTF-8 bytes).
 */
export function typed(s: InputState, word: string, since: number, gapMs: number = Tuning.typedGapMs): boolean {
  const n = word.length
  if (n === 0 || n > s.typedCount) return false
  const capacity = s.typedLetters.length
  let later = Infinity
  for (let k = 0; k < n; k++) {
    let c = word.charCodeAt(n - 1 - k)
    if (c >= 65 && c <= 90) c += 32
    const i = (s.typedHead - 1 - k + capacity * 2) % capacity
    if (s.typedLetters[i] !== c || !(s.typedTimes[i] > since)) return false
    if (later !== Infinity && later - s.typedTimes[i] > gapMs / 1000) return false
    later = s.typedTimes[i]
  }
  return true
}

/** Clears the typed-letter history. */
export function forgetTyped(s: InputState): void {
  s.typedCount = 0
}
