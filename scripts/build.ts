// Bundles index.html (and everything it links) into dist/ for GitHub Pages and the dev server.
// Every URL in the output is relative, so the site works at / and under /<repo>/.

import { cp, mkdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(import.meta.dir, '..')
export const DIST = join(ROOT, 'dist')
const PUBLIC = join(ROOT, 'public')
const BASIS = join(ROOT, 'node_modules/three/examples/jsm/libs/basis')
const BASIS_FILES = ['basis_transcoder.js', 'basis_transcoder.wasm']

/** Rebuilds dist/ from scratch. Throws (with Bun's diagnostics) when bundling fails. */
export async function build(): Promise<Bun.BuildArtifact[]> {
  await rm(DIST, { recursive: true, force: true })
  const result = await Bun.build({
    entrypoints: [join(ROOT, 'index.html')],
    outdir: DIST,
    target: 'browser',
    splitting: true,
    minify: true,
    sourcemap: 'linked',
    naming: { chunk: '[name]-[hash].[ext]', asset: '[name]-[hash].[ext]' },
  })
  await copyPublic()
  await copyBasis()
  await Bun.write(join(DIST, '.nojekyll'), '')
  return result.outputs
}

async function copyPublic(): Promise<void> {
  // NOTE: public/ only exists once it holds files (git keeps no empty folders).
  if (!existsSync(PUBLIC)) return
  await cp(PUBLIC, DIST, { recursive: true })
}

async function copyBasis(): Promise<void> {
  const target = join(DIST, 'vendor/basis')
  await mkdir(target, { recursive: true })
  for (const name of BASIS_FILES) await cp(join(BASIS, name), join(target, name))
}

function report(outputs: Bun.BuildArtifact[]): void {
  for (const output of outputs) {
    const kb = (output.size / 1024).toFixed(1).padStart(8)
    console.log(`${kb} kB  ${relative(ROOT, output.path)}`)
  }
}

if (import.meta.main) report(await build())
