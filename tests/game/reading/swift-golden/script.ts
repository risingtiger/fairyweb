// The read-along script the golden test plays on "A Big Pink Ball" (letters: A 0; Big 1–3; Pink 4–7;
// Ball 8–11), both in Swift (main.swift) and here. Commands:
//   ['begin', word, now]  ['stop']  ['confirm']  ['confirmSound']  ['confirmWord']  ['none'] (no aim)
//   ['tick'] (the sign steps)
//   ['aim', letter, dx, dy, pressed, pressLetter, pressDx, pressDy, pressAt]: offsets in letter heights
//   ['lerp', from, to, u, pressed, pressLetter, pressDx, pressDy, pressAt]: u of the way between slots,
//      0.03 H right and 0.2 H below
//   ['sky', x, y, pressed, pressX, pressY, pressAt]: screen units
//   ['high', dy, pressed, pressAt]: x 100, y = the last line's middle + 2.5 H + dy (the wand's threshold)
export type Command = (string | number | boolean)[]

export function readScript(): Command[] {
  const s: Command[] = []
  let serial = 100
  const tap = (n: number): void => {
    serial += 1
    s.push(['aim', n, 0.03, 0.2, true, n, 0.03, 0.2, serial])
  }
  const swipe = (from: number, to: number, pressLetter: number, pressDy: number, back = false): void => {
    serial += 1
    for (let k = 0; k <= 12; k++) {
      const u = back ? 1 - k / 12 : k / 12
      s.push(['lerp', from, to, u, true, pressLetter, 0.03, pressDy, serial])
      if (k % 3 === 0) s.push(['tick'])
    }
    s.push(['none'])
  }
  // Off: an ok and a tap do nothing.
  s.push(['confirm'])
  tap(0)
  // "Big": wrong letters, the right one, a lift, an ok.
  s.push(['begin', 1, 1.5])
  tap(2)
  tap(6)
  s.push(['confirm'])
  tap(1)
  s.push(['none'], ['tick'], ['confirm'])
  // A quick tap that began on the i and ended (elsewhere) between steps.
  serial += 1
  s.push(['aim', 9, 0.1, 0.4, false, 2, 0.03, 0.2, serial], ['confirm'])
  // The g: lit, put out by the B, lit again, ok.
  tap(3)
  tap(1)
  tap(3)
  s.push(['tick'], ['confirm'], ['confirm'])
  // One press sliding B → i → B → g: going back to the B pops nothing (`n > reached`), the g ends it.
  serial += 1
  for (const n of [1, 2, 1, 3]) s.push(['aim', n, 0.03, 0.2, true, 1, 0.03, 0.2, serial])
  s.push(['none'])
  // Swipes: from the second letter, from the sky below, the right one, back and forth, again.
  swipe(1, 3, 2, 0.2)
  swipe(1, 3, 1, 2.5)
  swipe(1, 3, 1, 0.2)
  swipe(1, 3, 1, 0.2, true)
  swipe(1, 3, 1, 0.2)
  s.push(['confirm'])
  // "A": a one-letter word is done by its sound.
  s.push(['begin', 0, 3])
  tap(0)
  s.push(['confirm'])
  // "Pink": every sound, then one press sliding back and forth.
  s.push(['begin', 2, 4])
  for (let n = 4; n <= 7; n++) {
    tap(n)
    s.push(['tick'], ['confirm'])
  }
  serial += 1
  for (const n of [4, 5, 6, 7, 5, 4, 6, 7]) s.push(['aim', n, 0.03, 0.2, true, 4, 0.03, 0.2, serial], ['tick'])
  s.push(['none'], ['confirm'])
  // "Ball" from afar: a sound, another, then the whole word.
  s.push(['begin', 3, 5])
  tap(8)
  s.push(['confirmSound'], ['confirmSound'], ['confirmWord'], ['confirmWord'])
  // The wand: a pointer high up and down low, pressed and not.
  s.push(['begin', 3, 6])
  serial += 1
  s.push(['sky', 100, -500, false, 100, -500, serial], ['sky', 100, 400, false, 100, -500, serial])
  s.push(['sky', 100, 400, true, 100, -500, serial], ['none'])
  // Just above and just below the wand's threshold (y < lastLineY + 2.5 H), not pressed.
  s.push(['high', -1, false, serial], ['high', 1, false, serial], ['high', -1, false, serial], ['none'])
  for (let i = 0; i < 30; i++) s.push(['tick'])
  s.push(['stop'], ['confirmWord'], ['begin', 9, 7], ['confirm'])
  return s
}
