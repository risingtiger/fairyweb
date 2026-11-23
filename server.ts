// Local dev and preview server: builds dist/ and rebuilds it when src/ or index.html change, and
// serves dist/ with public/ behind it, in place (a copy of public/ per rebuild is far too slow).
// PORT (default 3000) picks the port; BASE (e.g. /fairyweb/) mounts the site under a sub-path the
// way GitHub Pages does; TLS_CERT and TLS_KEY (PEM file paths) switch to HTTPS so a LAN device
// gets a secure context. Stateless: no cookies, no request logging, and nothing written but dist/
// and its staging folder dist.next/.

import { existsSync, statSync, watch, type Stats } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { build, DIST, PUBLIC } from './scripts/build'

const ROOT = import.meta.dir
const SRC = join(ROOT, 'src')
const PORT = Number(process.env.PORT ?? 3000)
const BASE = withSlashes(process.env.BASE ?? '/')
const TLS_CERT = process.env.TLS_CERT ?? null
const TLS_KEY = process.env.TLS_KEY ?? null
const DEBOUNCE_MS = 100
/** Where a request is looked up, in order. */
const SERVED = [DIST, PUBLIC]
const HEADERS = { 'Cache-Control': 'no-cache' }
const HTML_HEADERS = { ...HEADERS, 'Content-Type': 'text/html;charset=utf-8' }

let pending: ReturnType<typeof setTimeout> | null = null
let queue = Promise.resolve()
/** The latest build's error text, or null when the latest build succeeded. */
let buildError: string | null = null

function withSlashes(base: string): string {
  const trimmed = base.replace(/^\/+|\/+$/g, '')
  return trimmed === '' ? '/' : `/${trimmed}/`
}

async function rebuild(): Promise<void> {
  const started = performance.now()
  try {
    await build({ copyPublic: false })
    buildError = null
    console.log(`[dev] built in ${Math.round(performance.now() - started)} ms`)
  } catch (error) {
    buildError = describe(error)
    console.error(`[dev] build failed; still serving the last good build\n${buildError}`)
  }
}

/** Bun.build throws an AggregateError whose `errors` carry the file, line and message. */
function describe(error: unknown): string {
  if (!(error instanceof AggregateError)) return Bun.inspect(error)
  return error.errors.map((each) => Bun.inspect(each)).join('\n')
}

function scheduleRebuild(): void {
  if (pending !== null) clearTimeout(pending)
  pending = setTimeout(() => {
    pending = null
    queue = queue.then(rebuild)
  }, DEBOUNCE_MS)
}

/** Only the bundle's sources trigger a rebuild; public/ is served in place, so needs none. */
function watchSources(): void {
  watch(ROOT, (_event, name) => {
    if (name === 'index.html') scheduleRebuild()
  })
  watch(SRC, { recursive: true }, scheduleRebuild)
}

function notFound(): Response {
  return new Response('Not found', { status: 404, headers: HEADERS })
}

function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { ...HEADERS, Location: location } })
}

function brokenBuild(error: string): Response {
  const page = `<!doctype html><title>Build failed</title><pre>${escapeHtml(error)}</pre>`
  return new Response(page, { status: 500, headers: HTML_HEADERS })
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

/** Resolves a site-relative path inside `root`, or null when it would leave `root`. */
function inside(root: string, sitePath: string): string | null {
  const path = resolve(root, sitePath)
  if (path !== root && !path.startsWith(root + sep)) return null
  return path
}

/** The first file or folder the site-relative path names in dist/, then public/. */
function locate(sitePath: string): { path: string; stat: Stats } | null {
  for (const root of SERVED) {
    const path = inside(root, sitePath)
    if (path === null) continue
    const stat = statSync(path, { throwIfNoEntry: false })
    if (stat !== undefined) return { path, stat }
  }
  return null
}

/** Bun answers Range requests (206/416) itself when the body is a Bun.file. */
function serveFile(path: string): Response {
  return new Response(Bun.file(path), { headers: HEADERS })
}

function handle(request: Request): Response {
  const { pathname, search } = new URL(request.url)
  const navigation = request.headers.get('Accept')?.includes('text/html') === true
  if (buildError !== null && navigation) return brokenBuild(buildError)
  if (pathname === BASE.slice(0, -1)) return redirect(BASE + search)
  if (!pathname.startsWith(BASE)) return notFound()
  // Malformed paths (a bad %-escape, a NUL byte) throw here; the error handler answers 404.
  const found = locate(decodeURIComponent(pathname.slice(BASE.length)))
  if (found === null) return notFound()
  if (!found.stat.isDirectory()) return serveFile(found.path)
  if (!pathname.endsWith('/')) return redirect(pathname + '/' + search)
  const index = join(found.path, 'index.html')
  return existsSync(index) ? serveFile(index) : notFound()
}

function tls(): { cert: Bun.BunFile; key: Bun.BunFile } | undefined {
  if (TLS_CERT === null || TLS_KEY === null) return undefined
  return { cert: Bun.file(TLS_CERT), key: Bun.file(TLS_KEY) }
}

const secure = tls()
await rebuild()
watchSources()
Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  tls: secure,
  development: false,
  fetch: handle,
  error: notFound,
})
const scheme = secure === undefined ? 'http' : 'https'
console.log(`[dev] serving dist/ at ${scheme}://localhost:${PORT}${BASE} (all interfaces)`)
