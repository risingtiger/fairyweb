// Port of FairyWings/Game/World/Tree.swift
// (Level data, ported in full. `makeStory` is Swift's StoryFactory case "climb".)
import { closed } from '../../engine/core/closedRange'
import * as Color from '../../engine/render/color'
import * as ClimbLayout from '../climb/climbLayout'
import * as ClimbPlayfield from '../climb/climbPlayfield'
import * as PerchMetrics from '../climb/perchMetrics'
import * as TreeArt from '../climb/treeArt'
import * as ClimbSentences from '../climbReading/climbSentences'
import * as CloudsArt from '../clouds/cloudsArt'
import * as SkySightArt from '../pool/skySightArt'
import * as FlightAbility from '../prizes/flightAbility'
import * as WingStyle from '../prizes/wingStyle'
import * as ClimbStory from '../quest/climbStory'
import * as AssetRef from './assetRef'
import * as Level from './level'

/**
 * The tall tree's layout, made once from the default seed (the level data and the climb
 * story share it, so the camera's top limit and the perches agree). Each fork is spaced for
 * the candidates any sentence read there brings in, so they all fit on screen while she picks.
 * Swift `extension ClimbLayout { static let tree }`, declared in Tree.swift: exported here as
 * `climbLayoutTree` (`ClimbStory.create`'s default layout). Generated on first use, as Swift's lazy
 * `static let` is: generating it at import would run the climb's generator for every visitor
 * and make the tree's module load depend on the climb's.
 */
export function climbLayoutTree(): ClimbLayout.ClimbLayout {
  if (layoutTree === null) layoutTree = ClimbLayout.generate(ClimbLayout.Tuning.seed, ClimbSentences.forkLooks())
  return layoutTree
}

let layoutTree: ClimbLayout.ClimbLayout | null = null

/**
 * The door out of the tall tree (DESIGN §7): a big green leaf ×1.6 drifting down into the
 * layout's exit slot.
 */
export const TreeExit = {
  /** The leaf is this many times a normal leaf. */
  scale: ClimbLayout.Tuning.exitScale,
  /**
   * How far either side of its middle she can stand: half the big leaf's walkable width,
   * world units (272).
   */
  reach: PerchMetrics.of('leaf', ClimbLayout.Tuning.exitScale).walkWidth / 2,
  /**
   * It sways like a leaf: this far either side, world units, over this long there and back,
   * seconds.
   */
  swing: PerchMetrics.of('leaf').sway,
  period: PerchMetrics.of('leaf').swayPeriod,
  /**
   * It drifts down into place from this far above over this long (like a perch arriving),
   * world units and seconds.
   */
  arriveDrop: 700,
  arriveTime: 2,
} as const

/**
 * The tall tree, level two (docs/level2/DESIGN.md): a vertical climb up a giant tree to find
 * Pip's wings at the very top, inside a playfield two screens wide. Crystal wears her purple
 * wings from the meadow, here limited to short hops (`FlightAbility.tallTree`); Pip waits at
 * the foot of the trunk; the climb story (`ClimbStory`) builds the perches, the five reading
 * stops, the finale and the door out.
 *
 * On iOS the tree's art is optional (`AssetRef.optional`): without it the story draws a procedural
 * stand-in tree and placeholder perches. Those stand-ins are not ported (docs/GAME-MODULES.md
 * "Stand-ins"), so here the segments, their manifest, the perch atlases and Pip's wings are required.
 *
 * Built on first use (Swift's lazy `static let`; every level is): its camera limit comes from the
 * generated layout.
 */
export function tree(): Level.Level {
  if (treeLevel === null) treeLevel = makeTree()
  return treeLevel
}

let treeLevel: Level.Level | null = null

function makeTree(): Level.Level {
  return Level.create({
    id: 'tree',
    world: 'tree',
    skyColor: Color.rgb(30, 148, 251),
    restY: -335,
    layers: [
      // The meadow's far sky, sinking slowly as she climbs (its top fades into the clear colour).
      Level.createLayerDef({ image: 'sky', subdirectory: 'scenes/meadow', scale: 1080.0 / 724.0, top: -875,
        factorX: 0.04, factorY: 0.06, fadeTop: 120 }),
      // The meadow's grass strip at the foot of the tree: the grass line (row 366) is y = 0.
      Level.createLayerDef({ image: 'ground', subdirectory: 'scenes/meadow', scale: 1.474, top: -366 * 1.474,
        factorX: 1, factorY: 1, isGround: true }),
    ],
    playerStart: ClimbPlayfield.start,
    playerFacing: 1,
    elfStart: ClimbPlayfield.pipStart,
    elfFacing: -1,
    story: 'climb',
    makeStory: (setup) => ClimbStory.story(ClimbStory.create(setup)),
    // A big green leaf (×1.6) drifts down beside the wings perch with the door on it; it sways
    // like a leaf, and she can stand anywhere on its walkable width.
    exit: Level.createExitDef({ swing: TreeExit.swing, period: TreeExit.period, placement: 'story',
      arriveDrop: TreeExit.arriveDrop, arriveTime: TreeExit.arriveTime, reach: TreeExit.reach }),
    startWings: [WingStyle.purple.id],
    flight: FlightAbility.tallTree,
    worldCeiling: FlightAbility.tallTree.ceiling,
    cameraTopLimit: ClimbLayout.cameraTopLimit(climbLayoutTree()),
    playfield: closed(ClimbPlayfield.left, ClimbPlayfield.right),
    hasElf: true,
    // Required on the web (Swift: `AssetRef.optional`): the procedural tree, the placeholder
    // perches and Pip's stand-in wings that iOS drew without them are not ported, so a missing file
    // stops the load with its name instead of leaving the climb without its tree.
    textures: TreeArt.segments.map((name: string) => AssetRef.create(name, TreeArt.sceneFolder)),
    sheets: [AssetRef.create(TreeArt.pipWings, TreeArt.pipWingsFolder)],
    atlases: [
      AssetRef.create(TreeArt.perches, TreeArt.spriteFolder),
      AssetRef.create(TreeArt.extras, TreeArt.spriteFolder),
      // Level 3's puffy clouds and dandelion seed, for the sky and the rescue.
      AssetRef.optional(CloudsArt.things, CloudsArt.folder(CloudsArt.things)),
      ...SkySightArt.pictureAtlases,
    ],
    dataFiles: [AssetRef.create(TreeArt.manifest, TreeArt.sceneFolder)],
  })
}
