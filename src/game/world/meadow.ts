// Port of FairyWings/Game/World/Meadow.swift
// (Level data, ported in full. `makeStory` is Swift's StoryFactory case "reading".)
import * as Color from '../../engine/render/color'
import * as Assets from '../assets'
import * as CloudsArt from '../clouds/cloudsArt'
import * as SkySightArt from '../pool/skySightArt'
import * as ReadingQuest from '../quest/readingQuest'
import type * as Story from '../quest/story'
import * as MeadowArt from '../reading/meadowArt'
import * as AssetRef from './assetRef'
import * as Level from './level'

/** The meadow's story: the reading quest with the game's cast, its clue-thing art and the pictures. */
function makeStory(setup: Story.StorySetup): Story.Story {
  const cast: ReadingQuest.QuestCast = {
    player: setup.player, elf: setup.elf, star: setup.star, course: setup.course, wall: setup.wall,
    charms: setup.charms, exit: setup.exit, effects: setup.effects, party: setup.party, sound: setup.sound,
    voice: setup.voice,
  }
  const quest = ReadingQuest.create(cast, setup.phrase, MeadowArt.create(Assets.atlas(setup.assets, MeadowArt.atlas)),
    SkySightArt.load(setup.assets))
  return ReadingQuest.story(quest)
}

/**
 * The floating fairy meadow, level one (spec 2.2, 2.3, 2.5, 2.7). Built on first use (Swift's lazy
 * `static let`; every level is).
 */
export function meadow(): Level.Level {
  if (meadowMade === null) meadowMade = makeMeadow()
  return meadowMade
}

let meadowMade: Level.Level | null = null

function makeMeadow(): Level.Level {
  return Level.create({
    id: 'meadow',
    world: 'meadow',
    skyColor: Color.rgb(30, 148, 251),
    restY: -335,
    layers: [
      Level.createLayerDef({ image: 'sky', subdirectory: 'scenes/meadow', scale: 1080.0 / 724.0, top: -875,
        factorX: 0.04, factorY: 0.05 }),
      Level.createLayerDef({ image: 'hills', subdirectory: 'scenes/meadow', scale: 1.15, top: -705,
        factorX: 0.22, factorY: 0.20, saturation: 0.82, fog: Color.rgb(170, 205, 245), fogAmount: 0.26 }),
      Level.createLayerDef({ image: 'forest', subdirectory: 'scenes/meadow', scale: 1.61, top: -950,
        factorX: 0.50, factorY: 0.45, saturation: 0.88, fog: Color.rgb(170, 205, 245), fogAmount: 0.14,
        fadeTop: 110 }),
      // The grass line is row 366 of ground.png.
      Level.createLayerDef({ image: 'ground', subdirectory: 'scenes/meadow', scale: 1.474, top: -366 * 1.474,
        factorX: 1, factorY: 1, isGround: true }),
    ],
    course: {
      gaps: [
        Level.createCourseGap(1250, 1390, false),
        Level.createCourseGap(1950, 2110, false),
        Level.createCourseGap(2670, 3370, true),
        Level.createCourseGap(3930, 4080, false),
        Level.createCourseGap(4640, 4810, false),
        Level.createCourseGap(5370, 6110, true),
        Level.createCourseGap(6670, 6830, false),
        Level.createCourseGap(7390, 8150, true),
      ],
      seed: 0x6a95,
      fieldAhead: 800,
    },
    playerStart: { x: 0, y: 0 },
    playerFacing: 1,
    elfStart: { x: 650, y: 0 },
    elfFacing: -1,
    charms: [
      { style: 'purple', x: 270, y: -740 },
      { style: 'rainbow', x: 760, y: -750 },
    ],
    story: 'reading',
    makeStory,
    // Two screens and a bit past where she gets her wings; a quarter screen (of a 4:3 view)
    // either way.
    exit: Level.createExitDef({ ahead: 3200, surfaceY: -470, swing: 360, period: 7 }),
    // The painted toys and islands, and Level 3's puffy clouds for the gaps (stand-ins
    // without them).
    atlases: [
      AssetRef.optional(MeadowArt.atlas, MeadowArt.folder),
      AssetRef.optional(CloudsArt.things, CloudsArt.folder(CloudsArt.things)),
      // The reading pool's pictures (the toys are above).
      AssetRef.optional(SkySightArt.atlas, CloudsArt.folder(SkySightArt.atlas)),
      AssetRef.optional(SkySightArt.atlasExtra, CloudsArt.folder(SkySightArt.atlasExtra)),
    ],
  })
}
