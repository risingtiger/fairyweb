// Drawing the pool's pictures allocates nothing (docs/PORTING.md §4): draw/allocation.ts draws every
// picture and near miss (every kind, thing, move, paint, stacked or not), the gallery page and every
// extent and hang, on the real headless renderer, for three windows of 1 500 frames after a full
// collection, and reports how much JSC's heap capacity grew in each (the engine's
// tests/engine/render/allocation.test.ts measures a frame the same way). It runs in its own process
// because the modules other packages own are stand-ins there.
import { expect, test } from 'bun:test'
import { join } from 'node:path'

test('drawing every picture of the pool allocates nothing', async () => {
  const proc = Bun.spawn([process.execPath, join(import.meta.dir, 'draw/allocation.ts')], { stdout: 'pipe', stderr: 'pipe' })
  const [code, out, err] = await Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  if (code !== 0) throw new Error(err)
  const result = JSON.parse(out.trim().split('\n').pop()!) as { windows: number[]; quads: number; sights: number }
  expect(result.sights).toBeGreaterThan(500)
  expect(result.quads).toBeGreaterThan(result.sights)
  expect(Math.min(...result.windows)).toBe(0)
}, 60_000)
