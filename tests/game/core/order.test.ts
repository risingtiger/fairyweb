// Runs order.stubbed.ts (Game.step and Game.render make Game.swift's calls in its order; her moves make
// its effects, sounds and reactions) in a process of its own: it replaces the other packages' modules
// with recording stand-ins, and Bun's module mocks are process-wide.
import { expect, test } from 'bun:test'
import { join } from 'node:path'

test('the game\'s step and draw order, her moves\' effects and sounds (order.stubbed.ts, in its own process)', async () => {
  const root = join(import.meta.dir, '../../..')
  const proc = Bun.spawn([process.execPath, 'test', './tests/game/core/order.stubbed.ts'], { cwd: root, stdout: 'pipe', stderr: 'pipe' })
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()])
  expect(code === 0 ? '' : err).toBe('')
}, 60_000)
