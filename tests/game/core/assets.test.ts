// Runs assets.stubbed.ts (Assets.load's queue, wrap modes, progress, reuse across every level
// transition and its failures) in a process of its own: it replaces the texture loader, the index's
// JSON reads and the climb's layout with stand-ins, and Bun's module mocks are process-wide.
import { expect, test } from 'bun:test'
import { join } from 'node:path'

test('Assets.load with a stand-in loader (assets.stubbed.ts, in its own process)', async () => {
  const root = join(import.meta.dir, '../../..')
  const proc = Bun.spawn([process.execPath, 'test', './tests/game/core/assets.stubbed.ts'], { cwd: root, stdout: 'pipe', stderr: 'pipe' })
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()])
  expect(code === 0 ? '' : err).toBe('')
}, 60_000)

test('GameAudio with stand-ins for the engine\'s audio (audio.stubbed.ts, in its own process)', async () => {
  const root = join(import.meta.dir, '../../..')
  const proc = Bun.spawn([process.execPath, 'test', './tests/game/core/audio.stubbed.ts'], { cwd: root, stdout: 'pipe', stderr: 'pipe' })
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()])
  expect(code === 0 ? '' : err).toBe('')
}, 60_000)
