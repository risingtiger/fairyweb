// The reading package against the real Swift (tests/game/reading/golden.json, made by
// swift-golden/generate.ts from SentenceSign.swift, OrbLetter.swift, ReadAlong.swift and
// WordPick.swift compiled with the engine): every glyph's orb slots; the sign's layout (lines, letter
// height, every letter's slot, box and orbs, every word's place) for 23 sentences at 1440, 1820, 700
// and 1920 wide and two second signs; the orb count of every sentence of the reading pool; 600 steps
// of a toss with every event (focus, lit, said, touch, excite, celebrate, highlight, blank, reveal,
// party, hide); and the read-along over a scripted finger. What the sign draws, the word picks and
// the clue things (ClueThings.swift too) are compared in their own processes (golden.isolated.ts,
// clueGolden.isolated.ts: they need a recording renderer and stand-ins for other packages' bodies).
import { expect, test } from 'bun:test'
import { lerp } from '../../../src/engine/core/math'
import * as AABB from '../../../src/engine/physics/aabb'
import * as OrbGlyphs from '../../../src/game/reading/orbGlyphs'
import * as OrbLetter from '../../../src/game/reading/orbLetter'
import * as ReadAlong from '../../../src/game/reading/readAlong'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import { near, nearAbs } from '../../engine/core/near'
import { applyEvent, letterState, type Golden } from './goldenShared'

const golden = (await Bun.file(`${import.meta.dir}/golden.json`).json()) as Golden
const dt = 1 / 120

test('every glyph lays its orbs out as the Swift does', () => {
  const chars = Object.keys(golden.glyphs)
  expect(chars.length).toBe(53)
  for (const c of chars) {
    const g = golden.glyphs[c]
    const layout = OrbGlyphs.layout(c)
    if (layout === null) throw new Error(`no layout for ${c}`)
    expect(`${c} ${layout.strokePoints}`).toBe(`${c} ${g.strokePoints}`)
    expect(`${c} ${layout.slots.length}`).toBe(`${c} ${g.slots.length}`)
    for (const [i, [x, y]] of g.slots.entries()) {
      near(layout.slots[i].x, x, 1e-5, `${c} slot ${i} x`)
      near(layout.slots[i].y, y, 1e-5, `${c} slot ${i} y`)
    }
  }
})

test('the sign lays out every sentence as the Swift does, at every width', () => {
  const out = { x: 0, y: 0 }
  const rect = AABB.create(0, 0, 0, 0)
  for (const [k, item] of golden.input.layouts.entries()) {
    const g = golden.layouts[k]
    const what = `${item.words.join(' ')} @ ${item.width}`
    const sign = SentenceSign.create()
    if (item.topInset !== undefined) SentenceSign.setTopInset(sign, item.topInset)
    if (item.maxLetterHeight !== undefined) SentenceSign.setMaxLetterHeight(sign, item.maxLetterHeight)
    SentenceSign.setSentence(sign, item.words)
    SentenceSign.update(sign, dt, item.width)
    expect(`${what}: ${sign.lineCount} lines, ${sign.letterCount} letters, ${sign.wordCount} words, ${SentenceSign.orbCount(sign)} orbs`)
      .toBe(`${what}: ${g.lineCount} lines, ${g.letterCount} letters, ${g.wordCount} words, ${g.orbCount} orbs`)
    for (const key of ['letterHeight', 'top', 'lastLineY', 'left', 'right', 'bottom'] as const) {
      near(sign[key], g[key], 1e-5, `${what} ${key}`)
    }
    SentenceSign.middle(sign, out)
    near(out.x, g.middle[0], 1e-5, `${what} middle x`)
    near(out.y, g.middle[1], 1e-5, `${what} middle y`)
    for (let l = 1; l <= 3; l++) near(SentenceSign.tallest(l, sign.maxLetterHeight), g.tallest[l - 1], 2e-6, `${what} tallest ${l}`)
    for (const [n, e] of g.letters.entries()) {
      SentenceSign.slot(sign, n, out)
      SentenceSign.letterRect(sign, n, rect)
      const target = SentenceSign.letterTarget(sign, n, { x: 0, y: 0 })
      const got = [out.x, out.y, rect.minX, rect.minY, rect.maxX, rect.maxY, SentenceSign.word(sign, n),
        SentenceSign.index(sign, n), OrbLetter.orbCount(SentenceSign.letter(sign, n)), target.x, target.y]
      for (let i = 0; i < e.length; i++) nearAbs(got[i], e[i], 1e-3, `${what} letter ${n} [${i}]`)
    }
    for (const [w, e] of g.words.entries()) {
      SentenceSign.wordMiddle(sign, w, out)
      const got = [SentenceSign.wordLeft(sign, w), SentenceSign.wordRight(sign, w), SentenceSign.line(sign, w),
        SentenceSign.firstLetter(sign, w), SentenceSign.letterCountOfWord(sign, w), out.x, out.y]
      for (let i = 0; i < e.length; i++) nearAbs(got[i], e[i], 1e-3, `${what} word ${w} [${i}]`)
    }
  }
})

test('every sentence of the reading pool has the Swift\'s orb count, all within the budget', () => {
  const sign = SentenceSign.create()
  let most = 0
  for (const [i, s] of golden.input.pool.entries()) {
    SentenceSign.setSentence(sign, s.split(' '))
    const n = SentenceSign.orbCount(sign)
    expect(`${s}: ${n}`).toBe(`${s}: ${golden.orbCounts[i]}`)
    expect(n).toBeLessThanOrEqual(1200)
    most = Math.max(most, n)
  }
  expect(golden.input.pool.length).toBeGreaterThan(200)
  expect(most).toBeGreaterThan(500) // still a full sentence of light
})

test('the toss and every event, step by step, as the Swift', () => {
  const sign = SentenceSign.create()
  SentenceSign.setSentence(sign, golden.input.dynamicsWords)
  SentenceSign.update(sign, dt, golden.input.dynamicsWidth)
  SentenceSign.toss(sign, -300, 420)
  let next = 0
  const worst = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  for (let step = 1; step <= 600; step++) {
    applyEvent(sign, step)
    SentenceSign.update(sign, dt, golden.input.dynamicsWidth)
    // Every step: the same number of particles alive (ages and lives in 32 bits, as Swift's).
    expect(`step ${step} particles ${sign.particles.count}`).toBe(`step ${step} particles ${golden.particleCounts[step - 1]}`)
    const g = golden.dynamics[next]
    if (g === undefined || g.step !== step) continue
    next += 1
    const what = `step ${step}`
    near(sign.presence, g.presence, 1e-5, `${what} presence`)
    near(sign.time, g.time, 1e-5, `${what} time`)
    expect(`${what} settled ${SentenceSign.settled(sign)} visible ${SentenceSign.visible(sign)}`)
      .toBe(`${what} settled ${g.settled} visible ${g.visible}`)
    expect(`${what} particles ${sign.particles.count}`).toBe(`${what} particles ${g.particles}`)
    for (const [n, e] of g.letters.entries()) {
      const got = letterState(sign, n)
      // anchor x, y, scale, form, opacity, highlight, flash, tilt, orbs' mean x, y.
      // With the sign's timers in 32 bits (docs/PORTING.md §5) every letter lands on the Swift's step;
      // what remains is the clock that only feeds sin/cos (`time`, kept in doubles by the rule) and
      // Swift's 32-bit positions: measured 1.1e-3 units (anchor), 9e-4 (orbs' mean), 1e-3 (scale).
      const tolerance = [3e-3, 3e-3, 3e-3, 1e-5, 1e-5, 1e-5, 1e-5, 1e-4, 3e-3, 3e-3]
      for (let i = 0; i < e.length; i++) {
        nearAbs(got[i], e[i], tolerance[i], `${what} letter ${n} [${i}]`)
        worst[i] = Math.max(worst[i], Math.abs(got[i] - e[i]))
      }
    }
  }
  expect(next).toBe(golden.dynamics.length)
  console.log(`[golden] sign dynamics, largest difference from the Swift over 600 steps: anchor ${worst[0].toExponential(1)}, ` +
    `${worst[1].toExponential(1)}; scale ${worst[2].toExponential(1)}; form ${worst[3].toExponential(1)}; opacity ` +
    `${worst[4].toExponential(1)}; highlight ${worst[5].toExponential(1)}; flash ${worst[6].toExponential(1)}; tilt ` +
    `${worst[7].toExponential(1)}; orbs' mean ${worst[8].toExponential(1)}, ${worst[9].toExponential(1)} units`)
})

test('the read-along follows the scripted finger exactly as the Swift', () => {
  const sign = SentenceSign.create()
  SentenceSign.setSentence(sign, golden.input.readWords)
  SentenceSign.update(sign, dt, 1440)
  SentenceSign.toss(sign, 0, 480)
  while (!SentenceSign.settled(sign)) SentenceSign.update(sign, dt, 1440)
  const reader = ReadAlong.create(sign)
  const events: (string | number)[][] = []
  reader.found = (n) => events.push(['found', n])
  reader.swiped = (w) => events.push(['swiped', w])
  const aim = ReadAlong.createAim(0, 0, false, 0, 0, 0)
  const a = { x: 0, y: 0 }
  const b = { x: 0, y: 0 }
  const q = { x: 0, y: 0 }
  const target = { x: 0, y: 0 }
  for (const [k, cmd] of golden.input.readScript.entries()) {
    const op = cmd[0] as string
    let result: string | boolean | null = null
    const H = sign.letterHeight
    if (op === 'begin') ReadAlong.begin(reader, cmd[1] as number, cmd[2] as number)
    else if (op === 'stop') ReadAlong.stop(reader)
    else if (op === 'confirm') result = ReadAlong.confirm(reader)
    else if (op === 'confirmSound') result = ReadAlong.confirmSound(reader)
    else if (op === 'confirmWord') result = ReadAlong.confirmWord(reader)
    else if (op === 'none') ReadAlong.update(reader, null)
    else if (op === 'tick') SentenceSign.update(sign, dt, 1440)
    else if (op === 'aim' || op === 'lerp') {
      SentenceSign.slot(sign, cmd[1] as number, a)
      SentenceSign.slot(sign, cmd[5] as number, q)
      if (op === 'aim') {
        aim.x = a.x + (cmd[2] as number) * H
        aim.y = a.y + (cmd[3] as number) * H
      } else {
        SentenceSign.slot(sign, cmd[2] as number, b)
        aim.x = lerp(a.x, b.x, cmd[3] as number) + 0.03 * H
        aim.y = lerp(a.y, b.y, cmd[3] as number) + 0.2 * H
      }
      aim.pressed = cmd[4] as boolean
      aim.pressX = q.x + (cmd[6] as number) * H
      aim.pressY = q.y + (cmd[7] as number) * H
      aim.pressAt = cmd[8] as number
      ReadAlong.update(reader, aim)
    } else if (op === 'high') {
      const y = sign.lastLineY + 2.5 * sign.letterHeight + (cmd[1] as number)
      Object.assign(aim, { x: 100, y, pressed: cmd[2], pressX: 100, pressY: y, pressAt: cmd[3] })
      ReadAlong.update(reader, aim)
    } else if (op === 'sky') {
      Object.assign(aim, { x: cmd[1], y: cmd[2], pressed: cmd[3], pressX: cmd[4], pressY: cmd[5], pressAt: cmd[6] })
      ReadAlong.update(reader, aim)
    } else throw new Error(`unknown op ${op}`)
    const g = golden.readAlong.steps[k]
    const hasTarget = ReadAlong.target(reader, target)
    const got = [op, result, reader.step, reader.word, reader.letter, reader.soundFirst, reader.soundLength, reader.tapped,
      reader.swipes, reader.reached, reader.lit, reader.soundsSaid, reader.wandUp, reader.hasPointAt, hasTarget, sign.lit,
      sign.litCount, sign.focusWord, sign.focusFirst, sign.focusCount, sign.hintOn, ReadAlong.currentLetter(reader),
      reader.soundCount, reader.wordBeganAt]
    const want = [g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7], g[8], g[9], g[10], g[11], g[12], g[13] !== null,
      g[14] !== null, g[15], g[16], g[17], g[18], g[19], g[20], g[21], g[22], g[23]]
    expect(`${k}: ${JSON.stringify(got)}`).toBe(`${k}: ${JSON.stringify(want)}`)
    const pa = g[13] as number[] | null
    if (pa !== null) {
      nearAbs(reader.pointAt.x, pa[0], 0.02, `${k} pointAt x`)
      nearAbs(reader.pointAt.y, pa[1], 0.02, `${k} pointAt y`)
    }
    const tg = g[14] as number[] | null
    if (tg !== null) {
      nearAbs(target.x, tg[0], 0.02, `${k} target x`)
      nearAbs(target.y, tg[1], 0.02, `${k} target y`)
    }
  }
  expect(events).toEqual(golden.readAlong.events)
})

test('the drawing and the word picks match the Swift (own process: recording renderer, the pool stubbed)', async () => {
  const proc = Bun.spawn(['bun', 'test', './tests/game/reading/golden.isolated.ts'], {
    cwd: `${import.meta.dir}/../../..`, stdout: 'pipe', stderr: 'pipe',
  })
  const code = await proc.exited
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text())
  if (code !== 0) console.log(out)
  for (const line of out.split('\n')) if (line.startsWith('[golden]')) console.log(line)
  expect(code).toBe(0)
  expect(out).toContain('2 pass')
}, 60_000)

test('the clue things match the Swift: layouts, the field over time, every look drawn (own process)', async () => {
  const proc = Bun.spawn(['bun', 'test', './tests/game/reading/clueGolden.isolated.ts'], {
    cwd: `${import.meta.dir}/../../..`, stdout: 'pipe', stderr: 'pipe',
  })
  const code = await proc.exited
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text())
  if (code !== 0) console.log(out)
  for (const line of out.split('\n')) if (line.startsWith('[golden]')) console.log(line)
  expect(code).toBe(0)
  expect(out).toContain('4 pass')
}, 60_000)
