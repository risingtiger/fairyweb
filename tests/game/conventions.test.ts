// The module conventions (scripts/gameConventions.ts; docs/GAME-MODULES.md "Conventions") hold in
// every game module. The checks against the Swift run only where ~/Code/fairywings is.
import { expect, test } from 'bun:test'
import { checkConventions } from '../../scripts/gameConventions'

test('every game module follows the conventions', () => {
  const hits = checkConventions().map((h) => `${h.check}: ${h.module}:${h.line} ${h.text}`)
  expect(hits).toEqual([])
}, 60_000)
