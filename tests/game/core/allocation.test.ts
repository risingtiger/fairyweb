// Runs allocation.stubbed.ts (Game.step/render/syncHud, ObstacleCourse, LevelExit and the walls must not
// allocate on the frame path) in a process of its own: it replaces other packages' modules with
// stand-ins, and Bun's module mocks are process-wide, so they must not reach the rest of the suite.
import { expect, test } from 'bun:test'
import { join } from 'node:path'

test('the game\'s frame path allocates nothing (allocation.stubbed.ts, in its own process)', async () => {
  const root = join(import.meta.dir, '../../..')
  const proc = Bun.spawn([process.execPath, 'test', './tests/game/core/allocation.stubbed.ts'], { cwd: root, stdout: 'pipe', stderr: 'pipe' })
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()])
  expect(code === 0 ? '' : err).toBe('')
}, 120_000)
