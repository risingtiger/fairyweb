// Port of FairyWings/Game/Battle/BattleTalk.swift
// SKELETON: signatures only
import type * as CastleTalk from '../clouds/castleTalk'

// The talking in the dragon fights (docs/level4/DESIGN.md §6), in `CastleTalk`'s form. A line
// without its recording yet holds its place for `seconds` (8 s) and plays once its mp3 is in
// `voice/` (then set `seconds` from `afinfo`). Load-time constants: never edit them.
// (`WandTier`, the second type in BattleTalk.swift, is `battle/wandTier.ts`.)

type Line = CastleTalk.Line

/** Pip tells Crystal about the gems, the first time they float by. */
export const gems: readonly Line[] = [
  { speaker: 'pip', file: 'elf-collect-gems', seconds: 8,
    words: 'Crystal! Catch the gems! They fill up the magic potion, and when it\'s full it shows you the next clue…' },
]

/** Twinkle, a moment after each dragon has fallen out of the sky. */
export const praise: readonly Line[] = [
  { speaker: 'twinkle', file: 'twinkle-fight-dragons', seconds: 4.44, words: 'Wow, you know how to fight dragons!' },
]

/** Halfway through the next dragon flying in from far away: Pip spots it, Crystal answers. */
export const anotherOne: readonly Line[] = [
  { speaker: 'pip', file: 'elf-theres-another-one', seconds: 3.4, words: 'There\'s another one!' },
  { speaker: 'crystal', file: 'crystal-stronger-than-dragon', seconds: 4.13,
    words: 'Together we\'re stronger than that dragon. We got this!' },
]

// The final dragon (`BossScene`). A line shows as a caption only while its mp3 is missing.

/** After the last dragon: they think it's over. */
export const bossRelief: readonly Line[] = [
  { speaker: 'pip', file: 'elf-boss-knocking-them-out', seconds: 5.25,
    words: 'Crystal, you\'re knocking these dragons out of the sky! We might have actually defeated them all!' },
  { speaker: 'twinkle', file: 'twinkle-boss-cant-believe-it', seconds: 4.91,
    words: 'I can\'t believe it. I thought we\'d never be able to take out so many.' },
]

/** After the pause hanging in the air. */
export const bossSpotted: readonly Line[] = [
  { speaker: 'crystal', file: 'crystal-boss-really-big', seconds: 7.31,
    words: 'Twinkle... I don\'t think we got them all. I see one coming now.... It\'s.... really.... BIG!' },
]

/** With the suspense music playing. */
export const bossPlea: readonly Line[] = [
  { speaker: 'twinkle', file: 'twinkle-boss-need-your-help', seconds: 4.6,
    words: 'Crystal, we need your help with this one. It\'s kind of scary.' },
  { speaker: 'crystal', file: 'crystal-boss-a-little-scared', seconds: 3.97,
    words: 'I don\'t know if I can. I\'m a little scared!' },
  { speaker: 'pip', file: 'elf-boss-wands-are-magical', seconds: 9.4,
    words: 'Crystal, I forgot to tell you. Those wands you picked up from the gems. They\'re really magical. You cast spells with them! Spell the letters and it brings magic!' },
]

/** The final dragon, once it's in full view. */
export const bossTaunt: readonly Line[] = [
  { speaker: 'dragon', file: 'dragon-boss-too-powerful', seconds: 4.13, words: 'I bet you can\'t cast spells on me! I\'m too powerful!' },
]

/** Each time the grown-up says a letter is right. */
export const bossRunesGrowing: readonly Line[] = [
  { speaker: 'twinkle', file: 'twinkle-boss-runes-growing', seconds: 2.93, words: 'Look! The magic runes are growing!' },
]

/** After each spell has burst over it: the dragon, then Pip. */
export const bossHurt: readonly Line[] = [
  { speaker: 'dragon', file: 'dragon-boss-owie', seconds: 3.08, words: 'Owie! Ouch!! Argh, that hurts!' },
  { speaker: 'pip', file: 'elf-boss-spells-working', seconds: 2.35, words: 'Your spells are working, Crystal! Keep it up!' },
]

// The end (docs/level4/DESIGN.md §9.4), recorded 2026-11-14.

/** As Rhonoa first shows, far off behind the bank of cloud. */
export const bossRhonoaComing: readonly Line[] = [
  { speaker: 'twinkle', file: 'twinkle-boss-knew-rhonoa-would-come', seconds: 2.43, words: 'I knew Rhonoa was going to come!' },
]

/** Once Rhonoa's flown right up beside them. */
export const bossRally: readonly Line[] = [
  { speaker: 'rhonoa', file: 'rhonoa-boss-kick-dragon', seconds: 3.24, words: 'Let\'s kick this dragon in the butt!' },
  { speaker: 'crystal', file: 'crystal-boss-all-at-once', seconds: 2.59, words: 'We\'ll kick him out of the sky if we all hit him at once!' },
]

/** Pip, before the count (and again before each try after a miss). */
export const bossOnThree: readonly Line[] = [
  { speaker: 'pip', file: 'elf-boss-on-three', seconds: 2.85, words: 'On three! Let\'s all attack him on three!' },
]

/** The count, each word its own file so the scene keeps the beat (`BossFinale.Tuning.countEvery`)
 *  whatever the recording's pauses; they all strike as "Three!" starts. */
export const bossOne: Line = { speaker: 'pip', file: 'elf-boss-one', seconds: 0.68, words: 'One…' }
export const bossTwo: Line = { speaker: 'pip', file: 'elf-boss-two', seconds: 0.60, words: 'Two…' }
export const bossThree: Line = { speaker: 'pip', file: 'elf-boss-three', seconds: 0.68, words: 'Three!' }
export const bossCount: readonly Line[] = [bossOne, bossTwo, bossThree]

/** All four together, in a ring round the light. */
export const bossWeDidIt: readonly Line[] = [
  { speaker: 'everyone', file: 'everyone-boss-we-did-it', seconds: 1.49, words: 'WE DID IT!' },
]

export const bossLines: readonly Line[] = [
  ...bossRelief, ...bossSpotted, ...bossPlea, ...bossTaunt, ...bossRunesGrowing, ...bossHurt,
  ...bossRhonoaComing, ...bossRally, ...bossOnThree, ...bossCount, ...bossWeDidIt,
]

/** Every line, preloaded at launch. */
export const all: readonly Line[] = [...gems, ...praise, ...anotherOne, ...bossLines]
