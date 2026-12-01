// Level 5 (The Castle Gardens): spoken lines, character voice profiles for TTS fallback, and timing.
import type * as SpeechVoice from '../../engine/audio/speechVoice'
import type * as CastleTalk from '../clouds/castleTalk'

type Line = CastleTalk.Line
type Speaker = CastleTalk.Speaker

/** Voice profiles for Web Speech API synthesis until recorded MP3s are dropped in `voice/`. */
export const voiceProfiles: Readonly<Record<Speaker, SpeechVoice.SpeechVoiceProfile>> = {
  crystal: { pitch: 1.25, rate: 1.0, volume: 1.0, voiceHint: 'samantha' },
  twinkle: { pitch: 1.38, rate: 0.96, volume: 1.0, voiceHint: 'victoria' },
  pip: { pitch: 1.15, rate: 1.08, volume: 1.0, voiceHint: 'alex' },
  rhonoa: { pitch: 1.08, rate: 1.02, volume: 1.0, voiceHint: 'karen' },
  everyone: { pitch: 1.28, rate: 1.04, volume: 1.0, voiceHint: 'samantha' },
  dragon: { pitch: 0.72, rate: 0.9, volume: 1.0, voiceHint: 'daniel' },
}

// MARK: Opening (on the castle garden lawn, right after the Level 4 boss battle)

export const opening: readonly Line[] = [
  { speaker: 'twinkle', file: 'twinkle-garden-peaceful', seconds: 6.11,
    words: 'Whew! We made it back to the castle gardens. Look how peaceful it is now!' },
  { speaker: 'pip', file: 'pip-garden-dragon-moon', seconds: 3.79,
    words: 'That dragon is probably still flying all the way to the moon!' },
  { speaker: 'rhonoa', file: 'rhonoa-garden-hungry-carrots', seconds: 5.33,
    words: 'That battle with the boss dragon sure made me really hungry for carrots!' },
  { speaker: 'crystal', file: 'crystal-garden-got-you', seconds: 3.79,
    words: 'I got you, Rhonoa! Let\'s go find them for you!' },
  { speaker: 'twinkle', file: 'twinkle-garden-magic-carrots', seconds: 9.40,
    words: 'My royal garden is full of magic carrots! Some hide in the flowerbeds, and some even float up by the castle windows!' },
  { speaker: 'pip', file: 'pip-garden-read-words', seconds: 6.27,
    words: 'Walk, hop, or fly up to a glowing carrot patch and read the magic words to make them pop right out!' },
  { speaker: 'rhonoa', file: 'rhonoa-garden-crunchier', seconds: 6.84,
    words: 'The crunchier the better! Find as many as you can—I\'ll wait right here and save room!' },
]

// MARK: Mid-garden check-ins (triggered by harvest milestones)

export const firstHarvest: readonly Line[] = [
  { speaker: 'pip', file: 'pip-garden-first-carrot', seconds: 4.52,
    words: 'Whoa, look at those carrots sparkle! Keep going, Crystal!' },
  { speaker: 'rhonoa', file: 'rhonoa-garden-smell-them', seconds: 3.63,
    words: 'Ooh, I can smell them from here!' },
]

export const highPlatforms: readonly Line[] = [
  { speaker: 'twinkle', file: 'twinkle-garden-pink-rooftops', seconds: 5.88,
    words: 'Look up by the pink rooftops! The magic garden beds float right in the air!' },
  { speaker: 'crystal', file: 'crystal-garden-flying-fun', seconds: 4.83,
    words: 'Flying up here is so much fun! Let\'s see what else is hiding!' },
]

export const enoughCarrots: readonly Line[] = [
  { speaker: 'pip', file: 'pip-garden-basket-heavy', seconds: 6.19,
    words: 'Whoa, that basket is getting heavy! Rhonoa is going to love this!' },
  { speaker: 'twinkle', file: 'twinkle-garden-bring-back', seconds: 6.84,
    words: 'You can bring them back to Rhonoa anytime—or see if there are any more hidden up high!' },
]

export const goldenFound: readonly Line[] = [
  { speaker: 'crystal', file: 'crystal-garden-golden-carrot', seconds: 7.39,
    words: 'Ooh, a giant golden carrot! Rhonoa is going to flip!' },
]

export const allFound: readonly Line[] = [
  { speaker: 'pip', file: 'pip-garden-found-all', seconds: 4.44,
    words: 'You found every single one! You\'re the best carrot hunter in Fairyland!' },
]

// MARK: Finale (Unicorn Rainbow Thank-You Show)

export const finaleArrive: readonly Line[] = [
  { speaker: 'crystal', file: 'crystal-garden-brought-basket', seconds: 6.53,
    words: 'Look, Rhonoa! I brought you a whole basket of crunchy carrots!' },
  { speaker: 'rhonoa', file: 'rhonoa-garden-so-delicious', seconds: 4.83,
    words: 'Whoa! They look so delicious! Thank you, Crystal!' },
]

export const finaleThankYou: readonly Line[] = [
  { speaker: 'rhonoa', file: 'rhonoa-garden-magic-full', seconds: 9.25,
    words: 'Mmm! My tummy is full and my magic is back to a hundred percent! You\'re the best friend a unicorn could ask for!' },
  { speaker: 'twinkle', file: 'twinkle-garden-best-team', seconds: 3.16,
    words: 'We make the very best team.' },
  { speaker: 'pip', file: 'pip-garden-what-a-day', seconds: 3.87,
    words: 'Dragons defeated, tummy full… what a day!' },
]

export const finaleHooray: readonly Line[] = [
  { speaker: 'everyone', file: 'everyone-garden-hooray', seconds: 1.91,
    words: 'Hooray!' },
]

/** Every Level 5 voice line, preloaded at launch (and registered for TTS fallback). */
export const all: readonly Line[] = [
  ...opening, ...firstHarvest, ...highPlatforms, ...enoughCarrots, ...goldenFound, ...allFound,
  ...finaleArrive, ...finaleThankYou, ...finaleHooray,
]
