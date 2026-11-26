// The pool reads no other package while it loads: its tables are made from its own modules, and a
// phrase's id (`slug`, which reads the sign's punctuation, `SentenceSign.Tuning.marks`) is worked
// out on first read. loads/noSignAtLoad.ts loads the pool with that `Tuning` made to throw.
import { expect, test } from 'bun:test'
import { join } from 'node:path'

test('loading the pool never reads SentenceSign; a phrase\'s id does, when first read', async () => {
  const proc = Bun.spawn([process.execPath, join(import.meta.dir, 'loads/noSignAtLoad.ts')], { stdout: 'pipe', stderr: 'pipe' })
  const [code, out, err] = await Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  if (code !== 0) throw new Error(err)
  expect(JSON.parse(out.trim().split('\n').pop()!)).toEqual(['loaded 119', 'id: SentenceSign.Tuning.marks read'])
})
