// Port of FairyWings/Game/World/Clouds.swift
// (Level data, ported in full. `makeStory` is Swift's StoryFactory cases "clouds" and "castle".)
import * as ClosedRange from '../../engine/core/closedRange'
import * as Color from '../../engine/render/color'
import * as TreeArt from '../climb/treeArt'
import * as CastleArt from '../clouds/castleArt'
import * as CloudsArt from '../clouds/cloudsArt'
import * as CloudsStory from '../clouds/cloudsStory'
import * as SkyDepth from '../clouds/skyDepth'
import * as SkySightArt from '../pool/skySightArt'
import * as FlightAbility from '../prizes/flightAbility'
import * as WingStyle from '../prizes/wingStyle'
import * as AssetRef from './assetRef'
import * as Level from './level'

/**
 * The clouds (DESIGN §3): short flights, 2 s each, rising at most 420 above the cloud she took
 * off from (the world has no ceiling of its own). Swift `extension FlightAbility { static let
 * clouds }`, declared in Clouds.swift: exported here as `flightAbilityClouds`.
 */
export const flightAbilityClouds: FlightAbility.FlightAbility = FlightAbility.create(-100_000, 2.0, 420)

/**
 * Across the clouds, level three (docs/level3/DESIGN.md): Crystal and Pip, both wearing their
 * wings now, fly over a sea of clouds toward Twinkle's castles far off on the horizon, hopping
 * from stepping cloud to stepping cloud into the distance while the camera follows them in.
 * Sound challenges along the way fill the new wings waiting in the corner; when they're full
 * the wings drift down to the two of them, and they fly off toward the castles as it all
 * fades out to white. The story is `CloudsStory`.
 *
 * Every row of clouds has its own units (`SkyDepth`); her start is where she flies in from,
 * close to the camera, before landing on the first cloud. Built on first use (Swift's lazy
 * `static let`; every level is).
 */
export function clouds(): Level.Level {
  if (cloudsMade === null) cloudsMade = makeClouds()
  return cloudsMade
}

let cloudsMade: Level.Level | null = null

function makeClouds(): Level.Level {
  return Level.create({
    id: 'clouds',
    world: 'clouds',
    skyColor: Color.rgb(206, 214, 248),
    restY: SkyDepth.Tuning.eyeY,
    layers: [],
    playerStart: CloudsStory.Tuning.arriveFrom,
    playerFacing: 1,
    elfStart: CloudsStory.Tuning.pipArriveFrom,
    elfFacing: 1,
    story: 'clouds',
    makeStory: (setup) => CloudsStory.story(CloudsStory.create(setup)),
    // There's no door: the story fades out to white at the end.
    exit: Level.createExitDef({ swing: 0, period: 1 }),
    startWings: [WingStyle.purple.id],
    flight: flightAbilityClouds,
    worldCeiling: flightAbilityClouds.ceiling,
    playfield: ClosedRange.closed(-CloudsStory.Tuning.playfield, CloudsStory.Tuning.playfield),
    hasElf: false,
    textures: [
      ...[CloudsArt.sky, CloudsArt.castles, ...CloudsArt.seas].map((name: string) => AssetRef.create(name, CloudsArt.sceneFolder)),
      ...CastleArt.textures(),
    ],
    sheets: [
      AssetRef.create(CloudsArt.crystalBack, CloudsArt.folder(CloudsArt.crystalBack)),
      AssetRef.create(CloudsArt.pipBack, CloudsArt.folder(CloudsArt.pipBack)),
      AssetRef.create(CloudsArt.emerald, CloudsArt.folder(CloudsArt.emerald)),
      AssetRef.create(TreeArt.pipWings, TreeArt.pipWingsFolder),
      ...CastleArt.sheets(),
    ],
    atlases: [
      ...[CloudsArt.perches, CloudsArt.things, CloudsArt.wingsOpen].map((name: string) => AssetRef.create(name, CloudsArt.folder(name))),
      ...SkySightArt.pictureAtlases,
    ],
    dataFiles: [AssetRef.create(CloudsArt.manifest, CloudsArt.sceneFolder), ...CastleArt.dataFiles()],
  })
}

/**
 * Twinkle's castle, level four: it opens from white at her tower's balcony, where Crystal and
 * Pip, wearing their new wings, meet Twinkle for the first time; they land on the balcony
 * with her, the dragon flies in, and the three of them fly off at it as it all fades out to
 * white. The clouds' story runs it from its castle scene (`CloudsStory.create(setup, true)`,
 * `CastleVisit`), with the clouds' files. Built on first use.
 */
export function castle(): Level.Level {
  if (castleMade === null) {
    castleMade = {
      ...clouds(),
      id: 'castle',
      story: 'castle',
      makeStory: (setup) => CloudsStory.story(CloudsStory.create(setup, true)),
      startWings: [WingStyle.purple.id, WingStyle.rainbow.id],
    }
  }
  return castleMade
}

let castleMade: Level.Level | null = null
