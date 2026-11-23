// Local dev and preview server: builds dist/, rebuilds on change, serves dist/ on all interfaces.
// PORT (default 3000) picks the port; BASE (e.g. /fairyweb/) mounts the site under a sub-path the
// way GitHub Pages does; TLS_CERT and TLS_KEY (PEM file paths) switch to HTTPS so a LAN device
// gets a secure context. Stateless: no cookies, no request logging, and nothing written but dist/
// and its staging folder dist.next/.

import { existsSync, statSync, watch, type FSWatcher } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { build, DIST } from './scripts/build'

const ROOT = import.meta.dir
const SRC = join(ROOT, 'src')
const PUBLIC = join(ROOT, 'public')
const PORT = Number(process.env.PORT ?? 3000)
const BASE = withSlashes(process.env.BASE ?? '/')
const TLS_CERT = process.env.TLS_CERT ?? null
const TLS_KEY = process.env.TLS_KEY ?? null
const DEBOUNCE_MS = 100
const HEADERS = { 'Cache-Control': 'no-cache' }
const HTML_HEADERS = { ...HEADERS, 'Content-Type': 'text/html;charset=utf-8' }

let pending: ReturnType<typeof setTimeout> | null = null
let queue = Promise.resolve()
let publicWatcher: FSWatcher | null = null
/** The latest build's error text, or null when the latest build succeeded. */
let buildError: string | null = null

function withSlashes(base: string): string {
  const trimmed = base.replace(/^\/+|\/+$/g, '')
  return trimmed === '' ? '/' : `/${trimmed}/`
}

async function rebuild(): Promise<void> {
  const started = performance.now()
  try {
    await build()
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

function watchPublic(): void {
  if (publicWatcher !== null || !existsSync(PUBLIC)) return
  publicWatcher = watch(PUBLIC, { recursive: true }, scheduleRebuild)
}

/** The root watch sees index.html change and public/ appear; src/ and public/ get their own. */
function watchSources(): void {
  watch(ROOT, (_event, name) => {
    if (name !== 'index.html' && name !== 'public') return
    watchPublic()
    scheduleRebuild()
  })
  watch(SRC, { recursive: true }, scheduleRebuild)
  watchPublic()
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

/** Maps a URL path below BASE to a path in dist/, or null when it would leave dist/. */
function fileFor(pathname: string): string | null {
  const path = resolve(DIST, decodeURIComponent(pathname.slice(BASE.length)))
  if (path !== DIST && !path.startsWith(DIST + sep)) return null
  return path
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
  const path = fileFor(pathname)
  if (path === null) return notFound()
  const stat = statSync(path, { throwIfNoEntry: false })
  if (stat === undefined) return notFound()
  if (!stat.isDirectory()) return serveFile(path)
  if (!pathname.endsWith('/')) return redirect(pathname + '/' + search)
  const index = join(path, 'index.html')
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
  // Malformed paths (a bad %-escape, a NUL byte) throw in fileFor; answer them like any miss.
  error: notFound,
})
const scheme = secure === undefined ? 'http' : 'https'
console.log(`[dev] serving dist/ at ${scheme}://localhost:${PORT}${BASE} (all interfaces)`)
