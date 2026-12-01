// Level 5: The Castle Gardens (world data and story factory).
import { closed } from '../../engine/core/closedRange'
import * as Color from '../../engine/render/color'
import * as BattleArt from '../battle/battleArt'
import * as CastleArt from '../clouds/castleArt'
import * as CloudsArt from '../clouds/cloudsArt'
import * as GardenArt from '../garden/gardenArt'
import * as GardenCourse from '../garden/gardenCourse'
import * as GardenStory from '../garden/gardenStory'
import * as SkySightArt from '../pool/skySightArt'
import * as FlightAbility from '../prizes/flightAbility'
import * as WingStyle from '../prizes/wingStyle'
import * as AssetRef from './assetRef'
import * as Level from './level'

/** Generous rainbow-wing flight over the Castle Gardens (unlimited duration & climb up to the high window ledges). */
export const flightAbilityGarden: FlightAbility.FlightAbility = FlightAbility.create(-960, null, null)

/**
 * Level 5: The Castle Gardens. Opens from Level 4's whiteout on the sunlit castle garden lawn
 * with Twinkle, Pip, Crystal, and Rhonoa. Crystal walks, hops, and flies across floating garden
 * ledges to find glowing carrot patches, reading randomly selected phrases from the full pool to
 * harvest crunchy and golden carrots for Rhonoa, culminating in the Unicorn Rainbow Thank-You Show.
 */
export function garden(): Level.Level {
  if (gardenMade === null) gardenMade = makeGarden()
  return gardenMade
}

let gardenMade: Level.Level | null = null

function makeGarden(): Level.Level {
  return Level.create({
    id: 'garden',
    world: 'garden',
    // Matches the top of `garden-sky.png` so flying up blends seamlessly into the sky.
    skyColor: Color.rgb(120, 172, 240),
    restY: -335,
    // 5 GPU-tiled parallax layers (`ParallaxBackground`, repeating seamlessly in U with gentle depth).
    layers: [
      Level.createLayerDef({
        image: GardenArt.sky, subdirectory: GardenArt.sceneFolder,
        scale: 1080 / 724, top: -875, factorX: 0.02, factorY: 0.03, fadeTop: 100,
      }),
      Level.createLayerDef({
        image: GardenArt.spires, subdirectory: GardenArt.sceneFolder,
        scale: 1.48, top: -860, factorX: 0.07, factorY: 0.06,
        saturation: 0.86, fog: Color.rgb(218, 224, 248), fogAmount: 0.22,
      }),
      Level.createLayerDef({
        image: GardenArt.castle, subdirectory: GardenArt.sceneFolder,
        scale: 1.56, top: -975, factorX: 0.16, factorY: 0.14,
        saturation: 0.94, fog: Color.rgb(240, 232, 248), fogAmount: 0.08,
      }),
      Level.createLayerDef({
        image: GardenArt.hedges, subdirectory: GardenArt.sceneFolder,
        scale: 1.38, top: -885, factorX: 0.34, factorY: 0.26,
      }),
      // Sunlit cobblestone garden path & flower lawn: row 405 is the middle of the path → y = 0.
      Level.createLayerDef({
        image: GardenArt.ground, subdirectory: GardenArt.sceneFolder,
        scale: 1.474, top: -405 * 1.474, factorX: 1, factorY: 1, isGround: true,
      }),
    ],
    playerStart: { x: GardenStory.Tuning.crystalX, y: 0 },
    playerFacing: 1,
    elfStart: { x: GardenStory.Tuning.pipX, y: 0 },
    elfFacing: 1,
    story: 'garden',
    makeStory: (setup) => GardenStory.story(GardenStory.create(setup)),
    exit: Level.createExitDef({ swing: 0, period: 1 }),
    startWings: [WingStyle.purple.id, WingStyle.rainbow.id],
    flight: flightAbilityGarden,
    worldCeiling: -1020,
    cameraTopLimit: -780,
    playfield: closed(GardenCourse.Tuning.leftWall, GardenCourse.Tuning.rightWall),
    hasElf: true,
    sheets: [
      AssetRef.optional(CloudsArt.emerald, CloudsArt.folder(CloudsArt.emerald)),
      AssetRef.optional(CastleArt.twinkle, CastleArt.folder(CastleArt.twinkle)),
      AssetRef.optional(CastleArt.twinkleWings, CastleArt.folder(CastleArt.twinkleWings)),
      AssetRef.optional(BattleArt.rhonoa, BattleArt.folder(BattleArt.rhonoa)),
      AssetRef.optional(GardenArt.rhonoaEat, GardenArt.rhonoaEatFolder),
    ],
    atlases: [
      ...GardenArt.atlases(),
      ...SkySightArt.pictureAtlases,
    ],
  })
}
