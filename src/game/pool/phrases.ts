// Port of FairyWings/Game/Pool/Phrases.swift

// The pool: every reading phrase every level can use. Level 2's last stop ("Zip Up To The Top",
// `ClimbSentences.finals`) and the finale's "Yes"/"No" aren't in it: they belong where they are.
// (`Phrase` is its own module, `pool/phrase.ts`.) The tables are made when the module loads, from
// this package's own modules only (a phrase's id, which reads the sign's punctuation, is worked out
// when first read), and frozen: Swift handed out copies of these values, so nothing may change one.

import * as Sentences from '../reading/sentences'
import * as ThingColor from '../reading/thingColor'
import * as ThingLook from '../reading/thingLook'
import * as Figure from './figure'
import * as Phrase from './phrase'
import * as SkySight from './skySight'

// MARK: Building

/** A Level 1 toy: its near misses follow the meadow's rules (`Sentences.nearMisses`). */
function toy(difficulty: number, look: ThingLook.ThingLook, ...variants: string[]): Phrase.Phrase {
  const named = variants[0].split(' ').filter((w) => w !== '')
    .some((w) => w.toLowerCase() === ThingColor.word(look.color))
  const decoys = Sentences.nearMisses(look, named).map((l) => SkySight.toy(l))
  return Phrase.create(difficulty, SkySight.toy(look), decoys, variants, Sentences.describe(look))
}

function sight(
  difficulty: number, picture: SkySight.SkySight, decoys: SkySight.SkySight[], ...variants: string[]
): Phrase.Phrase {
  return Phrase.create(difficulty, picture, decoys, variants)
}

const f = Figure.create
const L = ThingLook.create

// MARK: Toys (Level 1's): built with `toy(difficulty, look, …variants)`, whose near misses follow the
// meadow's rules (`Sentences.nearMisses`) and whose hint is `Sentences.describe(look)`.

export const toys: readonly Phrase.Phrase[] = [
  toy(1, L('ball', 'pink', { big: true }), 'A Big Pink Ball', 'A Pink Ball That Is Big'),
  toy(2, L('box', 'red', { dots: true }), 'A Red Box With Dots', 'Dots On A Red Box'),
  toy(2, L('box', 'green', { move: 'spin' }), 'A Box That Spins', 'A Spinning Box'),
  toy(1, L('ball', 'blue', { hat: true }), 'A Ball With A Hat', 'A Hat On A Ball'),
  toy(3, L('star', 'yellow', { move: 'hop' }), 'I Am A Star That Hops', 'I Am A Hopping Star'),
  toy(2, L('box', 'yellow', { grin: true }), 'A Box With A Grin', 'A Grin On A Box'),
  toy(3, L('star', 'red', { move: 'spin' }), 'A Red Star That Spins', 'A Spinning Red Star'),
  toy(3, L('ball', 'green', { dots: true }), 'A Green Ball With Dots', 'Dots On A Green Ball'),
  toy(3, L('ball', 'orange', { high: true }), 'A Ball Up In The Sky', 'Up In The Sky Is A Ball'),
  toy(2, L('star', 'red', { big: true }), 'I Am A Big Red Star', 'I Am A Red Star That Is Big'),
  toy(2, L('box', 'purple', { big: true, hat: true }), 'A Big Box With A Hat', 'A Hat On A Big Box'),
  toy(2, L('star', 'pink', { hat: true }), 'A Pink Star With A Hat', 'A Hat On A Pink Star'),
  toy(2, L('ball', 'red', { grin: true }), 'A Red Ball With A Grin', 'A Grin On A Red Ball'),
  toy(4, L('box', 'pink', { sparkles: true }), 'A Pink Box That Sparkles', 'A Sparkling Pink Box'),
  toy(3, L('star', 'green', { grin: true }), 'A Green Star With A Grin', 'A Grin On A Green Star'),
  toy(3, L('box', 'red', { big: true, move: 'hop' }), 'A Big Red Box That Hops', 'The Big Red Box Hops'),
  toy(4, L('box', 'pink', { high: true, dots: true }), 'A Box In The Sky With Dots', 'A Box With Dots In The Sky'),
  toy(4, L('ball', 'blue', { dots: true, hat: true }), 'A Ball With Dots And A Hat', 'A Ball With A Hat And Dots'),
  toy(4, L('box', 'orange', { move: 'hop' }), 'A Box That Jumps Up And Down', 'The Box Jumps Up And Down'),
  toy(4, L('star', 'yellow', { move: 'spin', hat: true }),
    'A Star With A Hat That Spins', 'A Spinning Star With A Hat'),
  toy(5, L('ball', 'green', { big: true, move: 'hop' }),
    'A Big Ball That Hops Up And Down', 'The Big Ball Hops Up And Down'),
  toy(5, L('star', 'yellow', { high: true, sparkles: true }),
    'A Star In The Sky That Sparkles', 'A Sparkling Star In The Sky'),
  toy(5, L('star', 'pink', { high: true, grin: true }),
    'A Star With A Grin In The Sky', 'In The Sky Is A Star With A Grin'),
  toy(5, L('box', 'red', { hat: true, grin: true }),
    'A Red Box With A Hat And A Grin', 'A Red Box With A Grin And A Hat'),
  toy(3, L('fish', 'red', { dish: true }), 'A Red Fish In A Dish', 'A Dish With A Red Fish'),
  toy(3, L('moon', 'yellow', { hat: true }), 'A Moon With A Hat', 'A Hat On A Moon'),
  toy(4, L('fish', 'pink', { move: 'zoom' }), 'A Pink Fish That Can Zoom', 'The Pink Fish Can Zoom'),
  toy(5, L('moon', 'purple', { chick: true }), 'A Moon With A Chick On Top', 'A Chick On Top Of A Moon'),
  toy(4, L('ball', 'green', { tooth: true }), 'A Green Ball With A Tooth', 'A Tooth On A Green Ball'),
  toy(4, L('fish', 'orange', { sparkles: true }), 'A Fish That Shines', 'The Fish Shines'),
  toy(3, L('moon', 'yellow', { big: true, move: 'spin' }), 'A Big Moon That Spins', 'A Big Spinning Moon'),
  toy(3, L('box', 'red', { chick: true }), 'A Chick On A Red Box', 'A Red Box With A Chick'),
  toy(3, L('star', 'pink', { bench: true }), 'A Star On A Bench', 'A Bench With A Star'),
  toy(5, L('fish', 'blue', { hat: true, tooth: true }),
    'A Fish With A Tooth And A Hat', 'A Fish With A Hat And A Tooth'),
  toy(6, L('moon', 'orange', { move: 'zoom', high: true }),
    'A Moon In The Sky That Can Zoom', 'In The Sky A Moon Can Zoom'),
  toy(5, L('fish', 'green', { dots: true }), 'Look At The Fish With Spots', 'Look At The Spots On The Fish'),
  toy(3, L('fish', 'red', { move: 'hop' }), 'A Red Fish That Hops', 'The Red Fish Hops'),
  toy(3, L('box', 'blue', { big: true, chick: true }), 'A Big Box With A Chick', 'A Chick On A Big Box'),
  toy(3, L('moon', 'pink', { dots: true }), 'A Pink Moon With Dots', 'Dots On A Pink Moon'),
  toy(3, L('fish', 'orange', { bench: true }), 'A Fish On A Bench', 'A Bench With A Fish'),
  toy(3, L('star', 'yellow', { dish: true }), 'A Star In A Dish', 'A Dish With A Star'),
  toy(4, L('moon', 'green', { big: true, move: 'hop' }), 'A Big Green Moon That Hops', 'The Big Green Moon Hops'),
  toy(3, L('box', 'purple', { tooth: true }), 'A Box With A Tooth', 'A Tooth On A Box'),
  toy(3, L('ball', 'red', { bench: true }), 'A Red Ball On A Bench', 'A Bench With A Red Ball'),
  toy(5, L('fish', 'pink', { chick: true }), 'A Fish With A Chick On Top', 'A Chick On Top Of A Fish'),
  toy(3, L('star', 'green', { move: 'zoom' }), 'A Star That Can Zoom', 'The Star Can Zoom'),
  toy(3, L('moon', 'orange', { grin: true }), 'A Moon With A Grin', 'A Grin On A Moon'),
  toy(4, L('box', 'red', { big: true, high: true }), 'A Big Red Box In The Sky', 'In The Sky Is A Big Red Box'),
]

// MARK: Flowers, leaves and branches (Level 2's)

export const perches: readonly Phrase.Phrase[] = [
  sight(2, SkySight.one(f('flower', 'red')),
    [SkySight.one(f('flower', 'yellow')), SkySight.one(f('flower', 'blue'))],
    'A Red Flower', 'A Flower That Is Red'),
  sight(3, SkySight.one(f('flower', 'pink')),
    [SkySight.one(f('flower', 'blue')), SkySight.one(f('flower', 'purple'))],
    'Hop On The Pink Flower', 'Hop On The Flower That Is Pink'),
  sight(3, SkySight.one(f('flower', 'red')),
    [SkySight.one(f('flower', 'purple')), SkySight.one(f('flower', 'yellow'))],
    'Step On The Red Flower', 'Step On The Flower That Is Red'),
  sight(3, SkySight.one(f('flower', 'pink')),
    [SkySight.one(f('flower', 'blue')), SkySight.one(f('flower', 'yellow'))],
    'Land On A Pink Flower', 'Land On A Flower That Is Pink'),
  sight(1, SkySight.one(f('leaf', null, 'big')),
    [SkySight.one(f('leaf')), SkySight.one(f('flower', 'yellow', 'big'))],
    'A Big Leaf', 'A Leaf That Is Big'),
  sight(4, SkySight.one(f('leaf', 'red', 'big')),
    [SkySight.one(f('leaf', 'red')), SkySight.one(f('flower', 'red', 'big'))],
    'Jump To The Big Red Leaf', 'Jump To The Red Leaf That Is Big'),
  sight(4, SkySight.one(f('leaf', 'red', 'big')),
    [SkySight.one(f('leaf', 'red')), SkySight.one(f('leaf', 'yellow', 'big'))],
    'Rest On The Big Red Leaf', 'Rest On The Red Leaf That Is Big'),
  sight(5, SkySight.one(f('leaf', 'yellow', 'big')),
    [SkySight.one(f('leaf', 'yellow')), SkySight.one(f('flower', 'yellow', 'big'))],
    'Skip To The Big Yellow Leaf', 'Skip To The Yellow Leaf That Is Big'),
  sight(2, SkySight.two(f('leaf'), 'with', f('bug')),
    [SkySight.two(f('leaf'), 'with', f('bug'), 'still', false), SkySight.two(f('flower', 'red'), 'with', f('bug'))],
    'A Leaf With A Bug', 'A Bug On A Leaf'),
  sight(5, SkySight.two(f('leaf', 'yellow'), 'with', f('bug')),
    [SkySight.two(f('leaf', 'yellow'), 'with', f('bug'), 'still', false),
      SkySight.two(f('flower', 'yellow'), 'with', f('bug'))],
    'Spot A Bug On A Yellow Leaf', 'Spot A Yellow Leaf With A Bug'),
  sight(5, SkySight.two(f('leaf'), 'with', f('bug')),
    [SkySight.two(f('leaf'), 'with', f('bug'), 'still', false),
      SkySight.two(f('flower', 'yellow'), 'with', f('bug'))],
    'Dash To The Leaf With The Bug', 'Dash To The Bug On The Leaf'),
  sight(4, SkySight.two(f('leaf', 'red'), 'with', f('bug')),
    [SkySight.two(f('leaf', 'red'), 'with', f('bug'), 'still', false),
      SkySight.two(f('leaf', 'yellow'), 'with', f('bug'))],
    'A Fat Bug On A Red Leaf', 'A Red Leaf With A Fat Bug'),
  sight(3, SkySight.two(f('branch'), 'with', f('nest')),
    [SkySight.two(f('branch'), 'with', f('bird')), SkySight.two(f('branch'), 'with', f('nest'), 'still', false)],
    'A Branch With A Nest', 'A Nest On A Branch'),
  sight(4, SkySight.two(f('bird'), 'on', f('branch')),
    [SkySight.two(f('nest'), 'on', f('branch')), SkySight.two(f('owl'), 'on', f('branch'))],
    'Sit Next To The Bird', 'Sit By The Bird On The Branch'),
  sight(3, SkySight.two(f('nest'), 'on', f('branch')),
    [SkySight.two(f('bird'), 'on', f('branch')), SkySight.two(f('leaf'), 'on', f('branch'))],
    'Stop At The Nest', 'Stop At The Nest On The Branch'),
  sight(3, SkySight.two(f('bird'), 'on', f('branch'), 'sing'),
    [SkySight.two(f('bird'), 'on', f('branch')), SkySight.two(f('owl'), 'on', f('branch'), 'sing')],
    'The Bird Can Sing', 'Sing, Bird, Sing', 'Can The Bird Sing?'),
]

// MARK: Things on the clouds and on the dandypuffs (Levels 3 and 4)

const red = SkySight.red
const blue = SkySight.blue
const pink = SkySight.pink
const gold = SkySight.gold
const black = SkySight.black
const yellow = SkySight.yellow

export const sights: readonly Phrase.Phrase[] = [
  sight(3, SkySight.create({ kind: 'flowerAndBug' }, red),
    [SkySight.create({ kind: 'flowerAndBug' }, blue), SkySight.create({ kind: 'flowerAndBug' }, red, false)],
    'A Red Flower And A Bug', 'A Bug And A Red Flower'),
  sight(3, SkySight.create({ kind: 'dotOnLeaf' }, pink),
    [SkySight.create({ kind: 'dotOnHat' }, pink), SkySight.create({ kind: 'dotOnLeaf' }, blue)],
    'A Pink Dot On A Leaf', 'A Leaf With A Pink Dot'),
  sight(3, SkySight.create({ kind: 'owlInHat' }),
    [SkySight.create({ kind: 'owlInHat' }, null, false), SkySight.create({ kind: 'sheepInHat' })],
    'A Hat On An Owl', 'An Owl In A Hat'),
  sight(4, SkySight.create({ kind: 'shipAndSheep' }, gold),
    [SkySight.create({ kind: 'shipAndSheep' }, red), SkySight.create({ kind: 'shipAndBug' }, gold)],
    'A Gold Ship And A Sheep', 'A Sheep And A Gold Ship'),
  sight(5, SkySight.create({ kind: 'ladybug' }, black),
    [SkySight.create({ kind: 'ladybug' }, yellow), SkySight.create({ kind: 'ladybug' }, null)],
    'A Lady Bug With Black Dots', 'Black Dots On A Lady Bug'),
  sight(4, SkySight.create({ kind: 'flowerAndBug' }, blue),
    [SkySight.create({ kind: 'flowerAndBug' }, red), SkySight.create({ kind: 'flowerAndBug' }, blue, false)],
    'A Blue Flower And A Bug', 'A Bug And A Blue Flower'),
  sight(3, SkySight.create({ kind: 'dotOnHat' }, blue),
    [SkySight.create({ kind: 'dotOnHat' }, pink), SkySight.create({ kind: 'dotOnLeaf' }, blue)],
    'A Blue Dot On A Hat', 'A Hat With A Blue Dot'),
  sight(4, SkySight.create({ kind: 'owlInHat' }, null, false),
    [SkySight.create({ kind: 'owlInHat' }), SkySight.create({ kind: 'sheepInHat' })],
    'An Owl With No Hat', 'No Hat On The Owl'),
  sight(3, SkySight.create({ kind: 'shipAndBug' }, red),
    [SkySight.create({ kind: 'shipAndBug' }, gold), SkySight.create({ kind: 'shipAndSheep' }, red)],
    'A Red Ship And A Bug', 'A Bug And A Red Ship'),
  sight(6, SkySight.create({ kind: 'ladybug' }, yellow),
    [SkySight.create({ kind: 'ladybug' }, black), SkySight.create({ kind: 'ladybug' }, null)],
    'A Lady Bug With Yellow Dots', 'Yellow Dots On A Lady Bug'),
  sight(2, SkySight.create({ kind: 'seated', critter: 'frog', seat: 'log' }),
    [SkySight.create({ kind: 'seated', critter: 'frog', seat: 'log' }, null, false),
      SkySight.create({ kind: 'seated', critter: 'duck', seat: 'log' })],
    'A Frog On A Log', 'A Log With A Frog'),
  sight(2, SkySight.create({ kind: 'seated', critter: 'duck', seat: 'tub' }),
    [SkySight.create({ kind: 'seated', critter: 'duck', seat: 'tub' }, null, false),
      SkySight.create({ kind: 'seated', critter: 'duck', seat: 'log' })],
    'A Duck In A Tub', 'A Tub With A Duck'),
  sight(2, SkySight.create({ kind: 'seated', critter: 'fox', seat: 'box' }),
    [SkySight.create({ kind: 'seated', critter: 'fox', seat: 'box' }, null, false),
      SkySight.create({ kind: 'seated', critter: 'fox', seat: 'tub' })],
    'A Fox In A Box', 'A Box With A Fox'),
  sight(2, SkySight.create({ kind: 'pigInHat' }),
    [SkySight.create({ kind: 'pigInHat' }, null, false), SkySight.create({ kind: 'sheepInHat' })],
    'A Pig With A Hat', 'A Hat On A Pig'),
  sight(2, SkySight.create({ kind: 'seated', critter: 'fox', seat: 'log' }),
    [SkySight.create({ kind: 'seated', critter: 'frog', seat: 'log' }),
      SkySight.create({ kind: 'seated', critter: 'fox', seat: 'box' })],
    'A Fox On A Log', 'A Log With A Fox'),
  sight(2, SkySight.create({ kind: 'seated', critter: 'frog', seat: 'tub' }),
    [SkySight.create({ kind: 'seated', critter: 'frog', seat: 'tub' }, null, false),
      SkySight.create({ kind: 'seated', critter: 'duck', seat: 'tub' })],
    'A Frog In A Tub', 'A Tub With A Frog'),
  sight(3, SkySight.create({ kind: 'dotOnHat' }, pink),
    [SkySight.create({ kind: 'dotOnHat' }, blue), SkySight.create({ kind: 'dotOnLeaf' }, pink)],
    'A Pink Dot On A Hat', 'A Hat With A Pink Dot'),
  sight(2, SkySight.create({ kind: 'seated', critter: 'duck', seat: 'log' }),
    [SkySight.create({ kind: 'seated', critter: 'duck', seat: 'log' }, null, false),
      SkySight.create({ kind: 'seated', critter: 'frog', seat: 'log' })],
    'A Duck On A Log', 'A Log With A Duck'),
  sight(3, SkySight.create({ kind: 'shipAndBug' }, gold),
    [SkySight.create({ kind: 'shipAndBug' }, red), SkySight.create({ kind: 'shipAndSheep' }, gold)],
    'A Gold Ship And A Bug', 'A Bug And A Gold Ship'),
  sight(3, SkySight.create({ kind: 'sheepInHat' }),
    [SkySight.create({ kind: 'owlInHat' }), SkySight.create({ kind: 'pigInHat' })],
    'A Sheep In A Hat', 'A Hat On A Sheep'),
  sight(5, SkySight.create({ kind: 'flowerAndBug' }, red, false),
    [SkySight.create({ kind: 'flowerAndBug' }, red), SkySight.create({ kind: 'flowerAndBug' }, blue, false)],
    'A Red Flower With No Bug', 'No Bug On The Red Flower'),
]

// MARK: New (2026-11-01)

export const newOnes: readonly Phrase.Phrase[] = [
  sight(5, SkySight.two(f('fox'), 'at', f('moon'), 'howl'),
    [SkySight.two(f('fox'), 'at', f('moon')), SkySight.two(f('rabbit'), 'at', f('moon'), 'howl')],
    'A Fox Howls At The Moon', 'At The Moon A Fox Howls', 'The Fox Howls At The Moon'),
  sight(6, SkySight.two(f('rabbit'), 'over', f('moon'), 'jump'),
    [SkySight.two(f('rabbit'), 'over', f('moon')), SkySight.two(f('fox'), 'over', f('moon'), 'jump')],
    'The Rabbit Jumps Over The Moon', 'Over The Moon Jumps The Rabbit'),
  sight(8, SkySight.two(f('truck', 'purple'), 'to', f('flower', 'red'), 'drive'),
    [SkySight.two(f('truck', 'blue'), 'to', f('flower', 'red'), 'drive'),
      SkySight.two(f('car', 'purple'), 'to', f('flower', 'red'), 'drive')],
    'A Purple Truck Drives To The Flower', 'To The Flower Drives A Purple Truck',
    'The Purple Truck Drives To A Flower'),
  sight(6, SkySight.two(f('flower', 'pink'), 'to', f('owl'), 'spin'),
    [SkySight.two(f('flower', 'red'), 'to', f('owl'), 'spin'),
      SkySight.two(f('flower', 'pink'), 'to', f('fox'), 'spin')],
    'A Pink Flower Spins To The Owl', 'To The Owl Spins A Pink Flower'),
  sight(5, SkySight.two(f('car', 'blue'), 'to', f('moon'), 'zoom'),
    [SkySight.two(f('car', 'red'), 'to', f('moon'), 'zoom'),
      SkySight.two(f('truck', 'blue'), 'to', f('moon'), 'zoom')],
    'A Blue Car Zooms To The Moon', 'To The Moon Zooms A Blue Car'),
  sight(2, SkySight.one(f('milk')),
    [SkySight.one(f('glass')), SkySight.one(f('milk', 'orange'))],
    'A Glass Of Milk', 'Milk In A Glass'),
  sight(1, SkySight.two(f('cow'), 'on', f('box')),
    [SkySight.two(f('cow'), 'on', f('box'), 'still', false), SkySight.two(f('cow'), 'and', f('box'))],
    'A Cow On A Box', 'A Box With A Cow'),
  sight(7, SkySight.two(f('elephant'), 'on', f('box'), 'stomp'),
    [SkySight.two(f('elephant'), 'on', f('box')), SkySight.two(f('cow'), 'on', f('box'), 'stomp')],
    'The Elephant Stomps On A Box', 'On A Box The Elephant Stomps'),
  sight(7, SkySight.two(f('tiger', null, 'big'), 'and', f('tiger', null, 'small')),
    [SkySight.two(f('tiger', null, 'big'), 'and', f('tiger', null, 'small'), 'still', false),
      SkySight.two(f('tiger', null, 'big'), 'and', f('fox', null, 'small'))],
    'The Mama Tiger And A Baby Tiger', 'A Baby Tiger And The Mama Tiger'),
  sight(7, SkySight.two(f('doll'), 'on', f('box'), 'dance'),
    [SkySight.two(f('doll'), 'on', f('box')), SkySight.two(f('doll'), 'on', f('box'), 'dance', false)],
    'The Dancing Doll On Top The Box', 'The Doll Dances On Top Of The Box', 'On Top Of The Box Is A Dancing Doll'),
]

// MARK: Newer (2026-11-03)

export const newerOnes: readonly Phrase.Phrase[] = [
  sight(6, SkySight.two(f('dragon'), 'in', f('tub'), 'hop'),
    [SkySight.two(f('dragon'), 'in', f('tub')), SkySight.two(f('duck'), 'in', f('tub'), 'hop')],
    'A Bouncy Dragon In The Bath', 'In The Bath Is A Bouncy Dragon'),
  sight(6, SkySight.two(f('car'), 'around', f('cat'), 'around'),
    [SkySight.two(f('car'), 'around', f('puppy'), 'around'), SkySight.two(f('truck'), 'around', f('cat'), 'around')],
    'The Car Went Around The Silly Cat', 'Around The Silly Cat Went The Car'),
  sight(5, SkySight.two(f('girl'), 'to', f('sister'), 'run'),
    [SkySight.two(f('girl'), 'to', f('sister')), SkySight.two(f('girl'), 'to', f('brother'), 'run')],
    'A Girl Runs To Her Big Sister', 'To Her Big Sister Runs A Girl'),
  sight(5, SkySight.two(f('boy'), 'to', f('horse'), 'zoom'),
    [SkySight.two(f('boy'), 'to', f('horse')), SkySight.two(f('boy'), 'to', f('cow'), 'zoom')],
    'A Boy Dashes To His Horse', 'To His Horse Dashes A Boy'),
  sight(6, SkySight.two(f('woman'), 'and', f('food'), 'wiggle'),
    [SkySight.two(f('woman'), 'and', f('food'), 'wiggle', false),
      SkySight.two(f('girl'), 'and', f('food'), 'wiggle')],
    'The Woman Makes Yummy Food', 'The Woman Makes Food That Is Yummy'),
  sight(4, SkySight.two(f('dogs'), 'and', f('car'), 'bark'),
    [SkySight.two(f('dogs'), 'and', f('car', 'blue'), 'bark'), SkySight.two(f('dogs'), 'and', f('truck'), 'bark')],
    'Dogs Bark At The Red Car', 'At The Red Car Dogs Bark'),
  sight(6, SkySight.one(f('iceCream'), 'wiggle'),
    [SkySight.one(f('food'), 'wiggle'), SkySight.one(f('milk'), 'wiggle')],
    'Ice Cream Is Soooo Yummy', 'Soooo Yummy Is Ice Cream'),
  sight(7, SkySight.two(f('puppy'), 'and', f('igloo'), 'shiver'),
    [SkySight.two(f('puppy'), 'and', f('igloo')), SkySight.two(f('puppy'), 'and', f('igloo'), 'shiver', false)],
    'Frozen Igloo With A Cold Puppy', 'A Cold Puppy With A Frozen Igloo'),
  sight(7, SkySight.two(f('water'), 'on', f('puppy'), 'splash'),
    [SkySight.two(f('water'), 'on', f('cat'), 'splash'), SkySight.two(f('water'), 'on', f('puppy'), 'splash', false)],
    'Water Splashes The Happy Puppy', 'The Happy Puppy Is Splashed By Water'),
  sight(5, SkySight.one(f('book')),
    [SkySight.one(f('blankBook')), SkySight.one(f('box'))],
    'An Old Book With Lots Of Words', 'Lots Of Words In An Old Book'),
  sight(6, SkySight.two(f('robin'), 'and', f('worms'), 'look'),
    [SkySight.two(f('bird'), 'and', f('worms'), 'look'), SkySight.two(f('robin'), 'and', f('bug'), 'look')],
    'Red Robin Looks For Tasty Worms', 'For Tasty Worms Red Robin Looks'),
  sight(5, SkySight.two(f('brother'), 'and', f('daddy'), 'wiggle'),
    [SkySight.two(f('boy'), 'and', f('daddy'), 'wiggle'), SkySight.two(f('brother'), 'and', f('woman'), 'wiggle')],
    'Big Brother Helps His Daddy', 'His Daddy Is Helped By Big Brother'),
]

// MARK: Newest (2026-11-14): end of first grade, start of second

/** Each one built round the phonics of the end of first grade: vowel teams (oa, ai, ay, ee, igh,
 *  long ow), the magic e (kite, waves, whale, cupcake, plate, stone), r-controlled vowels (ar, or,
 *  ir, ur), digraphs (sh, wh, qu, ng) and blends, with -s and -es endings. */
export const newestOnes: readonly Phrase.Phrase[] = [
  sight(3, SkySight.two(f('goat'), 'in', f('boat', 'red'), 'wiggle'),
    [SkySight.two(f('goat'), 'in', f('boat', 'blue'), 'wiggle'),
      SkySight.two(f('sheep'), 'in', f('boat', 'red'), 'wiggle')],
    'A Goat In A Red Boat', 'A Red Boat With A Goat'),
  sight(4, SkySight.two(f('snail'), 'on', f('leaf')),
    [SkySight.two(f('snail'), 'on', f('leaf'), 'zoom'), SkySight.two(f('bug'), 'on', f('leaf'))],
    'A Slow Snail On A Leaf', 'On A Leaf Is A Slow Snail'),
  sight(5, SkySight.one(f('kite', 'red'), 'wiggle'),
    [SkySight.one(f('kite', 'blue'), 'wiggle'), SkySight.one(f('boat', 'red'), 'wiggle')],
    'A Red Kite Up High In The Sky', 'Up High In The Sky Is A Red Kite'),
  sight(4, SkySight.two(f('popcorn'), 'in', f('pot'), 'hop'),
    [SkySight.two(f('popcorn'), 'in', f('pot')), SkySight.two(f('popcorn'), 'in', f('tub'), 'hop')],
    'Popcorn Pops In A Pot', 'In A Pot Popcorn Pops'),
  sight(6, SkySight.two(f('shark'), 'to', f('starfish'), 'zoom'),
    [SkySight.two(f('shark'), 'to', f('starfish')), SkySight.two(f('whale'), 'to', f('starfish'), 'zoom')],
    'The Shark Swims To The Starfish', 'To The Starfish Swims The Shark'),
  sight(7, SkySight.two(f('snowman'), 'and', f('igloo'), 'wiggle'),
    [SkySight.two(f('snowman'), 'and', f('igloo'), 'wiggle', false),
      SkySight.two(f('puppy'), 'and', f('igloo'), 'wiggle')],
    'The Snowman Waves Next To The Igloo', 'Next To The Igloo The Snowman Waves'),
  sight(6, SkySight.two(f('bee'), 'around', f('flower', 'pink'), 'around'),
    [SkySight.two(f('bee'), 'around', f('flower', 'red'), 'around'),
      SkySight.two(f('bug'), 'around', f('flower', 'pink'), 'around')],
    'A Bee Buzzes Around The Pink Flower', 'Around The Pink Flower A Bee Buzzes'),
  sight(5, SkySight.two(f('king'), 'to', f('queen'), 'sing'),
    [SkySight.two(f('king'), 'to', f('queen')), SkySight.two(f('frog'), 'to', f('queen'), 'sing')],
    'The King Sings To The Queen', 'To The Queen The King Sings'),
  sight(5, SkySight.one(f('whale'), 'splash'),
    [SkySight.one(f('whale')), SkySight.one(f('shark'), 'splash')],
    'The Whale Sprays Water', 'Water Sprays From The Whale'),
  sight(4, SkySight.two(f('cupcake', 'pink'), 'on', f('plate')),
    [SkySight.two(f('cupcake', 'blue'), 'on', f('plate')), SkySight.two(f('cupcake', 'pink'), 'on', f('box'))],
    'A Pink Cupcake On A Plate', 'A Plate With A Pink Cupcake'),
  sight(4, SkySight.two(f('sheep'), 'in', f('hay'), 'hop'),
    [SkySight.two(f('sheep'), 'in', f('hay')), SkySight.two(f('pig'), 'in', f('hay'), 'hop')],
    'A Sheep Plays In The Hay', 'In The Hay A Sheep Plays'),
  sight(6, SkySight.two(f('turtle'), 'on', f('stone'), 'spin'),
    [SkySight.two(f('turtle'), 'on', f('stone')), SkySight.two(f('frog'), 'on', f('stone'), 'spin')],
    'A Turtle Twirls On A Stone', 'On A Stone A Turtle Twirls'),
]

// MARK: Beginning of second grade

export const secondGradeOnes: readonly Phrase.Phrase[] = [
  sight(6, SkySight.two(f('rainbow'), 'over', f('castle')),
    [SkySight.two(f('rainbow'), 'over', f('igloo')), SkySight.two(f('moon'), 'over', f('castle'))],
    'A Bright Rainbow Over A Castle', 'Over A Castle Is A Bright Rainbow'),
  sight(6, SkySight.two(f('rabbit'), 'and', f('carrot'), 'hop'),
    [SkySight.two(f('rabbit'), 'and', f('carrot')), SkySight.two(f('fox'), 'and', f('carrot'), 'hop')],
    'A Rabbit Eats A Crunchy Carrot', 'A Crunchy Carrot For A Rabbit'),
  sight(7, SkySight.two(f('butterfly', 'purple'), 'on', f('mushroom')),
    [SkySight.two(f('butterfly', 'blue'), 'on', f('mushroom')),
      SkySight.two(f('butterfly', 'purple'), 'on', f('leaf'))],
    'A Purple Butterfly On A Mushroom', 'On A Mushroom Rests A Purple Butterfly'),
  sight(7, SkySight.two(f('penguin'), 'on', f('iceberg'), 'wiggle'),
    [SkySight.two(f('penguin'), 'on', f('iceberg')), SkySight.two(f('duck'), 'on', f('iceberg'), 'wiggle')],
    'A Happy Penguin On An Iceberg', 'On An Iceberg Stands A Happy Penguin'),
  sight(6, SkySight.two(f('crown'), 'on', f('pillow', 'red')),
    [SkySight.two(f('crown'), 'on', f('pillow', 'blue')), SkySight.two(f('book'), 'on', f('pillow', 'red'))],
    'A Shiny Crown On A Red Pillow', 'On A Red Pillow Rests A Shiny Crown'),
  sight(7, SkySight.two(f('dolphin'), 'over', f('wave'), 'jump'),
    [SkySight.two(f('dolphin'), 'over', f('wave')), SkySight.two(f('shark'), 'over', f('wave'), 'jump')],
    'A Clever Dolphin Leaps Over A Wave', 'Over A Wave Leaps A Clever Dolphin'),
  sight(7, SkySight.two(f('squirrel'), 'with', f('acorn'), 'wiggle'),
    [SkySight.two(f('squirrel'), 'with', f('acorn')), SkySight.two(f('rabbit'), 'with', f('acorn'), 'wiggle')],
    'A Fluffy Squirrel Holds An Acorn', 'An Acorn With A Fluffy Squirrel'),
  sight(8, SkySight.two(f('zebra'), 'on', f('bridge'), 'run'),
    [SkySight.two(f('zebra'), 'on', f('bridge')), SkySight.two(f('horse'), 'on', f('bridge'), 'run')],
    'A Striped Zebra Trots Across A Bridge', 'Across A Bridge Trots A Striped Zebra'),
  sight(8, SkySight.two(f('campfire'), 'and', f('tent'), 'wiggle'),
    [SkySight.two(f('campfire'), 'and', f('tent')), SkySight.two(f('lantern'), 'and', f('tent'), 'wiggle')],
    'A Cozy Campfire Glows Near A Tent', 'Near A Tent Glows A Cozy Campfire'),
  sight(8, SkySight.two(f('lantern'), 'on', f('branch'), 'wiggle'),
    [SkySight.two(f('lantern'), 'on', f('branch')), SkySight.two(f('bird'), 'on', f('branch'), 'wiggle')],
    'A Glowing Lantern Hangs From A Branch', 'From A Branch Hangs A Glowing Lantern'),
]

/** Every phrase, in this order. */
export const all: readonly Phrase.Phrase[] = deepFreeze([
  ...toys, ...perches, ...sights, ...newOnes, ...newerOnes, ...newestOnes, ...secondGradeOnes,
])

/** The phrases by id (the first of two with one id: Swift's `uniquingKeysWith: { a, _ in a }`),
 *  made on first use. */
let byId: ReadonlyMap<string, Phrase.Phrase> | null = null

/** The phrase with this id, or null (the first of two with one id). */
export function phrase(id: string): Phrase.Phrase | null {
  byId ??= indexById(all)
  return byId.get(id) ?? null
}

/** `value` and everything in it frozen (data properties only: a phrase's `id` is worked out on
 *  first read). The tables share their records (a decoy may be another phrase's picture). */
function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value
  Object.freeze(value)
  for (const d of Object.values(Object.getOwnPropertyDescriptors(value))) {
    if ('value' in d) deepFreeze(d.value)
  }
  return value
}

function indexById(phrases: readonly Phrase.Phrase[]): Map<string, Phrase.Phrase> {
  const out = new Map<string, Phrase.Phrase>()
  for (const p of phrases) {
    if (!out.has(p.id)) out.set(p.id, p)
  }
  return out
}
