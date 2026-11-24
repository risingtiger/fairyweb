// Port of FairyWings/Game/Config/AudioMix.swift
import * as SoundBank from '../../engine/audio/soundBank'

/**
 * Every sound effect the game plays, named exactly like the groups in `sounds/sounds.json`
 * (spec 12.2). The string is the manifest key.
 * - jump: a soft synth hop, rising: she jumps.
 * - land: a low soft thud: she lands (louder the harder). landStep: a grass footfall layered under `land`.
 * - step: soft walking footfalls on moss. run: quicker, firmer footfalls.
 * - attack: a cute bright wink-sparkle: the wand swing, and (softly, higher) a letter lighting up.
 * - star: a sparkly rising achievement chime: a word read, the party, the wings bursting out.
 * - wings: an angelic choir fanfare: the wings touch her.
 * - hurt: a tiny cute "uh!": she's knocked over. stomp: a round little pop: the wand bops a clue thing.
 * - toss: a soft rising shimmer whoosh: the toss, a catch, a swipe, the gap rescue.
 * - collect: a crystal twinkle: a letter's sound confirmed, the right thing caught.
 * - Level 4's dragon fights (docs/level4/DESIGN.md §7; all CC0 from Freesound, see CREDITS.md):
 *   zap (her wand's lightning), fizzle (too far), boom (the burst of light in the dragon);
 *   roar, inhale (before the fire), fire, flap (a wingbeat), dragonHurt (a yelp when hit);
 *   fall (a slide whistle down: anyone tumbling, the dragon knocked out), victory (the jingle);
 *   gem (caught), potion (filling), whoosh (the dragon zooming past), wind (the wrong thing's),
 *   magic (the new wand's shimmer), throw (a friend's throw);
 *   suspense (a swell: the next dragon is coming, flying in from far away).
 */
export type SoundName =
  | 'jump' | 'land' | 'landStep' | 'step' | 'run' | 'attack' | 'star' | 'wings' | 'hurt' | 'stomp' | 'toss'
  | 'collect' | 'zap' | 'fizzle' | 'boom' | 'roar' | 'inhale' | 'fire' | 'flap' | 'dragonHurt' | 'fall' | 'victory'
  | 'gem' | 'potion' | 'whoosh' | 'wind' | 'magic' | 'throw' | 'suspense'

/** Every sound name in declaration order (Swift `SoundName.allCases`). */
export const allSoundNames: readonly SoundName[] = [
  'jump', 'land', 'landStep', 'step', 'run', 'attack', 'star', 'wings', 'hurt', 'stomp', 'toss', 'collect',
  'zap', 'fizzle', 'boom', 'roar', 'inhale', 'fire', 'flap', 'dragonHurt', 'fall', 'victory',
  'gem', 'potion', 'whoosh', 'wind', 'magic', 'throw', 'suspense',
]

/**
 * One row of the spec 12.2 table: base volume (0…1), pitch jitter (fraction of the rate),
 * volume jitter (fraction of the gain) and how many of it may play at once.
 */
export type Level = {
  volume: number
  pitchJitter: number
  volumeJitter: number
  maxVoices: number
}

function level(volume: number, pitchJitter: number, volumeJitter: number, maxVoices: number): Level {
  return { volume, pitchJitter, volumeJitter, maxVoices }
}

/** Spec 12.2, every sound's default level. */
export const levels: ReadonlyMap<SoundName, Level> = new Map<SoundName, Level>([
  ['jump', level(0.20, 0.06, 0.10, 2)],
  ['land', level(0.90, 0.05, 0, 2)],
  ['landStep', level(0.32, 0.10, 0.30, 3)],
  ['step', level(0.25, 0.08, 0.25, 3)],
  ['run', level(0.30, 0.08, 0.25, 3)],
  ['attack', level(0.40, 0.06, 0.10, 3)],
  ['star', level(0.60, 0, 0, 1)],
  ['wings', level(0.80, 0, 0, 1)],
  ['hurt', level(0.50, 0.05, 0, 1)],
  ['stomp', level(0.55, 0.08, 0.10, 2)],
  ['toss', level(0.45, 0.05, 0, 2)],
  ['collect', level(0.35, 0.03, 0, 2)],
  ['zap', level(0.55, 0.05, 0.05, 2)],
  ['fizzle', level(0.4, 0.08, 0.1, 2)],
  ['boom', level(0.55, 0.05, 0, 2)],
  ['roar', level(0.5, 0.04, 0, 1)],
  ['inhale', level(0.5, 0.03, 0, 1)],
  ['fire', level(0.5, 0.04, 0, 1)],
  ['flap', level(0.4, 0.08, 0.15, 2)],
  ['dragonHurt', level(0.5, 0.06, 0, 1)],
  ['fall', level(0.4, 0.06, 0, 2)],
  ['victory', level(0.6, 0, 0, 1)],
  ['gem', level(0.45, 0.03, 0.05, 3)],
  ['potion', level(0.35, 0.08, 0.1, 2)],
  ['whoosh', level(0.5, 0.05, 0, 2)],
  ['wind', level(0.5, 0.04, 0, 1)],
  ['magic', level(0.5, 0, 0, 2)],
  ['throw', level(0.45, 0.08, 0.1, 2)],
  ['suspense', level(0.55, 0, 0, 1)],
])

/**
 * Where the sound files and their manifest live in the bundle (DECISIONS.md: the asset
 * folders sit at the bundle root).
 */
export const soundsFolder = 'sounds'
export const soundsManifest = 'sounds'

/**
 * The `SoundBank` table: each sound's takes from the manifest plus its level. A sound the
 * manifest lacks falls back to "<name>-1.wav". Load time.
 */
export function soundSpecs(manifest: ReadonlyMap<string, string[]>): Map<SoundName, SoundBank.SoundSpec> {
  const specs = new Map<SoundName, SoundBank.SoundSpec>()
  for (const name of allSoundNames) {
    const l = levels.get(name) ?? level(0.5, 0, 0, 1)
    const takes = manifest.get(name) ?? [`${name}-1.wav`]
    specs.set(name, SoundBank.soundSpec(takes, l.volume, l.pitchJitter, l.volumeJitter, l.maxVoices))
  }
  return specs
}

/**
 * The background music (spec 12.3). The bus level, the crossfade, the mute fade and the
 * ducking are the engine's `AudioMixer` / `MusicPlayer` tunables; they are restated here so
 * the mix reads in one place (and a test keeps them in step).
 */
export const Music = {
  /** `music/tracks.json`: each entry file, title, author, seconds (all CC0). */
  folder: 'music',
  manifest: 'tracks',
  /** The playlist in the manifest's order (spec 12.3 table); the last two are the dragon fights' own ("set": "dragons"; `Level.musicSet`). */
  files: [
    'sunflower-valley.mp3', 'minstrel-dance.mp3', 'rejoicing.mp3', 'treasure-hunter.mp3',
    'choco-birds-run.mp3', 'superhero.mp3', 'knights-challenge.mp3',
    'dragon-fight.mp3', 'dragon-fight-2.mp3',
  ] as readonly string[],
  /** The music bus level. */
  volume: 0.35,
  /** The next track starts this long before the current one ends; they crossfade over it, s. */
  crossfade: 2,
  /** Muting fades out over this long, then pauses, s. */
  muteFade: 0.25,
  /** While the elf speaks the music sinks to this fraction, over 0.3 s, back up over 0.8 s. */
  duck: 0.4,
  /** The shuffle seed. */
  seed: 0x5eed,
} as const

/** Who says a line (the file name's first word). Swift `AudioMix.Voice.Speaker`. */
export type Speaker = 'elf' | 'crystal'

/** One recorded line: who says it, its file name (no extension) and how long it lasts, seconds. Swift `AudioMix.Voice.Line`. */
export type Line = {
  speaker: Speaker
  file: string
  seconds: number
}

function line(speaker: Speaker, file: string, seconds: number): Line {
  return { speaker, file, seconds }
}

const helloCrystal = line('elf', 'elf-hello-crystal', 10.74)
const wingsStuck = line('elf', 'elf-wings-stuck', 7.76)
const wordsClue = line('elf', 'elf-words-clue', 2.85)
const allWords = line('elf', 'elf-all-words', 3.58)
const letsGo = line('elf', 'elf-lets-go', 1.41)
const foundWings = line('elf', 'elf-found-wings', 4.52)
const foundIt = line('elf', 'elf-found-it', 2.95)
const youDidIt = line('elf', 'elf-you-did-it', 6.92)
const wingsUpTree = line('elf', 'elf-wings-up-tree', 6.03)
const betterHurry = line('elf', 'elf-better-hurry', 1.88)
const crystalAccept = line('crystal', 'crystal-intro-accept', 2.77)
const crystalWings = line('crystal', 'crystal-wings-accept', 6.35)
const crystalScary = line('crystal', 'crystal-little-scary', 5.64)
const crystalKingdom = line('crystal', 'crystal-kingdom', 6.92)

/**
 * The voice-over (spec 12.4): the elf's lines and Crystal's own, mono files in `voice/` named
 * `<speaker>-<what's said>`, one at a time on the voice bus (never muted), each waiting at
 * most 30 s for its turn.
 */
export const Voice = {
  folder: 'voice',
  /** "Hi Crystal! My friend Twinkle…" (hello, at 0 s). */
  helloCrystal,
  /** "My wings are stuck up in that…" (hello, at 11.35 s). */
  wingsStuck,
  /** "The words give you a clue where…" (hello, at 19.7 s). */
  wordsClue,
  /** "You found all the words! They a…" (a second into the party). */
  allWords,
  /** "Let's go get the wings!" (as he sets off to lead her). */
  letsGo,
  /** "I can't believe you found your…" (entering wingsTalk). */
  foundWings,
  /** "Nice! You found it! Here's the ne…" (unused in the current build, kept loaded for a later level). */
  foundIt,
  /** "You did it Crystal! You got my…" (the finale, a second into the party once his wings are on). */
  youDidIt,
  /** "Ok Crystal! My wings are up the…" (Level 2, the tall tree: once they've walked in). */
  wingsUpTree,
  /** "We better hurry! Follow me!" (Level 3, the clouds: after Crystal's first line there). */
  betterHurry,
  /** Crystal agrees to help, after the elf's hello and before he tosses the sentence (reply). */
  crystalAccept,
  /** Crystal answers the elf once she has her wings, after "I can't believe you found your…" (wingsReply). */
  crystalWings,
  /** "It might be a little scary, Pip…": Crystal says yes to helping Pip find Twinkle (the finale). */
  crystalScary,
  /** "Look! Her kingdom! It's so beautiful…": Crystal, once they've landed on the clouds (Level 3). */
  crystalKingdom,
  /** Every line, preloaded at launch. */
  all: [
    helloCrystal, wingsStuck, wordsClue, allWords, letsGo, foundWings, foundIt, youDidIt,
    wingsUpTree, betterHurry, crystalAccept, crystalWings, crystalScary, crystalKingdom,
  ] as readonly Line[],
} as const
