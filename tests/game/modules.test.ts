// docs/GAME-MODULES.md is generated from the modules (`bun scripts/gameModules.ts`): it must match
// them, so the map tracks the port as bodies are filled in.
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { DOC, render } from '../../scripts/gameModules'

test('docs/GAME-MODULES.md is up to date (run `bun scripts/gameModules.ts`)', () => {
  const current = readFileSync(DOC, 'utf8')
  expect(render(current)).toBe(current)
})
