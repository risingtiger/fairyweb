// Local dev and preview server: builds dist/, rebuilds on change, serves dist/ on all interfaces.
// PORT (default 3000) picks the port; BASE (e.g. /fairyweb/) mounts the site under a sub-path the
// way GitHub Pages does. Stateless: no cookies, no request logging, nothing written but dist/.

import { existsSync, statSync, watch } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { build, DIST } from './scripts/build'

const PORT = Number(process.env.PORT ?? 3000)
const BASE = withSlashes(process.env.BASE ?? '/')
const WATCHED = ['src', 'public', 'index.html'].map((path) => join(import.meta.dir, path))
const DEBOUNCE_MS = 100
const HEADERS = { 'Cache-Control': 'no-cache' }

/** Bun picks the Content-Type from the extension; these are the ones it gets wrong for us. */
const TYPE_OVERRIDES: Record<string, string> = { '.m4a': 'audio/mp4' }

let pending: Timer | null = null
let queue = Promise.resolve()

function withSlashes(base: string): string {
  const trimmed = base.replace(/^\/+|\/+$/g, '')
  return trimmed === '' ? '/' : `/${trimmed}/`
}

async function rebuild(): Promise<void> {
  const started = performance.now()
  try {
    await build()
    console.log(`[dev] built in ${Math.round(performance.now() - started)} ms`)
  } catch (error) {
    console.error('[dev] build failed', error)
  }
}

function scheduleRebuild(): void {
  if (pending !== null) clearTimeout(pending)
  pending = setTimeout(() => {
    pending = null
    queue = queue.then(rebuild)
  }, DEBOUNCE_MS)
}

function watchSources(): void {
  for (const path of WATCHED) {
    // NOTE: a watched folder created after start-up is not picked up; restart the server.
    if (!existsSync(path)) continue
    watch(path, { recursive: true }, scheduleRebuild)
  }
}

function notFound(): Response {
  return new Response('Not found', { status: 404, headers: HEADERS })
}

function redirect(location: string): Response {
  return new Response(null, { status: 301, headers: { ...HEADERS, Location: location } })
}

/** Maps a URL path below BASE to a path in dist/, or null when it would leave dist/. */
function fileFor(pathname: string): string | null {
  // NOTE: a malformed %-escape makes decodeURIComponent throw; Bun then answers 500.
  const path = resolve(DIST, decodeURIComponent(pathname.slice(BASE.length)))
  if (path !== DIST && !path.startsWith(DIST + sep)) return null
  return path
}

function headersFor(path: string): Record<string, string> {
  const extension = path.slice(path.lastIndexOf('.'))
  const type = TYPE_OVERRIDES[extension]
  return type === undefined ? HEADERS : { ...HEADERS, 'Content-Type': type }
}

/** Bun answers Range requests (206/416) itself when the body is a Bun.file. */
function serveFile(path: string): Response {
  return new Response(Bun.file(path), { headers: headersFor(path) })
}

function handle(request: Request): Response {
  const { pathname } = new URL(request.url)
  if (pathname === BASE.slice(0, -1)) return redirect(BASE)
  if (!pathname.startsWith(BASE)) return notFound()
  const path = fileFor(pathname)
  if (path === null) return notFound()
  const stat = statSync(path, { throwIfNoEntry: false })
  if (stat === undefined) return notFound()
  if (!stat.isDirectory()) return serveFile(path)
  if (!pathname.endsWith('/')) return redirect(pathname + '/')
  const index = join(path, 'index.html')
  return existsSync(index) ? serveFile(index) : notFound()
}

await rebuild()
watchSources()
Bun.serve({ port: PORT, hostname: '0.0.0.0', fetch: handle })
console.log(`[dev] serving dist/ at http://localhost:${PORT}${BASE} (all interfaces)`)
