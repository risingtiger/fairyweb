// What golden.test.ts and golden.isolated.ts share: the golden file's shape, the events the Swift
// scenario fires at each step (main.swift's `switch step`), and a letter's recorded state.
import * as Swarm from '../../../src/engine/fx/swarm'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'

export type Golden = {
  input: {
    pool: string[]
    layouts: { words: string[]; width: number; topInset?: number; maxLetterHeight?: number }[]
    picks: [string, string[], number[]][]
    dynamicsWords: string[]
    dynamicsWidth: number
    recordSteps: number[]
    drawSteps: number[]
    readWords: string[]
    readScript: (string | number | boolean)[][]
  }
  glyphs: Record<string, { strokePoints: number; slots: number[][] }>
  layouts: {
    lineCount: number; letterHeight: number; top: number; lastLineY: number; left: number; right: number; bottom: number
    orbCount: number; letterCount: number; wordCount: number; middle: number[]; letters: number[][]; words: number[][]
    tallest: number[]
  }[]
  orbCounts: number[]
  /** The sign's particle count after every step of the toss scenario. */
  particleCounts: number[]
  dynamics: {
    step: number; presence: number; time: number; particles: number; letters: number[][]; settled: boolean
    visible: boolean; backdrop?: number; calls?: (string | number | number[])[][]; glowLayers?: number
  }[]
  readAlong: { steps: (string | number | boolean | number[] | null)[][]; events: (string | number)[][] }
  wordPick: { vocabulary: string[]; picks: [number, string[], number][] }
}

/** main.swift's events, before the sign's step `step`. */
export function applyEvent(sign: SentenceSign.SentenceSign, step: number): void {
  if (step === 230) SentenceSign.setFocusLetters(sign, 0, 1)
  else if (step === 250) {
    sign.lit = 0
    sign.litCount = 1
  } else if (step === 300) {
    SentenceSign.said(sign, 0)
    sign.lit = -1
  } else if (step === 320) SentenceSign.setFocusLetters(sign, 1, 3)
  else if (step === 350) SentenceSign.touch(sign, 1)
  else if (step === 360) SentenceSign.excite(sign, 0)
  else if (step === 380) SentenceSign.setFocusWord(sign, 1, true)
  else if (step === 400) SentenceSign.celebrate(sign, 1)
  else if (step === 420) sign.highlightWord = 3
  else if (step === 470) {
    SentenceSign.setBlank(sign, 5, true)
    sign.blankOutline = true
  } else if (step === 500) SentenceSign.celebrateAll(sign)
  else if (step === 520) SentenceSign.reveal(sign, 5)
  else if (step === 560) SentenceSign.hide(sign)
}

/** Letter n: anchor x, y, scale, form, opacity, highlight, flash, tilt, its orbs' mean x and y. */
export function letterState(sign: SentenceSign.SentenceSign, n: number): number[] {
  const L = SentenceSign.letter(sign, n)
  const s: Swarm.Swarm = L.swarm
  let sx = 0
  let sy = 0
  for (let i = 0; i < s.count; i++) {
    sx += s.position[i].x
    sy += s.position[i].y
  }
  const k = Math.max(s.count, 1)
  return [s.anchor.x, s.anchor.y, s.scale, s.form, L.opacity, L.highlight, L.flash, s.tilt, sx / k, sy / k]
}
