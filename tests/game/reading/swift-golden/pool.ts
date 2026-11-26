// The reading pool's sentences, read from the Swift source (Game/Pool/Phrases.swift): every quoted
// string outside a comment that is capitalised words separated by spaces (the phrases' word orders).
// Used only to build the golden scenarios while the pool's own data is not ported.
export function poolSentences(swift: string): string[] {
  const out: string[] = []
  for (const line of swift.split('\n')) {
    if (line.trim().startsWith('//')) continue
    for (const m of line.matchAll(/"([^"\\]*)"/g)) if (/^[A-Z]\S*( \S+)+$/.test(m[1])) out.push(m[1])
  }
  return out
}

/** The toy phrases (`toy(difficulty, L(shape: .ball, color: .pink, big: true), "A Big Pink Ball", …)`), in
 *  the pool's order: each look (as ThingLook's fields) and whether its first word order names the
 *  colour (Phrases.swift's `named`, which picks the near misses). */
export function toyPhrases(swift: string): { look: Record<string, string | boolean>; namesColor: boolean; text: string }[] {
  const out: { look: Record<string, string | boolean>; namesColor: boolean; text: string }[] = []
  for (const m of swift.matchAll(/toy\(\d+, L\(([^)]*)\),\s*"([^"]+)"/g)) {
    const look: Record<string, string | boolean> = {}
    for (const part of m[1].split(',')) {
      const [key, value] = part.split(':').map((s) => s.trim())
      look[key] = value.startsWith('.') ? value.slice(1) : value === 'true'
    }
    const color = look.color as string
    out.push({ look, namesColor: m[2].split(' ').some((w) => w.toLowerCase() === color), text: m[2] })
  }
  return out
}
