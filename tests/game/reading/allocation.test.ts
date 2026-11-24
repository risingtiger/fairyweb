// Nothing the reading package runs every frame allocates (docs/PORTING.md §4), measured as
// tests/engine/render/allocation.test.ts does: after a full collection JSC's `heapCapacity` grows with
// every block the allocator takes and only shrinks at the next collection, so it counts what a
// window of frames allocated. The quietest of three windows must be exactly 0.
//
// The sign runs the longest sentence of the reading pool ("The Happy Puppy Is Splashed By Water",
// 21 letters, 1 009 orbs) through the toss, the read-along, a swipe, the cheers and the party; the
// read-along is driven by a finger tapping, sliding and lifting; the clue field steps nine toys (one
// hopping, one zooming, one spinning) with catches and recycling. The clue things' drawing calls
// `Effects.drawShadow` and `CloudsArt.atlasPart`, other packages' bodies not ported yet: it is
// measured in its own process with those two stubbed (clueDraw.alloc.ts).
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Quads from '../../../src/engine/render/quads'
import * as ClueField from '../../../src/game/reading/clueField'
import * as ClueThing from '../../../src/game/reading/clueThing'
import * as ReadAlong from '../../../src/game/reading/readAlong'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import { toySight } from './fixtures'

const dt = GameLoop.dt
const LONGEST = ['The', 'Happy', 'Puppy', 'Is', 'Splashed', 'By', 'Water']

/** Runs `frame` 300 times to warm up, then three windows of 2 000; returns each window's growth. */
function measure(frame: (i: number) => void): number[] {
  for (let i = 0; i < 300; i++) frame(i)
  const windows: number[] = []
  for (let w = 0; w < 3; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 2000; i++) frame(i)
    windows.push(heapStats().heapCapacity - before)
  }
  return windows
}

test('the sign and the read-along allocate nothing per frame (longest sentence)', () => {
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  const sign = SentenceSign.create()
  SentenceSign.setSentence(sign, LONGEST)
  expect(SentenceSign.orbCount(sign)).toBe(1009)
  const reader = ReadAlong.create(sign)
  let found = 0
  reader.found = (n) => {
    found = n
  }
  reader.swiped = (w) => {
    found = w
  }
  const aim = ReadAlong.createAim(0, 0, false, 0, 0, 0)
  const at = { x: 0, y: 0 }
  let press = 0
  let quads = 0

  const frame = (i: number): void => {
    const phase = i % 1200
    if (phase === 0) {
      SentenceSign.toss(sign, 0, 480)
      ReadAlong.begin(reader, 1)
    }
    if (phase === 300) SentenceSign.celebrate(sign, 0)
    if (phase === 500) ReadAlong.confirmWord(reader)
    if (phase === 520) ReadAlong.begin(reader, 4)
    if (phase === 700) SentenceSign.celebrateAll(sign)
    if (phase === 1100) SentenceSign.hide(sign)
    // A finger: taps the current letter every 40 steps, holds it 10 steps, then slides across.
    const k = phase % 40
    if (k === 0) press += 1
    const n = Math.max(0, ReadAlong.currentLetter(reader))
    SentenceSign.slot(sign, n, at)
    aim.x = at.x + k * 6
    aim.y = at.y + 0.2 * sign.letterHeight
    aim.pressed = k < 20
    aim.pressX = at.x
    aim.pressY = aim.y
    aim.pressAt = press
    ReadAlong.update(reader, k < 30 ? aim : null)
    if (k === 15) ReadAlong.confirm(reader)
    SentenceSign.update(sign, dt, i % 2000 < 1000 ? 1440 : 1820)
    Quads.beginFrame(r)
    Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)
    SentenceSign.drawBackdrop(sign, r, 0.5)
    SentenceSign.draw(sign, r, 0.5)
    quads = Math.max(quads, r.quadCount)
    Quads.endFrame(r)
  }
  const windows = measure(frame)
  expect(found).toBeGreaterThanOrEqual(0)
  expect(quads).toBeGreaterThan(1009)
  expect(Math.min(...windows)).toBe(0)
}, 60_000)

test('the clue field steps without allocating', () => {
  const field = ClueField.create()
  const looks = [
    toySight('ball', 'red'), toySight('star', 'yellow', { move: 'hop' }), toySight('fish', 'pink', { move: 'zoom' }),
    toySight('box', 'green', { move: 'spin' }), toySight('moon', 'purple', { high: true }),
    toySight('star', 'pink', { bench: true }), toySight('ball', 'blue', { big: true }), toySight('box', 'orange'),
    toySight('fish', 'red', { dish: true }),
  ]
  for (const [k, s] of looks.entries()) field.things.push(ClueThing.create(s, 600 + 500 * k, k * 0.7, k === 4))
  field.decoys = looks.slice() // as `start` would shuffle them in
  field.started = true
  let wall = -10_000
  const frame = (i: number): void => {
    const phase = i % 600
    if (phase === 0) wall = -10_000
    if (phase === 100) ClueField.catchWrong(field, field.things[1], 0)
    if (phase === 200) ClueField.bop(field, field.things[2])
    if (phase === 300) wall = field.things[0].homeX + 401 // recycles a thing past the furthest
    ClueField.update(field, dt, wall)
    ClueField.inFront(field, field.things[3].x - 130, 0, 1)
  }
  const windows = measure(frame)
  expect(field.things.length).toBe(9)
  expect(Math.min(...windows)).toBe(0)
}, 60_000)

test('the clue things draw without allocating (own process, Effects and CloudsArt stubbed)', async () => {
  const proc = Bun.spawn(['bun', 'test', './tests/game/reading/clueDraw.alloc.ts'], {
    cwd: `${import.meta.dir}/../../..`, stdout: 'pipe', stderr: 'pipe',
  })
  const code = await proc.exited
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text())
  if (code !== 0) console.log(out)
  expect(code).toBe(0)
  expect(out).toContain('1 pass')
}, 60_000)
