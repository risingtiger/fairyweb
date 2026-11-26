// Runs allocation.isolated.ts (the fx frame path allocates nothing, with its controls) in a process
// of its own: other test files' garbage would change what its windows see.
import { expect, test } from 'bun:test'

test('the fx frame path allocates nothing (in its own process)', () => {
  const run = Bun.spawnSync(['bun', 'test', './tests/game/fx/allocation.isolated.ts'], {
    cwd: `${import.meta.dir}/../../..`, stdout: 'pipe', stderr: 'pipe',
  })
  const log = run.stdout.toString() + run.stderr.toString()
  for (const line of log.split('\n')) if (line.startsWith('[fx allocation]')) console.log(line)
  expect(log).toContain(' 7 pass')
  expect(run.exitCode).toBe(0)
}, 300_000)
