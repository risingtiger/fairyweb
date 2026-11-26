// Port of FairyWings/Game/ClimbReading/ClimbSentences.swift
// SKELETON: signatures only (`finals` is ported on fill/turn)
// `ClimbSentence` and `ClimbStop` have methods, so they are their own modules beside this one
// (`climbSentence.ts`, `climbStop.ts`).
//
// The five reading stops on the way up the tall tree, in order (DESIGN §6.1): four forks, each
// reading a phrase from the reading pool with its picture on one of the fork's perches, and the last
// stop, which reads one of the tree's own lines up to the wings.
//
// The forks bring in perches of the kinds and sizes the climb's layout was made for, slot by slot
// (`ClimbLayout.generate(forks)`), all of a fork in one colour and with nothing on them but the
// pictures, so only the pictures tell them apart.
import * as PerchLook from '../climb/perchLook'
import type * as ClimbSentence from './climbSentence'
import type * as ClimbStop from './climbStop'

/** Stops 0…4 (DESIGN's stops 1…5), in the order she reaches them. Shared: never edit. */
export const stops: readonly ClimbStop.ClimbStop[] = [
  {
    looks: [
      { kind: 'flower', color: 'yellow', big: false, extra: 'none' },
      { kind: 'flower', color: 'yellow', big: false, extra: 'none' },
      { kind: 'flower', color: 'yellow', big: false, extra: 'none' },
    ],
  },
  {
    looks: [
      { kind: 'leaf', color: 'green', big: true, extra: 'none' },
      { kind: 'leaf', color: 'green', big: false, extra: 'none' },
      { kind: 'flower', color: 'yellow', big: true, extra: 'none' },
    ],
  },
  {
    looks: [
      { kind: 'leaf', color: 'green', big: false, extra: 'none' },
      { kind: 'leaf', color: 'green', big: false, extra: 'none' },
      { kind: 'flower', color: 'yellow', big: false, extra: 'none' },
    ],
  },
  {
    looks: [
      { kind: 'branch', color: 'brown', big: false, extra: 'none' },
      { kind: 'branch', color: 'brown', big: false, extra: 'none' },
    ],
  },
  { looks: [] },
]

/**
 * The last stop's lines, Level 2's own (never in the reading pool): one at random each climb.
 * SKELETON: data not ported — four `ClimbSentence.createFinal(marked, hint)`, all with the hint
 * "fly up to Pip's wings": "Fly [U]p And G[e]t The W[ing]s", "Z[i]p [U]p To The T[o]p",
 * "Fl[a]p [U]p To The W[ing]s", "R[u]sh Up And Gr[a]b The W[ing]s" (in that order).
 */
export const finals: readonly ClimbSentence.ClimbSentence[] = []

/**
 * Per fork (every stop but the final one), the candidates' looks (one set: the pictures, not the
 * perches, change from climb to climb). A new array: load time.
 */
export function forkLooks(): PerchLook.PerchLook[][][] {
  return stops.filter((stop) => stop.looks.length > 0).map((stop) => [stop.looks.slice()])
}

/** The final line with this id, or null. (Swift `sentence(byId:)`.) */
export function sentence(id: string): ClimbSentence.ClimbSentence | null {
  return finals.find((s) => s.id === id) ?? null
}

/**
 * Everything wrong with the stops (empty when every rule holds): four forks of 2–3 perches whose art
 * exists, then one final stop. (Swift `problems(with:)`.)
 */
export function problems(list: readonly ClimbStop.ClimbStop[] = stops): string[] {
  const out: string[] = []
  list.forEach((stop, n) => {
    const final = stop.looks.length === 0 // ClimbStop.isFinal
    if (final !== (n === list.length - 1)) out.push(`stop ${n}: only the last stop is final`)
    if (!final && !(stop.looks.length >= 2 && stop.looks.length <= 3)) out.push(`stop ${n}: ${stop.looks.length} perches`)
    stop.looks.forEach((look, i) => {
      if (!PerchLook.isValid(look)) out.push(`stop ${n}: slot ${i} (${PerchLook.name(look)}) has no art`)
    })
  })
  return out
}
