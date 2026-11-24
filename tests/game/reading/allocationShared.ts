// The reading package's frames for the allocation tests (allocation.test.ts, clueDraw.alloc.ts),
// and the measurement itself: after a full collection JSC's `heapCapacity` grows with every block
// the allocator takes and only shrinks at the next collection, so it counts what a window of frames
// allocated. The windows are long enough that one small object a frame shows (allocation.test.ts's
// canaries prove it on these very frames).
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

/** Frames per window. */
export const WINDOW = 20_000

/** Runs `frame` 300 times to warm up, then three windows of `WINDOW`; returns each window's growth. */
export function measure(frame: (i: number) => void): number[] {
  for (let i = 0; i < 300; i++) frame(i)
  const windows: number[] = []
  for (let w = 0; w < 3; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < WINDOW; i++) frame(i)
    windows.push(heapStats().heapCapacity - before)
  }
  return windows
}

/** What a sign frame reports for the test's other checks. */
export type SignStats = { orbs: number; quads: number; found: number }

/** The sign and the read-along through a loop of toss, taps, swipes, cheers, party, hide and a width
 *  change, drawn: the longest sentence of the pool (21 letters, 1 009 orbs). */
export function signFrame(stats: SignStats): (i: number) => void {
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  const sign = SentenceSign.create()
  SentenceSign.setSentence(sign, LONGEST)
  stats.orbs = SentenceSign.orbCount(sign)
  const reader = ReadAlong.create(sign)
  reader.found = (n) => {
    stats.found = n
  }
  reader.swiped = (w) => {
    stats.found = w
  }
  const aim = ReadAlong.createAim(0, 0, false, 0, 0, 0)
  const at = { x: 0, y: 0 }
  let press = 0

  return (i: number): void => {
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
    stats.quads = Math.max(stats.quads, r.quadCount)
    Quads.endFrame(r)
  }
}

/** Nine toys (one hopping, one zooming, one spinning, high, on a bench, big, in a dish) stepping, with
 *  a wrong catch, a bop, recycling and the reach check. */
export function fieldFrame(field: ClueField.ClueField): (i: number) => void {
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
  return (i: number): void => {
    const phase = i % 600
    if (phase === 0) wall = -10_000
    if (phase === 100) ClueField.catchWrong(field, field.things[1], 0)
    if (phase === 200) ClueField.bop(field, field.things[2])
    if (phase === 300) wall = field.things[0].homeX + 401 // recycles a thing past the furthest
    ClueField.update(field, dt, wall)
    ClueField.inFront(field, field.things[3].x - 130, 0, 1)
  }
}
