// Runs every `*.alone.ts` test file in a process of its own. They measure what a frame allocates
// from the heap's size, and in the shared `bun test` process other files' timers and garbage land in
// their windows (docs/PORTING.md §4 says how the measurement works).
import { expect, test } from 'bun:test'

const root = `${import.meta.dir}/`
const files = [...new Bun.Glob('**/*.alone.ts').scanSync(root)].sort()

// The heap's size is a statistic: a fresh process can start with spare room that swallows a
// control's garbage, or pick up a stray block. A frame that really allocates grows every run, so a
// file passes when one run in three does.
const ATTEMPTS = 3

for (const file of files) {
  test(`${file} (in its own process)`, () => {
    let report = ''
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const run = Bun.spawnSync(['bun', 'test', '--timeout', '120000', `${root}${file}`], { stdout: 'pipe', stderr: 'pipe' })
      report = `${run.stdout.toString()}${run.stderr.toString()}\nexit ${run.exitCode}`
      if (run.exitCode === 0) break
    }
    expect(report).toEndWith('exit 0')
  }, 600_000)
}
