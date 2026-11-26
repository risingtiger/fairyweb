// Runs allocation.isolated.ts (the climb's frame path allocates nothing, with its controls) in a
// process of its own: other test files' garbage would change what its windows see.
import { expect, test } from 'bun:test'

test('the climb frame path allocates nothing (in its own process)', () => {
  const run = Bun.spawnSync(['bun', 'test', './tests/game/climb/allocation.isolated.ts'], {
    cwd: `${import.meta.dir}/../../..`, stdout: 'pipe', stderr: 'pipe',
  })
  const log = run.stdout.toString() + run.stderr.toString()
  for (const line of log.split('\n')) if (line.startsWith('[climb allocation]')) console.log(line)
  expect(log).toMatch(/ [23] pass/)
  expect(log).toContain(' 0 fail')
  expect(run.exitCode).toBe(0)
}, 300_000)
