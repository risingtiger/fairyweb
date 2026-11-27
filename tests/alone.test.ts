// Runs every `*.alone.ts` test file in a process of its own. They measure what a frame allocates
// from the heap's size, and in the shared `bun test` process other files' timers and garbage land in
// their windows (docs/PORTING.md §4 says how the measurement works).
import { expect, test } from 'bun:test'

const root = `${import.meta.dir}/`
const files = [...new Bun.Glob('**/*.alone.ts').scanSync(root)].sort()

for (const file of files) {
  test(`${file} (in its own process)`, () => {
    const run = Bun.spawnSync(['bun', 'test', '--timeout', '120000', `${root}${file}`], { stdout: 'pipe', stderr: 'pipe' })
    const output = run.stdout.toString() + run.stderr.toString()
    expect(`${output}\nexit ${run.exitCode}`).toEndWith('exit 0')
  }, 300_000)
}
