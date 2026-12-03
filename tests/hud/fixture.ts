// A HUD model with plain settings records (the phonics and pool modules' own makers belong to other
// packages), the asset index entries the HUD's pictures need, and a record of every action called.
import * as Bundle from '../../src/engine/core/bundle'
import * as Rng from '../../src/engine/core/rng'
import type * as PhonicsSettings from '../../src/game/config/phonicsSettings'
import type * as PhraseSettings from '../../src/game/pool/phraseSettings'
import type * as Hud from '../../src/hud/hud'
import * as HudModel from '../../src/hud/hudModel'

export function phonics(): PhonicsSettings.PhonicsSettings {
  return { mode: null, groupSounds: false, outlineGaps: true } as PhonicsSettings.PhonicsSettings
}

export function pool(): PhraseSettings.PhraseSettings {
  return { entries: new Map(), difficultyFrom: 1, difficultyTo: 10, sounds: null, recent: [], rng: Rng.create(1) } as PhraseSettings.PhraseSettings
}

export function model(): HudModel.HudModel {
  return HudModel.create(phonics(), pool())
}

export function installAssets(): void {
  const files: Record<string, { bytes: number; hash: string }> = {}
  for (const name of ['star', 'icon-jump', 'icon-catch', 'icon-magic', 'icon-wand', 'icon-wings']) {
    files[`sprites/hud/${name}.png`] = { bytes: 1, hash: 'h' }
  }
  Bundle.use('./assets/', files)
}

/** Actions that record each call (name and arguments) and do nothing else. */
export function recordingActions(calls: [string, unknown[]][]): Hud.Actions {
  const names: (keyof Hud.Actions)[] = [
    'grownUpOk', 'grownUpNo', 'skipTalking', 'toggleHelp', 'toggleGrownUps', 'closeGrownUps', 'togglePhrases',
    'toggleSounds', 'closePhrases', 'closeSounds', 'closePoolWindow', 'goToLevel', 'pickReadingMode', 'setOutlineGaps',
    'setGroupSounds', 'skipReading', 'setSound', 'setMusic', 'setStatsShown', 'setDifficulty', 'resetPhrases', 'setWeight',
    'setDifficultyFor', 'setUsed', 'setAllUsed', 'setSounds', 'setPoolSound', 'setMinorDragons', 'setBossWords', 'reload',
  ]
  const out: Record<string, (...args: unknown[]) => void> = {}
  for (const n of names) out[n] = (...args: unknown[]) => void calls.push([n, args])
  return out as unknown as Hud.Actions
}
