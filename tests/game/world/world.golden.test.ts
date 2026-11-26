// Runs world.stubbed.ts (the world against the real Swift, call for call) in a process of its own:
// it replaces other packages' modules with recording stand-ins, and Bun's module mocks are
// process-wide, so they must not reach the rest of the suite.
import { expect, test } from 'bun:test'
import { join } from 'node:path'

test('the world matches the Swift call for call (world.stubbed.ts, in its own process)', async () => {
  const root = join(import.meta.dir, '../../..')
  const proc = Bun.spawn([process.execPath, 'test', './tests/game/world/world.stubbed.ts'], { cwd: root, stdout: 'pipe', stderr: 'pipe' })
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()])
  expect(code === 0 ? '' : err).toBe('')
}, 60_000)
