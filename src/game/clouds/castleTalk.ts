// Port of FairyWings/Game/Clouds/CastleTalk.swift
// SKELETON: signatures only
// The file's other type, `TalkRunner`, is its own module (talkRunner.ts).
import { notPorted } from '../notPorted'

// The talking at Twinkle's castle (docs/level3/DESIGN.md §10.3): who says what, in order. Each
// line's `seconds` is its recording's length (from `afinfo`): the scene waits that long, the
// speaker's mouth moving. Re-recording a line: replace the file in the voice folder, set its
// `seconds` again.

/** Who says a line (`everyone`: all three together, cheering). The raw values are the names. */
export type Speaker = 'twinkle' | 'pip' | 'crystal' | 'everyone' | 'dragon' | 'rhonoa'

/** The name a caption shows. */
export function displayName(_speaker: Speaker): string {
  return notPorted('CastleTalk.displayName')
}

export type Line = {
  speaker: Speaker
  /** The voice file, without `.mp3`. */
  file: string
  seconds: number
  /** What it says (a suggestion, for the recording). */
  words: string
}

/** Swift's memberwise `Line(speaker:file:seconds:words:)`. Load time. */
export function createLine(speaker: Speaker, file: string, seconds: number, words: string): Line {
  return { speaker, file, seconds, words }
}

/** Twinkle's first line at the castle (she holds her hand up while she says it). */
export const helloFile = 'twinkle-castle-thank-you'

/** The pause between two lines, seconds. */
export const gap = 0.35

/**
 * Up in the air beside the balcony: Pip calls out as soon as they're there (while Twinkle flies
 * up to meet them), she answers, Crystal answers her (about 17 s).
 */
export const meeting: readonly Line[] = [
  createLine('pip', 'elf-castle-came-fast', 9.64, 'Twinkle, I came as fast as I could…'),
  createLine('twinkle', helloFile, 4.44, 'Oh, thank you, Crystal! I think w…'),
  createLine('crystal', 'crystal-castle-friends', 2.27, 'I think we\'re going to be friends…'),
]

/** On the balcony once they've all landed, before the dragon comes (about 8 s). */
export const balcony: readonly Line[] = [
  createLine('twinkle', 'twinkle-castle-dragons-attacking', 7.81, 'The dragons have been attacking…'),
]

/** On the balcony, as the dragon flies in (about 7 s). */
export const dragon: readonly Line[] = [
  createLine('crystal', 'crystal-castle-dragon-coming', 3.0, 'Oh no! There\'s a dragon coming!'),
  createLine('pip', 'elf-castle-use-your-wand', 3.55, 'Use your wand, Crystal! Come on!'),
]

/** Every line, preloaded at launch. */
export const all: readonly Line[] = [...meeting, ...balcony, ...dragon]

/** How long `lines` take, gaps included, seconds. */
export function length(_lines: readonly Line[]): number {
  return notPorted('CastleTalk.length')
}
