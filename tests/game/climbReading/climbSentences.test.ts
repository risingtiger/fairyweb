// The tree's last lines (`ClimbSentences.finals`, from FairyWings/Game/ClimbReading/ClimbSentences.swift),
// spelt out as data: each must be what Swift's `ClimbSentence(final:hint:)` makes of its marked text.
import { expect, test } from 'bun:test'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as Phrase from '../../../src/game/pool/phrase'
import * as MarkedSentence from '../../../src/game/reading/markedSentence'

/** The Swift's `finals`, as written there. */
const MARKED = ['Fly [U]p And G[e]t The W[ing]s', 'Z[i]p [U]p To The T[o]p', 'Fl[a]p [U]p To The W[ing]s',
  'R[u]sh Up And Gr[a]b The W[ing]s']

test('four final lines, the wings perch next, all with the one hint', () => {
  expect(ClimbSentences.finals.map((s) => s.text)).toEqual(['Fly Up And Get The Wings', 'Zip Up To The Top',
    'Flap Up To The Wings', 'Rush Up And Grab The Wings'])
  for (const s of ClimbSentences.finals) {
    expect(s.hint).toBe("fly up to Pip's wings")
    expect([s.looks.length, s.pictures.length, s.target, s.namedColor]).toEqual([0, 0, null, null])
    expect(s.words).toEqual(s.text.split(' '))
  }
})

test.todo('each final line is what ClimbSentence(final:hint:) makes of its marked text (needs MarkedSentence, Phrase.slug (pool))', () => {
  ClimbSentences.finals.forEach((s, k) => {
    const m = MarkedSentence.create(MARKED[k])
    expect(s.text).toBe(MarkedSentence.text(m))
    expect(s.words).toEqual(m.words)
    expect(s.pieces).toEqual(m.pieces)
    expect(s.id).toBe(Phrase.slug(s.text))
  })
})
