// Audio manifests (`sounds/sounds.json`, `music/tracks.json`) and credits name their files; the
// encoded files may have another extension, so every name is swapped for the encoded one. A
// manifest name with no master beside it stops the build: the game would ask for a missing file.

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

/** `renames` maps each audio file in the manifest's folder to its encoded name. */
export function rewrite(source: Uint8Array, name: string, renames: Record<string, string>): Uint8Array {
  const json = JSON.parse(new TextDecoder().decode(source)) as Json
  const rewritten = swapNames(json, name, renames)
  return new TextEncoder().encode(JSON.stringify(rewritten, null, 2) + '\n')
}

function swapNames(value: Json, name: string, renames: Record<string, string>): Json {
  if (typeof value === 'string') return swapName(value, name, renames)
  if (Array.isArray(value)) return value.map((item) => swapNames(item, name, renames))
  if (value === null || typeof value !== 'object') return value
  const out: { [key: string]: Json } = {}
  for (const [key, item] of Object.entries(value)) out[key] = swapNames(item, name, renames)
  return out
}

function swapName(text: string, name: string, renames: Record<string, string>): string {
  if (!/\.(wav|mp3|m4a|ogg|opus|flac)$/.test(text)) return text
  const renamed = renames[text]
  if (renamed === undefined) throw new Error(`${name} names "${text}", which is not beside it in assets-src/`)
  return renamed
}

/**
 * Credits text: every file name in `renames` (whole word, e.g. `jump-1.wav`) becomes its encoded
 * name. Other names (the sources a sound was cut from) stay as they are.
 */
export function rewriteCredits(source: Uint8Array, renames: Record<string, string>): Uint8Array {
  let text = new TextDecoder().decode(source)
  for (const [from, to] of Object.entries(renames)) {
    text = text.replace(new RegExp(`(?<![\\w.-])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w.-])`, 'g'), to)
  }
  return new TextEncoder().encode(text)
}
