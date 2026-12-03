// The DOM HUD is built once and patched from the model: an unchanged model writes nothing (and
// allocates nothing), a changed field writes exactly the elements that show it, and every control
// calls its action. Run on the logging fake DOM (fakeDom.ts).
import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test'
import * as Hud from '../../src/hud/hud'
import * as HudModel from '../../src/hud/hudModel'
import * as FakeDom from './fakeDom'
import * as Fixture from './fixture'

let root: FakeDom.FakeElement
let model: HudModel.HudModel
let hud: Hud.Hud
let calls: [string, unknown[]][]

beforeAll(() => {
  root = FakeDom.install()
  Fixture.installAssets()
})
afterAll(() => FakeDom.uninstall())

beforeEach(() => {
  if (hud !== undefined) Hud.unmount(hud)
  model = Fixture.model()
  model.status = { kind: 'ready' }
  model.levels = [{ id: 'meadow', title: 'Level 1: The meadow' }, { id: 'tree', title: 'Level 2: The tall tree' }]
  model.levelId = 'meadow'
  HudModel.setStarGoal(model, 3)
  calls = []
  hud = Hud.mount(root as unknown as HTMLElement, model, Fixture.recordingActions(calls))
  Hud.update(hud)
  FakeDom.writes()
})

/** The classes of the elements written by one update (each element's first class), sorted. */
function written(): string[] {
  Hud.update(hud)
  return [...new Set(FakeDom.writes().map((w) => w.el.className.split(' ')[0] || w.el.tagName))].sort()
}

function find(className: string, index = 0): FakeDom.FakeElement {
  const all = root.querySelectorAll(`.${className}`)
  const el = all[index]
  if (el === undefined) throw new Error(`no .${className} #${index}`)
  return el
}

test('an unchanged model writes nothing', () => {
  for (let i = 0; i < 5; i++) Hud.update(hud)
  expect(FakeDom.writes()).toEqual([])
})

test('earning a star writes that star (and pops it) and the row\'s value', () => {
  HudModel.setStars(model, 1)
  expect(written()).toEqual(['hud-star', 'hud-star-pop', 'hud-star-ring', 'hud-stars'])
  expect(find('hud-star').classList.contains('is-lit')).toBe(true)
  expect(find('hud-star', 1).classList.contains('is-lit')).toBe(false)
})

test('a longer sentence adds stars once, and shows them', () => {
  HudModel.setStarGoal(model, 5)
  const w = written()
  expect(w).toContain('hud-star')
  expect(root.querySelectorAll('.hud-star').length).toBe(5)
  HudModel.setStarGoal(model, 2)
  Hud.update(hud)
  expect(root.querySelectorAll('.hud-star').length).toBe(5) // kept, hidden
  expect(find('hud-star', 2).classList.contains('hud-gone')).toBe(true)
})

test('talking shows only the skip pill', () => {
  model.talking = true
  expect(written()).toEqual(['hud-pill'])
  expect(find('hud-skip-talking').classList.contains('hud-gone')).toBe(false)
})

test('a caption writes the caption, who and words', () => {
  model.caption = 'Crystal!'
  model.captionWho = 'Pip'
  expect(written()).toEqual(['hud-caption', 'hud-caption-who', 'hud-caption-words'])
  expect(find('hud-caption-words').textContent).toBe('Crystal!')
})

test('the flight meter writes only its fill, from a table of widths', () => {
  model.wingName = 'Purple Wings'
  model.wingsWorn = true
  HudModel.setFlight(model, 1)
  Hud.update(hud)
  FakeDom.writes()
  HudModel.setFlight(model, 0.5)
  Hud.update(hud)
  const w = FakeDom.writes()
  expect(w.map((x) => x.what)).toEqual(['style width=48px'])
  expect(w[0]!.el.className).toBe('hud-meter-fill')
  HudModel.setFlight(model, 0.2)
  expect(written()).toEqual(['hud-meter-fill'])
  expect(find('hud-meter-fill').classList.contains('is-low')).toBe(true)
})

test('the wing badge reports its frame and forgets it when it goes', () => {
  model.wingName = 'Purple Wings'
  Hud.update(hud)
  for (const o of FakeDom.FakeResizeObserver.all) o.callback()
  expect(model.wingBadgeFrame).toEqual({ x: 0, y: 0, width: 250, height: 58 })
  model.wingName = ''
  Hud.update(hud)
  expect(model.wingBadgeFrame).toEqual({ x: 0, y: 0, width: 0, height: 0 })
})

test('orbs show, count and pop', () => {
  model.orbs = 0
  expect(written()).toEqual(['hud-orb-count', 'hud-orb-number'])
  model.orbs = 1
  Hud.update(hud)
  expect(FakeDom.writes().map((w) => w.what)).toEqual(['text=1', '@aria-valuetext=1', 'animate'])
})

test('the spell word underlines the next letter, writing only the letters that change', () => {
  model.spellWord = 'zap'
  Hud.update(hud)
  FakeDom.writes()
  model.spellLetter = 1
  Hud.update(hud)
  const letters = root.querySelectorAll('.hud-spell-letter')
  expect(FakeDom.writes().map((w) => [letters.indexOf(w.el), w.what])).toEqual([[0, 'class-is-next'], [0, 'class+is-done'], [1, 'class+is-next']])
})

test('the ending blurs the in-game layer and lays the dusk, from tables; at 0 neither', () => {
  model.ending = 0.5
  Hud.update(hud)
  const w = FakeDom.writes().map((x) => `${x.el.className.split(' ')[0]} ${x.what}`)
  expect(w).toEqual(['hud-dusk class-hud-off', 'hud-in-game style filter=blur(12px)', 'hud-dusk style opacity=0.175'])
  model.ending = 0
  Hud.update(hud)
  expect(FakeDom.writes().map((x) => x.what)).toEqual(['class+hud-off', 'style filter=', 'style opacity=0'])
})

test('a closed grown-ups panel costs one comparison; opening it fills it', () => {
  model.levelId = 'tree'
  expect(written()).toEqual([]) // closed: not read
  model.showGrownUps = true
  Hud.update(hud)
  expect(FakeDom.writes().length).toBeGreaterThan(0) // open: filled from the model and the settings
})

test('stats write only the numbers that changed', () => {
  model.showDebug = true
  HudModel.setStats(model, { ...HudModel.createHudStats(), fps: 60 })
  Hud.update(hud)
  FakeDom.writes()
  HudModel.setStats(model, { ...HudModel.createHudStats(), fps: 59.5 })
  Hud.update(hud)
  expect(FakeDom.writes().map((w) => w.what)).toEqual(['text=60']) // printf's half-to-even
})

test('status: loading, error, ready each show their card', () => {
  model.status = { kind: 'error', message: 'No GPU.' }
  Hud.update(hud)
  expect(find('hud-error').classList.contains('hud-gone')).toBe(false)
  expect(find('hud-in-game').classList.contains('hud-gone')).toBe(true)
  expect(find('hud-error-message').textContent).toBe('No GPU.')
  model.status = { kind: 'loading' }
  Hud.update(hud)
  Hud.setLoadProgress(hud, 4, 10)
  expect(find('hud-loading-bar').style.transform).toBe('scaleX(0.4)')
})

test('portrait shows the turn card', () => {
  model.isPortrait = true
  expect(written()).toEqual(['hud-turn'])
})

// MARK: Every control calls its action

test('the star row, skip talking and the pills call their actions', () => {
  model.talking = true
  model.spellWord = 'zap'
  Hud.update(hud)
  find('hud-ok').click()
  find('hud-skip-reading').click()
  find('hud-no').click()
  find('hud-skip-talking').click()
  root.querySelectorAll('.hud-swap')[0]!.children[0]!.click() // Controls
  root.querySelectorAll('.hud-swap')[1]!.children[0]!.click() // Grown-ups
  expect(calls.map((c) => c[0])).toEqual(['grownUpOk', 'skipReading', 'grownUpNo', 'skipTalking', 'toggleHelp', 'toggleGrownUps'])
})

test('the help panel\'s chevron, the error card and the pool window\'s dim call theirs', () => {
  find('hud-help').querySelectorAll('.hud-round')[0]!.click()
  find('hud-error').click()
  find('hud-pool-dim').click()
  expect(calls.map((c) => c[0])).toEqual(['toggleHelp', 'reload', 'closePoolWindow'])
})

test('the grown-ups panel\'s controls call theirs', () => {
  const panel = find('hud-grown-ups')
  panel.querySelectorAll('.hud-round')[0]!.click()
  const pills = panel.querySelectorAll('.hud-pill')
  pills[0]!.click() // Reading Challenge Phrases
  pills[1]!.click() // Select phonics sounds
  pills[4]!.click() // Skip the reading
  const segs = panel.querySelectorAll('.hud-seg')
  segs[0]!.querySelectorAll('.hud-seg-item')[2]!.click()
  segs[1]!.querySelectorAll('.hud-seg-item')[1]!.click()
  const switches = panel.querySelectorAll('.hud-switch')
  for (const s of switches) s.click()
  expect(calls).toEqual([
    ['toggleGrownUps', []], ['togglePhrases', []], ['toggleSounds', []], ['skipReading', []], ['closeGrownUps', []],
    ['pickReadingMode', ['pickWord']], ['setGroupSounds', [true]],
    ['setOutlineGaps', [true]], ['setSound', [true]], ['setMusic', [true]], ['setStatsShown', [true]],
  ])
})

test('the menus: a level, a difficulty, dragon fights', () => {
  const panel = find('hud-grown-ups')
  find('hud-level-field').click()
  const rows = root.querySelectorAll('.hud-menu-item')
  expect(rows.map((r) => r.textContent)).toEqual(['Level 1: The meadow', 'Level 2: The tall tree'])
  expect(rows[0]!.classList.contains('is-checked')).toBe(true)
  rows[1]!.click()
  expect(find('hud-menu-layer').classList.contains('hud-gone')).toBe(true)
  const menus = panel.querySelectorAll('.hud-number-menu')
  menus[1]!.click()
  root.querySelectorAll('.hud-menu-item')[6]!.click()
  menus[0]!.click()
  root.querySelectorAll('.hud-menu-item')[2]!.click()
  menus[2]!.click() // Minor dragons (2…6)
  const dragonRows = root.querySelectorAll('.hud-menu-item')
  expect(dragonRows.map((r) => r.textContent)).toEqual(['2', '3', '4', '5', '6'])
  expect(dragonRows[4]!.classList.contains('is-checked')).toBe(true)
  dragonRows[1]!.click()
  menus[3]!.click() // Boss dragon words (2…7)
  const wordRows = root.querySelectorAll('.hud-menu-item')
  expect(wordRows.map((r) => r.textContent)).toEqual(['2', '3', '4', '5', '6', '7'])
  expect(wordRows[5]!.classList.contains('is-checked')).toBe(true)
  wordRows[2]!.click()
  expect(calls).toEqual([
    ['goToLevel', ['tree']], ['closeGrownUps', []],
    ['setDifficulty', [null, 7]], ['setDifficulty', [3, null]],
    ['setMinorDragons', [3]], ['setBossWords', [4]],
  ])
})

test('the pool windows\' buttons', () => {
  const tablePills = find('hud-phrase-table').querySelectorAll('.hud-pill')
  tablePills[0]!.click() // Reset all
  tablePills[1]!.click() // Check all
  tablePills[2]!.click() // Uncheck all
  find('hud-phrase-table').querySelectorAll('.hud-round')[0]!.click()
  const sounds = find('hud-sounds-panel')
  sounds.querySelectorAll('.hud-pill')[0]!.click()
  sounds.querySelectorAll('.hud-pill')[1]!.click()
  sounds.querySelectorAll('.hud-round')[0]!.click()
  expect(calls.map((c) => [c[0], c[1].map((a) => (a instanceof Set ? [...a] : a))])).toEqual([
    ['resetPhrases', []], ['setAllUsed', [true]], ['setAllUsed', [false]], ['closePhrases', []],
    ['setSounds', [null]], ['setSounds', [[]]], ['closeSounds', []],
  ])
})

test.todo('a phrase\'s weight, difficulty and Use, and a sound\'s chip call setWeight, setDifficultyFor, setUsed and setPoolSound (needs pool/phrases data, pool/phraseWords.allSounds)')

test('Hud.actions does what the Swift views do to the model', () => {
  const actions = Hud.actions(model)
  actions.toggleHelp()
  actions.togglePhrases()
  actions.closePhrases()
  actions.toggleGrownUps()
  actions.closeGrownUps()
  actions.goToLevel('tree')
  actions.setStatsShown(true)
  expect([model.showHelp, model.showPhrases, model.showGrownUps, model.levelId, model.showDebug]).toEqual([true, false, false, 'tree', true])
})

test('unmount takes every element out and stops watching', () => {
  Hud.unmount(hud)
  expect(root.children.length).toBe(0)
  expect(FakeDom.FakeResizeObserver.all.every((o) => o.observed.length === 0)).toBe(true)
  hud = Hud.mount(root as unknown as HTMLElement, model, Fixture.recordingActions(calls))
})
