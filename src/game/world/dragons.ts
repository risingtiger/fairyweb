// Port of FairyWings/Game/World/Dragons.swift
// (Level data, ported in full. `makeStory` is Swift's StoryFactory cases "dragons" and "dragonBoss".)
import * as Color from '../../engine/render/color'
import * as BattleArt from '../battle/battleArt'
import * as DragonStory from '../battle/dragonStory'
import * as CastleArt from '../clouds/castleArt'
import * as CloudsArt from '../clouds/cloudsArt'
import * as SkySightArt from '../pool/skySightArt'
import * as WingStyle from '../prizes/wingStyle'
import * as AssetRef from './assetRef'
import * as Level from './level'

/**
 * The dragon fights, the rest of level four (docs/level4/DESIGN.md): it opens from white
 * (the castle's charge fades out to it) high in a sunny sky over fairyland, the dragon on the
 * right, Crystal, Pip and Twinkle on the left. They take turns at it; Crystal's wand zaps
 * count, three knock it out. Then gems fill her potion, the potion gives her a reading
 * challenge, she flies to the thing it describes and gets a new wand, and the next dragon
 * flies in, six times over. The story is `DragonStory`. Built on first use (Swift's lazy
 * `static let`; every level is).
 */
export function dragons(): Level.Level {
  if (dragonsMade === null) dragonsMade = makeDragons()
  return dragonsMade
}

let dragonsMade: Level.Level | null = null

function makeDragons(): Level.Level {
  return Level.create({
    id: 'dragons',
    world: 'dragons',
    skyColor: Color.rgb(206, 224, 250),
    restY: 0,
    layers: [],
    playerStart: { x: -700, y: 200 },
    playerFacing: 1,
    elfStart: { x: -900, y: 400 },
    elfFacing: 1,
    story: 'dragons',
    makeStory: (setup) => DragonStory.story(DragonStory.create(setup)),
    // There's no door: the story fades out to white at the end.
    exit: Level.createExitDef({ swing: 0, period: 1 }),
    startWings: [WingStyle.purple.id, WingStyle.rainbow.id],
    worldCeiling: -100_000,
    // Exciting but friendly fight music (the "dragons" tracks).
    musicSet: 'dragons',
    hasElf: false,
    textures: BattleArt.textures(),
    // The castle's Twinkle, her wings and Pip's hover loop (not its dragon: the fight frames
    // replace it here).
    sheets: [
      AssetRef.create(CloudsArt.emerald, CloudsArt.folder(CloudsArt.emerald)),
      ...[CastleArt.twinkle, CastleArt.twinkleWings, CastleArt.pipHover]
        .map((name: string) => AssetRef.optional(name, CastleArt.folder(name))),
      ...BattleArt.sheets(),
    ],
    atlases: [
      AssetRef.create(CloudsArt.things, CloudsArt.folder(CloudsArt.things)),
      ...SkySightArt.pictureAtlases,
      ...BattleArt.atlases(),
    ],
  })
}

/**
 * The grown-ups' shortcut to the end of the dragon fights: straight to the final dragon, with
 * every wand hers. In play it carries straight on from the sixth dragon (`BossScene`). Built on
 * first use.
 */
export function dragonBoss(): Level.Level {
  if (dragonBossMade === null) {
    dragonBossMade = {
      ...dragons(),
      id: 'dragonBoss',
      story: 'dragonBoss',
      makeStory: (setup) => DragonStory.story(DragonStory.create(setup, true)),
    }
  }
  return dragonBossMade
}

let dragonBossMade: Level.Level | null = null
