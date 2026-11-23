// The build record (scripts/assets/record.json, committed): for every file the pipeline wrote, the
// master it came from, the master's hash, the recipe (settings + encoder versions + pipeline code)
// and the output's own hash. A task whose outputs all match is skipped.

export type Entry = { source: string; sourceHash: string; recipe: string; hash: string }
export type BuildRecord = { [output: string]: Entry }

export function sha256(bytes: Uint8Array | string): string {
  return new Bun.CryptoHasher('sha256').update(bytes).digest('hex')
}

export async function load(path: string): Promise<BuildRecord> {
  const file = Bun.file(path)
  if (!(await file.exists())) return {}
  return (await file.json()) as BuildRecord
}

/** Sorted by output path, one entry per line, so diffs stay readable. */
export function serialize(record: BuildRecord): string {
  const lines = Object.keys(record).sort().map((key) => `  ${JSON.stringify(key)}: ${JSON.stringify(record[key])}`)
  return `{\n${lines.join(',\n')}\n}\n`
}

/** True when `output` was made from these source bytes with this recipe and is unchanged on disk. */
export async function isCurrent(record: BuildRecord, output: string, outputPath: string, sourceHash: string,
                                recipe: string): Promise<boolean> {
  const entry = record[output]
  if (entry === undefined || entry.sourceHash !== sourceHash || entry.recipe !== recipe) return false
  const file = Bun.file(outputPath)
  if (!(await file.exists())) return false
  return sha256(await file.bytes()) === entry.hash
}
