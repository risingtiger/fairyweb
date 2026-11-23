// Port of FairyWings/Game/World/TreeFoot.swift
// (Level data, ported in full. `makeStory` is Swift's StoryFactory case "finale".)
import { closed } from '../../engine/core/closedRange'
import * as Perch from '../climb/perch'
import * as CloudsArt from '../clouds/cloudsArt'
import * as WingStyle from '../prizes/wingStyle'
import * as FinaleStory from '../quest/finaleStory'
import * as AssetRef from './assetRef'
import * as Level from './level'
import { tree } from './tree'

/**
 * Back at the foot of the tall tree: the finale, and for now the end of the game. Level 2's
 * door leads here. Crystal floats down out of the sky to land beside Pip, his wings glide over
 * from beside Twinkle and fasten on his back, a short party, his thanks, and a question to read
 * ("Will you help Pip find Twinkle?"); "Yes" sends them flying off together as the scene
 * fades and blurs out (`FinaleStory`).
 *
 * It's the tall tree's own ground, sky and (optional) art, framed from one spot.
 */
export const treeFoot: Level.Level = Level.create({
  id: 'treeFoot',
  world: 'tree',
  skyColor: tree.skyColor,
  restY: FinaleStory.Tuning.viewY,
  layers: tree.layers,
  playerStart: { x: FinaleStory.Tuning.landX, y: FinaleStory.Tuning.startY },
  playerFacing: 1,
  elfStart: Perch.ClimbPlayfield.pipStart,
  elfFacing: -1,
  story: 'finale',
  makeStory: (setup) => FinaleStory.story(FinaleStory.create(setup)),
  // There's no way out (yet): the story never shows it.
  exit: Level.createExitDef({ swing: 0, period: 1 }),
  startWings: [WingStyle.purple.id],
  playfield: closed(Perch.ClimbPlayfield.left, Perch.ClimbPlayfield.right),
  hasElf: true,
  textures: tree.textures,
  sheets: tree.sheets,
  atlases: [AssetRef.optional(CloudsArt.things, CloudsArt.folder(CloudsArt.things))],
  dataFiles: tree.dataFiles,
})
