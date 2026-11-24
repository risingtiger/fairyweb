// Port of FairyWingsTests/HudModelTests.swift: the HUD model's rules (its starting state, star
// clamping, the switches and their callbacks, the flight meter) and that the HUD builds and renders
// in every state.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import * as Hud from '../../src/hud/hud'
import * as HudModel from '../../src/hud/hudModel'
import * as SentenceOption from '../../src/hud/sentenceOption'
import * as FakeDom from './fakeDom'
import * as Fixture from './fixture'

test('default state', () => {
  const model = Fixture.model()
  expect(model.status).toEqual({ kind: 'loading' })
  expect(model.showHelp).toBe(false)
  expect(model.showDebug).toBe(false)
  expect(model.showGrownUps).toBe(false)
  expect(model.stats).toEqual(HudModel.createHudStats())
  expect(model.wingName).toBe('')
  expect(model.wingsWorn).toBe(false)
  expect(model.flight).toBe(-1)
  expect(model.stars).toBe(0)
  expect(model.starGoal).toBe(0)
  expect(model.muted).toBe(false)
  expect(model.musicOff).toBe(false)
  expect(model.hintSentences).toEqual([])
  expect(model.showPhrases).toBe(false)
  expect(model.showSounds).toBe(false)
  expect(model.sentenceId).toBe('')
  expect(HudModel.selectedSentence(model)).toBeNull()
  expect(model.sentenceLocked).toBe(false)
  expect(model.touch).toBe(true)
  expect(model.talking).toBe(false)
  expect(model.isPortrait).toBe(false)
})

test('sentence options: ids, word counts', () => {
  const option = SentenceOption.createText('A Red Box With A Hat And A Grin', 'the red box, with a hat, with a grin')
  expect(option.id).toBe('a-red-box-with-a-hat-and-a-grin')
  expect(SentenceOption.wordCount(option)).toBe(9)
  expect(SentenceOption.idFor('  A  Big Pink Ball ')).toBe('a-big-pink-ball')
})

test.todo("the meadow's 24 sentences match the spec (HudModel+Preview.swift, a SwiftUI preview file: not ported)")

test('the sentence up now finds its hint', () => {
  const model = Fixture.model()
  model.hintSentences = [SentenceOption.createText('A Box That Spins', 'the green box, spinning'),
    SentenceOption.createText('A Spinning Box', 'the green box, spinning')]
  model.sentenceId = 'a-box-that-spins'
  expect(HudModel.selectedSentence(model)?.hint).toBe('the green box, spinning')
  expect(HudModel.selectedSentence(model)?.text).toBe('A Box That Spins')
  model.sentenceId = 'a-spinning-box'
  expect(SentenceOption.wordCount(HudModel.selectedSentence(model)!)).toBe(3)
  model.sentenceId = 'not-a-sentence'
  expect(HudModel.selectedSentence(model)).toBeNull()
})

test.todo('the whole pool and the tree\'s last lines have unique sentence ids (needs pool/phrasePool.sentenceOptions and climbReading/climbSentences)')

test('going to a level tells the game', () => {
  const model = Fixture.model()
  model.levels = [{ id: 'meadow', title: 'Level 1: The meadow' }, { id: 'castle', title: "Level 4: Twinkle's castle" }]
  model.levelId = 'meadow'
  const asked: string[] = []
  model.onLevel = (id) => void asked.push(id)
  HudModel.goToLevel(model, 'castle')
  HudModel.goToLevel(model, 'nowhere')
  HudModel.goToLevel(model, 'castle')
  expect(asked).toEqual(['castle', 'castle'])
  expect(model.levelId).toBe('castle')
})

test.todo("the level titles are the registry's (needs world/levelRegistry.title)")

test('stars clamp to the goal', () => {
  const model = Fixture.model()
  HudModel.setStarGoal(model, 4)
  HudModel.setStars(model, 7)
  expect(model.stars).toBe(4)
  HudModel.setStars(model, -2)
  expect(model.stars).toBe(0)
  HudModel.setStars(model, 3)
  expect(model.stars).toBe(3)
  // A shorter sentence pulls the stars down with it.
  HudModel.setStarGoal(model, 2)
  expect(model.stars).toBe(2)
  HudModel.setStarGoal(model, -1)
  expect(model.starGoal).toBe(0)
  expect(model.stars).toBe(0)
})

test('switches flip their flag and call back', () => {
  const model = Fixture.model()
  const calls: string[] = []
  model.onSound = () => void calls.push('sound')
  model.onMusic = () => void calls.push('music')
  model.onStats = () => void calls.push('stats')
  HudModel.setSound(model, false)
  expect(model.muted).toBe(true)
  HudModel.setSound(model, false) // already off: no second call
  expect(calls.filter((c) => c === 'sound').length).toBe(1)
  HudModel.setMusic(model, false)
  expect(model.musicOff).toBe(true)
  HudModel.setMusic(model, true)
  expect(model.musicOff).toBe(false)
  expect(calls.filter((c) => c === 'music').length).toBe(2)
  HudModel.setStatsShown(model, true)
  expect(model.showDebug).toBe(true)
  HudModel.setStatsShown(model, true)
  expect(calls.filter((c) => c === 'stats').length).toBe(1)
})

test('buttons call the game', () => {
  const model = Fixture.model()
  const calls: string[] = []
  model.onOk = () => void calls.push('ok')
  model.onSkip = () => void calls.push('skip')
  model.onSkipReading = () => void calls.push('skipReading')
  HudModel.grownUpOk(model)
  HudModel.grownUpOk(model)
  HudModel.skipTalking(model)
  HudModel.skipReading(model)
  model.canSkipReading = false
  HudModel.skipReading(model)
  expect(calls).toEqual(['ok', 'ok', 'skip', 'skipReading'])
  HudModel.toggleHelp(model)
  HudModel.toggleGrownUps(model)
  expect(model.showHelp).toBe(true)
  expect(model.showGrownUps).toBe(true)
})

test('the phrase table and the sounds list close each other', () => {
  const model = Fixture.model()
  HudModel.togglePhrases(model)
  expect(model.showPhrases).toBe(true)
  HudModel.toggleSounds(model)
  expect([model.showPhrases, model.showSounds]).toEqual([false, true])
  HudModel.togglePhrases(model)
  expect([model.showPhrases, model.showSounds]).toEqual([true, false])
})

test('the flight meter skips tiny changes', () => {
  const model = Fixture.model()
  HudModel.setFlight(model, 1)
  expect(model.flight).toBe(1)
  HudModel.setFlight(model, 0.999) // under the redraw step
  expect(model.flight).toBe(1)
  HudModel.setFlight(model, 0.99)
  expect(model.flight).toBe(0.99)
  HudModel.setFlight(model, 0.001)
  HudModel.setFlight(model, 0)
  expect(model.flight).toBe(0) // always lands exactly on empty
  HudModel.setFlight(model, -1)
  expect(model.flight).toBe(-1)
  HudModel.setFlight(model, -0.5)
  expect(model.flight).toBe(-1)
})

test('stats replace only when something changed, and are copied, not kept', () => {
  const model = Fixture.model()
  const kept = model.stats
  const value = { ...HudModel.createHudStats(), fps: 60, resolution: '2732×2048' }
  HudModel.setStats(model, value)
  expect(model.stats).toBe(kept)
  expect(model.stats.fps).toBe(60)
  value.fps = 30
  expect(model.stats.fps).toBe(60)
})

test('a new level resets what belongs to one level, and keeps the rest', () => {
  const model = Fixture.model()
  HudModel.setStarGoal(model, 5)
  HudModel.setStars(model, 3)
  Object.assign(model, { orbs: 4, sentenceId: 'x', sentenceLocked: true, canSkipReading: false, talking: true, spellWord: 'zap',
    spellLetter: 2, caption: 'hi', captionWho: 'Pip', wingName: 'Purple Wings', wingsWorn: true, flight: 0.5, ending: 1, whiteout: 1,
    showHelp: true, muted: true })
  HudModel.resetForNewLevel(model)
  expect([model.stars, model.starGoal, model.orbs, model.sentenceId, model.sentenceLocked, model.canSkipReading, model.talking])
    .toEqual([0, 0, -1, '', false, true, false])
  expect([model.spellWord, model.spellLetter, model.caption, model.captionWho, model.wingName, model.wingsWorn, model.flight])
    .toEqual([null, 0, null, null, '', false, -1])
  expect([model.ending, model.whiteout, model.showHelp, model.muted]).toEqual([0, 0, true, true])
})

// MARK: The HUD builds and renders in every state (Swift: ImageRenderer over HudView)

let root: FakeDom.FakeElement
beforeAll(() => {
  root = FakeDom.install()
  Fixture.installAssets()
})
afterAll(() => FakeDom.uninstall())

function mid(model: HudModel.HudModel): void {
  model.status = { kind: 'ready' }
  model.hintSentences = [SentenceOption.createText('A Big Pink Ball', 'the big pink ball')]
  model.sentenceId = 'a-big-pink-ball'
  HudModel.setStarGoal(model, 4)
  HudModel.setStars(model, 2)
  model.wingName = 'Purple Wings'
  model.wingsWorn = true
  model.flight = 0.62
}

const states: [string, (m: HudModel.HudModel) => void][] = [
  ['loading', (m) => { m.status = { kind: 'loading' } }],
  ['error', (m) => { m.status = { kind: 'error', message: 'No GPU.' } }],
  ['touch, help and stats open', (m) => { m.showHelp = true; m.showDebug = true }],
  ['keyboard, talking', (m) => { m.touch = false; m.talking = true; m.wingsWorn = false }],
  ['portrait', (m) => { m.isPortrait = true }],
  ['the phrase table open', (m) => { m.showPhrases = true }],
  ['a caption, the orbs, the spell word', (m) => { m.caption = 'Hello'; m.captionWho = 'Pip'; m.orbs = 3; m.spellWord = 'zap' }],
  ['the ending and the whiteout', (m) => { m.ending = 0.5; m.whiteout = 1 }],
]

for (const [name, configure] of states) {
  test(`the HUD renders: ${name}`, () => {
    const model = Fixture.model()
    mid(model)
    configure(model)
    const hud = Hud.mount(root as unknown as HTMLElement, model, Fixture.recordingActions([]))
    Hud.update(hud)
    expect(root.children.length).toBeGreaterThan(0)
    Hud.unmount(hud)
    expect(root.children.length).toBe(0)
  })
}

test.todo('the HUD renders with the grown-ups panel open, and with the sounds list open (needs config/phonicsSettings.modeLevelDefault)')
