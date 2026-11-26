// Nothing allocates on the frame path (docs/PORTING.md §4): a headless frame that uses every kind
// of draw call, views (past the 48-view limit), gaps, a glow layer, the parallax background and a
// dropped quad must not allocate. The measurement runs in its own process (allocation.isolated.ts).
import { expect, test } from 'bun:test'

const script = `${import.meta.dir}/allocation.isolated.ts`

function measure(args: string[]): { code: number; output: string } {
  const run = Bun.spawnSync(['bun', script, ...args], { stdout: 'pipe', stderr: 'pipe' })
  return { code: run.exitCode, output: run.stdout.toString() + run.stderr.toString() }
}

test('a full headless frame allocates nothing', () => {
  const { code, output } = measure([])
  expect(output + `exit ${code}`).toEndWith('exit 0')
}, 120_000)

test('the measurement catches one small object per frame', () => {
  const { code, output } = measure(['--control'])
  expect(output + `exit ${code}`).toEndWith('exit 1')
}, 120_000)
