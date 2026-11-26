// Loads the pool with SentenceSign's `Tuning` made to throw on any read, then reads a phrase's id
// (which does read it), and prints what happened: run by ../loads.test.ts in its own process.
import { plugin } from 'bun'
import { join } from 'node:path'

plugin({
  name: 'sign-tuning-trap',
  setup(build) {
    build.onLoad({ filter: /\/src\/game\/reading\/sentenceSign\.ts$/ }, () => ({
      contents: `export * from ${JSON.stringify(join(import.meta.dir, 'signTuningTrap.ts'))}`, loader: 'ts',
    }))
  },
})

const out: string[] = []
const Phrases = await import('../../../../src/game/pool/phrases')
await import('../../../../src/game/pool/phrasePool')
await import('../../../../src/game/pool/phraseWords')
await import('../../../../src/game/pool/pictureGallery')
out.push(`loaded ${Phrases.all.length}`)
try {
  out.push(`id ${Phrases.all[0].id}`)
} catch (error) {
  out.push(`id: ${(error as Error).message}`)
}
console.log(JSON.stringify(out))
