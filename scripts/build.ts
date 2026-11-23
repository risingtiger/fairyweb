// Bundles index.html (and everything it links) into dist/ for GitHub Pages and the dev server.
// Every URL in the output is relative, so the site works at / and under /<repo>/.

import type { BunPlugin } from 'bun'
import { cp, mkdir, rename, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, join, relative } from 'node:path'

const ROOT = join(import.meta.dir, '..')
export const DIST = join(ROOT, 'dist')
export const PUBLIC = join(ROOT, 'public')
const THREE_WEBGPU = join(ROOT, 'node_modules/three/build/three.webgpu.js')
const BASIS = join(ROOT, 'node_modules/three/examples/jsm/libs/basis')
const BASIS_FILES = ['basis_transcoder.js', 'basis_transcoder.wasm']

/**
 * three's addons (KTX2Loader, …) import the bare specifier `three`, which pulls in
 * three.module.js and with it the unused WebGL renderer (~170 kB minified). three.webgpu.js
 * re-exports the same core, so the addons resolve to it instead.
 */
const threeIsWebGPU: BunPlugin = {
  name: 'three-is-webgpu',
  setup(builder) {
    builder.onResolve({ filter: /^three$/ }, () => ({ path: THREE_WEBGPU }))
  },
}

export type BuildOptions = {
  /** Where the site goes (default dist/). */
  outdir?: string
  /** Copy public/ into the output (default true). The dev server serves public/ in place. */
  copyPublic?: boolean
}

/**
 * Builds into a sibling `<outdir>.next/` and swaps it over `outdir` only when the build succeeds,
 * so a broken build leaves the last good one in place. Returns the bundled files' paths in
 * `outdir`; throws Bun's diagnostics on failure.
 */
export async function build(options: BuildOptions = {}): Promise<string[]> {
  const { outdir = DIST, copyPublic = true } = options
  const staging = `${outdir}.next`
  await rm(staging, { recursive: true, force: true })
  const result = await Bun.build({
    entrypoints: [join(ROOT, 'index.html')],
    outdir: staging,
    target: 'browser',
    splitting: true,
    minify: true,
    // Published on purpose: Safari only fetches them while Web Inspector is attached.
    sourcemap: 'linked',
    naming: { chunk: '[name]-[hash].[ext]', asset: '[name]-[hash].[ext]' },
    plugins: [threeIsWebGPU],
  })
  if (copyPublic) await copyPublicInto(staging)
  await copyBasis(staging)
  await rm(outdir, { recursive: true, force: true })
  await rename(staging, outdir)
  return result.outputs.map((output) => join(outdir, relative(staging, output.path)))
}

async function copyPublicInto(target: string): Promise<void> {
  // NOTE: public/ only exists once it holds files (git keeps no empty folders).
  if (!existsSync(PUBLIC)) return
  await cp(PUBLIC, target, { recursive: true, filter: (path) => basename(path) !== '.DS_Store' })
}

async function copyBasis(target: string): Promise<void> {
  const vendor = join(target, 'vendor/basis')
  await mkdir(vendor, { recursive: true })
  for (const name of BASIS_FILES) await cp(join(BASIS, name), join(vendor, name))
}

function report(paths: string[]): void {
  for (const path of paths) {
    const kb = (Bun.file(path).size / 1024).toFixed(1).padStart(8)
    console.log(`${kb} kB  ${relative(ROOT, path)}`)
  }
}

if (import.meta.main) report(await build())
