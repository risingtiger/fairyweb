// Port of FairyWings/Game/World/TreeFoot.swift
// (Level data, ported in full. `makeStory` is Swift's StoryFactory case "finale".)
import * as ClosedRange from '../../engine/core/closedRange'
import * as ClimbPlayfield from '../climb/climbPlayfield'
import * as CloudsArt from '../clouds/cloudsArt'
import * as WingStyle from '../prizes/wingStyle'
import * as FinaleStory from '../quest/finaleStory'
import * as AssetRef from './assetRef'
import * as Level from './level'
import * as Tree from './tree'

/**
 * Back at the foot of the tall tree: the finale, and for now the end of the game. Level 2's
 * door leads here. Crystal floats down out of the sky to land beside Pip, his wings glide over
 * from beside Twinkle and fasten on his back, a short party, his thanks, and a question to read
 * ("Will you help Pip find Twinkle?"); "Yes" sends them flying off together as the scene
 * fades and blurs out (`FinaleStory`).
 *
 * It's the tall tree's own ground, sky and (optional) art, framed from one spot. Built on first
 * use (Swift's lazy `static let`; every level is).
 */
export function treeFoot(): Level.Level {
  if (made === null) made = makeTreeFoot()
  return made
}

let made: Level.Level | null = null

function makeTreeFoot(): Level.Level {
  const tree = Tree.tree()
  return Level.create({
    id: 'treeFoot',
    world: 'tree',
    skyColor: tree.skyColor,
    restY: FinaleStory.Tuning.viewY,
    layers: tree.layers,
    playerStart: { x: FinaleStory.Tuning.landX, y: FinaleStory.Tuning.startY },
    playerFacing: 1,
    elfStart: ClimbPlayfield.pipStart,
    elfFacing: -1,
    story: 'finale',
    makeStory: (setup) => FinaleStory.story(FinaleStory.create(setup)),
    // There's no way out (yet): the story never shows it.
    exit: Level.createExitDef({ swing: 0, period: 1 }),
    startWings: [WingStyle.purple.id],
    playfield: ClosedRange.closed(ClimbPlayfield.left, ClimbPlayfield.right),
    hasElf: true,
    textures: tree.textures,
    sheets: tree.sheets,
    atlases: [AssetRef.optional(CloudsArt.things, CloudsArt.folder(CloudsArt.things))],
    dataFiles: tree.dataFiles,
  })
}
