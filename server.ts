// Local dev and preview server: builds dist/ and rebuilds it when src/ or index.html change, and
// serves dist/ with public/ behind it, in place (a copy of public/ per rebuild is far too slow).
// PORT (default 3000) picks the port; BASE (e.g. /fairyweb/) mounts the site under a sub-path the
// way GitHub Pages does; `--https` or HTTPS=1 serves over HTTPS (using ~/.fairyweb/{cert,key}.pem
// if present, or an auto-generated self-signed certificate); TLS_CERT and TLS_KEY (PEM file paths)
// override the certificate directly. Stateless: no cookies and no request logging.

import { accessSync, chmodSync, constants, existsSync, mkdirSync, readFileSync, statSync, watch, writeFileSync, type Stats } from 'node:fs'
import { homedir, hostname, networkInterfaces, tmpdir, type NetworkInterfaceInfo } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { build, DIST, PUBLIC } from './scripts/build'

const ROOT = import.meta.dir
const SRC = join(ROOT, 'src')
const PORT = Number(process.env.PORT ?? 3000)
const BASE = withSlashes(process.env.BASE ?? '/')
const TLS_CERT = process.env.TLS_CERT ?? null
const TLS_KEY = process.env.TLS_KEY ?? null
const TLS_DIR = process.env.TLS_DIR ?? null
const HTTPS_FLAG = process.argv.includes('--https') || /^(1|true|yes)$/i.test(process.env.HTTPS ?? '')
const DEBOUNCE_MS = 100
const SELF_SIGNED_MAX_AGE_MS = 300 * 24 * 60 * 60 * 1000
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

export type TlsConfig = {
  cert: Bun.BunFile
  key: Bun.BunFile
  certPath: string
  selfSigned: boolean
}

export type TlsOptions = {
  https: boolean
  certPath: string | null
  keyPath: string | null
  ips: string[]
  host?: string
  tlsDir?: string | null
}

/** External IPv4 addresses on this machine, preferring Wi-Fi/Ethernet (`en*`) first. */
export function lanAddresses(
  interfaces: Record<string, NetworkInterfaceInfo[] | undefined> = networkInterfaces(),
): string[] {
  const preferred: string[] = []
  const other: string[] = []
  for (const [name, entries] of Object.entries(interfaces)) {
    if (entries === undefined) continue
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue
      const bucket = name.startsWith('en') ? preferred : other
      if (!bucket.includes(entry.address)) bucket.push(entry.address)
    }
  }
  return [...preferred, ...other]
}

/** Builds the X.509 subjectAltName list for localhost, this machine's hostname, and its LAN IPs. */
export function buildSan(ips: string[], host = hostname()): string {
  const entries = ['DNS:localhost', 'IP:127.0.0.1', 'IP:::1']
  const cleanHost = host.trim()
  if (/^[A-Za-z0-9.-]+$/.test(cleanHost) && cleanHost.toLowerCase() !== 'localhost') {
    entries.push(`DNS:${cleanHost}`)
  }
  for (const ip of [...new Set(ips)].sort()) entries.push(`IP:${ip}`)
  return entries.join(',')
}

function isWritableDir(dir: string): boolean {
  try {
    mkdirSync(dir, { recursive: true })
    accessSync(dir, constants.W_OK)
    return true
  } catch {
    return false
  }
}

function defaultTlsDir(): string {
  if (TLS_DIR !== null) return TLS_DIR
  const homeDir = join(homedir(), '.fairyweb')
  if (isWritableDir(homeDir)) return homeDir
  return join(tmpdir(), 'fairyweb-tls')
}

function canReuseSelfSigned(certPath: string, keyPath: string, sanPath: string, san: string): boolean {
  if (!existsSync(certPath) || !existsSync(keyPath) || !existsSync(sanPath)) return false
  if (readFileSync(sanPath, 'utf8').trim() !== san) return false
  const stat = statSync(certPath, { throwIfNoEntry: false })
  return stat !== undefined && Date.now() - stat.mtimeMs < SELF_SIGNED_MAX_AGE_MS
}

/**
 * Generates (or reuses) a 365-day self-signed RSA-2048/SHA-256 certificate valid for localhost and
 * the machine's current LAN IPs. Regenerates automatically if the LAN IPs change.
 */
export function ensureSelfSignedCert(dir: string, ips: string[], host = hostname()): TlsConfig {
  mkdirSync(dir, { recursive: true })
  const certPath = join(dir, 'self-signed-cert.pem')
  const keyPath = join(dir, 'self-signed-key.pem')
  const sanPath = join(dir, 'self-signed-san.txt')
  const san = buildSan(ips, host)
  if (canReuseSelfSigned(certPath, keyPath, sanPath, san)) {
    return { cert: Bun.file(certPath), key: Bun.file(keyPath), certPath, selfSigned: true }
  }
  const run = Bun.spawnSync(
    [
      'openssl',
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-sha256',
      '-days',
      '365',
      '-subj',
      '/CN=fairyweb',
      '-addext',
      'basicConstraints=critical,CA:FALSE',
      '-addext',
      'keyUsage=critical,digitalSignature,keyEncipherment',
      '-addext',
      'extendedKeyUsage=serverAuth',
      '-addext',
      `subjectAltName=${san}`,
      '-keyout',
      keyPath,
      '-out',
      certPath,
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  )
  if (run.exitCode !== 0) {
    throw new Error(`openssl failed to generate a self-signed certificate:\n${run.stderr.toString().trim()}`)
  }
  chmodSync(keyPath, 0o600)
  writeFileSync(sanPath, `${san}\n`)
  return { cert: Bun.file(certPath), key: Bun.file(keyPath), certPath, selfSigned: true }
}

/** Resolves explicit TLS_CERT/TLS_KEY, existing ~/.fairyweb/{cert,key}.pem, or a self-signed cert. */
export function resolveTls(options: TlsOptions): TlsConfig | null {
  const { https, certPath, keyPath, ips, host = hostname(), tlsDir = null } = options
  if (certPath !== null || keyPath !== null) {
    if (certPath === null || keyPath === null) {
      throw new Error('Set both TLS_CERT and TLS_KEY to use a custom certificate')
    }
    return { cert: Bun.file(certPath), key: Bun.file(keyPath), certPath, selfSigned: false }
  }
  if (!https) return null
  const dir = tlsDir ?? defaultTlsDir()
  const customCert = join(dir, 'cert.pem')
  const customKey = join(dir, 'key.pem')
  if (existsSync(customCert) && existsSync(customKey)) {
    return { cert: Bun.file(customCert), key: Bun.file(customKey), certPath: customCert, selfSigned: false }
  }
  return ensureSelfSignedCert(dir, ips, host)
}

function logBanner(scheme: 'http' | 'https', ips: string[], secure: TlsConfig | null): void {
  console.log('[dev] serving dist/')
  console.log(`  local:   ${scheme}://localhost:${PORT}${BASE}`)
  if (ips.length === 0) {
    console.log('  network: (no external IPv4 address found)')
  } else {
    for (const ip of ips) console.log(`  network: ${scheme}://${ip}:${PORT}${BASE}`)
  }
  if (secure === null) return
  if (secure.selfSigned) {
    console.log(`  tls:     self-signed (${secure.certPath})`)
    console.log('  ipad:    open the network URL in Safari and accept the certificate warning')
  } else {
    console.log(`  tls:     ${secure.certPath}`)
  }
}

async function start(): Promise<void> {
  const ips = lanAddresses()
  const secure = resolveTls({ https: HTTPS_FLAG, certPath: TLS_CERT, keyPath: TLS_KEY, ips })
  await rebuild()
  watchSources()
  Bun.serve({
    port: PORT,
    hostname: '0.0.0.0',
    tls: secure === null ? undefined : { cert: secure.cert, key: secure.key },
    development: false,
    fetch: handle,
    error: notFound,
  })
  logBanner(secure === null ? 'http' : 'https', ips, secure)
}

if (import.meta.main) await start()
