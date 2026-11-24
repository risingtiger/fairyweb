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
