// Runs tests/app/host.mocked.ts in a process of its own: it replaces modules with `mock.module`,
// which would leak into every other test file sharing this process.
import { expect, test } from 'bun:test'
import { join } from 'node:path'

test('GameHost, PlayScene, the stories\' timers and the fingers on stand-ins (tests/app/host.mocked.ts)', async () => {
  const root = join(import.meta.dir, '../..')
  const proc = Bun.spawn([process.execPath, 'test', './tests/app/host.mocked.ts'], { cwd: root, stdout: 'pipe', stderr: 'pipe' })
  const [code, out, err] = await Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  const report = (out + err).split('\n').filter((l) => /\(fail\)|error:|Expected|Received| pass$| fail$/.test(l)).join('\n')
  expect(report).toContain(' 0 fail')
  expect(code).toBe(0)
}, 60000)
