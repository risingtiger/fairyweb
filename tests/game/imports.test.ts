// Every game module loads on its own, first, in a fresh module graph: no import cycle reads a module
// that is still loading (a temporal dead zone), and nothing at a module's top level calls a body
// that is not ported yet. Each module is imported as the entry of its own `bun` process, so the
// load order is the one a real first import of that module gives.
import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import { cycles, gameModules, loadTimeUses, readModule, ROOT, valueGraph } from '../../scripts/gameSource'

/** Modules that need a page to load: the entry script only (it boots the page on import). */
const NEEDS_A_PAGE = ['src/app/main.ts']

async function importAlone(path: string): Promise<string> {
  const proc = Bun.spawn([process.execPath, '-e', `await import(${JSON.stringify(join(ROOT, path))})`], {
    cwd: ROOT, stdout: 'pipe', stderr: 'pipe',
  })
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()])
  return code === 0 ? '' : `${path}: ${err.trim().split('\n').find((l) => /Error|error:/.test(l)) ?? `exit ${code}`}`
}

describe('module loading', () => {
  test('every module under src/game, src/hud and src/app imports on its own', async () => {
    const paths = gameModules().filter((p) => !NEEDS_A_PAGE.includes(p))
    expect(paths.length).toBeGreaterThan(180)
    const failures: string[] = []
    const batch = 12
    for (let i = 0; i < paths.length; i += batch) {
      const results = await Promise.all(paths.slice(i, i + batch).map(importAlone))
      failures.push(...results.filter((r) => r !== ''))
    }
    expect(failures).toEqual([])
  }, 120_000)

  test('no module reads a module of its own import cycle while loading', () => {
    const paths = gameModules()
    const sccs = cycles(valueGraph(paths))
    const hazards: string[] = []
    for (const scc of sccs) {
      for (const path of scc) {
        for (const use of loadTimeUses(readModule(path))) {
          if (scc.includes(use.module)) hazards.push(`${path}:${use.line} reads ${use.module} (${use.member}) at load`)
        }
      }
    }
    expect(hazards).toEqual([])
  })
})
