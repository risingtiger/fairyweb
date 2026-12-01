// Port of FairyWings/Game/Pool/Picture.swift

// The picture a reading phrase describes, or a near miss of it (one part different): what every
// level shows for her to find once she has read the phrase. The file's two types with methods are
// their own modules: `SkySight` (`pool/skySight.ts`) and `Figure` (`pool/figure.ts`). The file's
// `extension ThingLook { func differences(from:) }` is `differences(look, other)` here.

import type * as Sentences from '../reading/sentences'
import type * as ThingLook from '../reading/thingLook'

/** The things pictures are made of (`one`, `two`): each painted in the sky-sights atlas when the
 *  art is there (`SkySightArt`), drawn from shapes until then. The Swift raw values are the case
 *  names, so each string is its raw value.
 *  - `box`: a wooden box (open at the top).
 *  - `glass`: an empty glass; `milk` is a glass of milk (its tint colours the drink: orange is juice).
 *  - `girl` … `daddy`: children and grown-ups, facing right (a second thing turns round to face the
 *    first, `SkySightsFigures.facesPartner`).
 *  - `book`: an open book full of words; `blankBook` is the same book with nothing written in it.
 *  - `goat` … `stone`: the end-of-first-grade phrases' things (2026-11-14). The boat, the kite and
 *    the cupcake's icing come in colours (white paint layers); the whale sprays on `splash`; a bee
 *    flies. */
export type Thing =
  | 'fox' | 'rabbit' | 'moon' | 'truck' | 'car' | 'flower' | 'owl' | 'cow' | 'elephant' | 'tiger' | 'doll'
  | 'box'
  | 'glass' | 'milk'
  | 'leaf' | 'bug' | 'bird' | 'nest' | 'branch'
  | 'frog' | 'duck' | 'pig' | 'sheep' | 'log' | 'tub'
  | 'dragon' | 'cat' | 'puppy' | 'dogs' | 'horse' | 'robin' | 'worms'
  | 'girl' | 'sister' | 'boy' | 'brother' | 'woman' | 'daddy'
  | 'food' | 'iceCream' | 'igloo' | 'water'
  | 'book' | 'blankBook'
  | 'goat' | 'boat' | 'snail' | 'kite' | 'popcorn' | 'pot' | 'shark' | 'starfish' | 'whale' | 'snowman' | 'bee'
  | 'king' | 'queen'
  | 'cupcake' | 'plate' | 'hay' | 'turtle' | 'stone'
  | 'rainbow' | 'castle' | 'carrot' | 'butterfly' | 'mushroom' | 'penguin' | 'iceberg' | 'crown' | 'pillow'
  | 'dolphin' | 'wave' | 'squirrel' | 'acorn' | 'zebra' | 'bridge' | 'campfire' | 'tent' | 'lantern'

/** Every `Thing`, in declaration order (Swift `CaseIterable`). */
export const allThings: readonly Thing[] = [
  'fox', 'rabbit', 'moon', 'truck', 'car', 'flower', 'owl', 'cow', 'elephant', 'tiger', 'doll',
  'box',
  'glass', 'milk',
  'leaf', 'bug', 'bird', 'nest', 'branch',
  'frog', 'duck', 'pig', 'sheep', 'log', 'tub',
  'dragon', 'cat', 'puppy', 'dogs', 'horse', 'robin', 'worms',
  'girl', 'sister', 'boy', 'brother', 'woman', 'daddy',
  'food', 'iceCream', 'igloo', 'water',
  'book', 'blankBook',
  'goat', 'boat', 'snail', 'kite', 'popcorn', 'pot', 'shark', 'starfish', 'whale', 'snowman', 'bee',
  'king', 'queen',
  'cupcake', 'plate', 'hay', 'turtle', 'stone',
  'rainbow', 'castle', 'carrot', 'butterfly', 'mushroom', 'penguin', 'iceberg', 'crown', 'pillow',
  'dolphin', 'wave', 'squirrel', 'acorn', 'zebra', 'bridge', 'campfire', 'tent', 'lantern',
]

/** How a `two`'s first thing stands to its second.
 *  - `and`: side by side, the first on the left.
 *  - `on`: the first stands on top of the second (a cow on a box, a bug on a leaf).
 *  - `with`: the second sits on top of the first (a branch with a nest).
 *  - `in`: the first sits in the second (a duck in a tub).
 *  - `at`: the first, on the left, looks up at the second, up on the right (a fox howls at the moon).
 *  - `to`: the first goes from the left towards the second on the right (a truck drives to a flower).
 *  - `over`: the first jumps over the second (a rabbit over the moon).
 *  - `around`: the first goes round the second, in front and back behind it (a car around a cat). */
export type Relation = 'and' | 'on' | 'with' | 'in' | 'at' | 'to' | 'over' | 'around'

/** What a picture's (first) thing is doing, like the meadow's toys: every thing can move.
 *  - `still`: just its idle bob. `hop`: bouncing up and down. `spin`: turning round and round.
 *  - `zoom`: dashing to and fro, with speed lines. `wiggle`: rocking from side to side.
 *  - `howl`: head up, singing to the sky ("aroo" rings). `jump`: a high leap (over its partner, if
 *    it has one). `drive`: rolling forward and back, bumping along.
 *  - `stomp`: lifting up and thumping down hard (a squash and a puff of dust).
 *  - `dance`: swaying and twirling. `sing`: music notes floating up.
 *  - `run`: running there and back, bobbing at every step.
 *  - `around`: round its partner, in front going right and behind coming back.
 *  - `bark`: little hops, "woof" rings at each one. `shiver`: shaking with cold.
 *  - `splash`: heaving up and down, throwing drops about. `look`: leaning forward to peer, again and
 *    again.
 *  Its frame-path functions (the Swift `extension Motion`) are in `pool/skySightsFigures.ts`. */
export type Motion =
  | 'still' | 'hop' | 'spin' | 'zoom' | 'wiggle' | 'howl' | 'jump' | 'drive' | 'stomp' | 'dance' | 'sing' | 'run'
  | 'around' | 'bark' | 'shiver' | 'splash' | 'look'

/** Every `Motion`, in declaration order (Swift `CaseIterable`). */
export const allMotions: readonly Motion[] = [
  'still', 'hop', 'spin', 'zoom', 'wiggle', 'howl', 'jump', 'drive', 'stomp', 'dance', 'sing', 'run',
  'around', 'bark', 'shiver', 'splash', 'look',
]

/** The toy's move as a picture motion (Swift `Motion.init(_ move: ThingMove)`). */
export function createMotion(move: Sentences.ThingMove): Motion {
  switch (move) {
    case 'still':
      return 'still'
    case 'hop':
      return 'hop'
    case 'spin':
      return 'spin'
    case 'zoom':
      return 'zoom'
  }
}

/** How many parts `look` differs from `other` in: shape, colour, size, move and each add-on (Swift
 *  `extension ThingLook { func differences(from:) }`, declared in Picture.swift). */
export function differences(look: ThingLook.ThingLook, other: ThingLook.ThingLook): number {
  let n = 0
  if (look.shape !== other.shape) n += 1
  if (look.color !== other.color) n += 1
  if (look.big !== other.big) n += 1
  if (look.move !== other.move) n += 1
  if (look.high !== other.high) n += 1
  if (look.sparkles !== other.sparkles) n += 1
  if (look.dots !== other.dots) n += 1
  if (look.hat !== other.hat) n += 1
  if (look.grin !== other.grin) n += 1
  if (look.tooth !== other.tooth) n += 1
  if (look.chick !== other.chick) n += 1
  if (look.dish !== other.dish) n += 1
  if (look.bench !== other.bench) n += 1
  return n
}
