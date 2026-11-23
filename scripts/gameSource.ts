// Reads the game's TypeScript modules (src/game, src/hud, src/app) well enough for the module map
// (scripts/gameModules.ts) and the convention checks (scripts/gameConventions.ts): a small lexer,
// each module's imports and exports, and which imported names its top-level code reads while the
// module loads (the uses that can hit a temporal dead zone in an import cycle).
//
// It is not a TypeScript parser. It leans on the code base's formatting (docs/PORTING.md): a
// function body's `{` ends its line, an arrow returning an object literal wraps it in parentheses.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

export const ROOT = resolve(import.meta.dir, '..')
/** The folders the game's modules live in (the engine is documented on its own). */
export const GAME_DIRS = ['src/game', 'src/hud', 'src/app']

// MARK: - Lexer

export type TokenKind = 'ident' | 'punct' | 'string' | 'template' | 'number' | 'comment' | 'regex'
export type Token = { kind: TokenKind; text: string; start: number; end: number; line: number }

const PUNCT3 = ['===', '!==', '**=', '...', '>>>', '<<=', '>>=', '&&=', '||=', '??=']
const PUNCT2 = ['=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=',
  '&=', '|=', '^=', '<<', '>>', '**']
const REGEX_AFTER = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '&&', '||', '??', '=>',
  'return', 'typeof', '+', '-', '*', '%', '<', '>', '==', '===', '!=', '!==', 'case'])

function isIdentStart(c: string): boolean {
  return /[A-Za-z_$]/.test(c)
}

function isIdentPart(c: string): boolean {
  return /[A-Za-z0-9_$]/.test(c)
}

/** Splits TypeScript source into tokens. Template literals are one token each, but the
 *  expressions inside `${…}` are lexed as code (so renames and uses inside them are seen). */
export function lex(src: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  let line = 1
  // Brace depth inside each open `${` of a template literal.
  const templateStack: number[] = []
  const push = (kind: TokenKind, start: number, end: number, startLine: number): void => {
    tokens.push({ kind, text: src.slice(start, end), start, end, line: startLine })
  }
  const lastSignificant = (): Token | undefined => {
    for (let k = tokens.length - 1; k >= 0; k--) if (tokens[k]!.kind !== 'comment') return tokens[k]
    return undefined
  }
  const scanTemplate = (from: number): number => {
    // From just after a '`' or a template's closing '}', to just after the closing '`' or '${'.
    let j = from
    while (j < src.length) {
      const c = src[j]!
      if (c === '\\') {
        j += 2
        continue
      }
      if (c === '\n') line++
      if (c === '`') return j + 1
      if (c === '$' && src[j + 1] === '{') {
        templateStack.push(0)
        return j + 2
      }
      j++
    }
    return j
  }
  while (i < src.length) {
    const c = src[i]!
    if (c === '\n') {
      line++
      i++
      continue
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      i++
      continue
    }
    const startLine = line
    if (c === '/' && src[i + 1] === '/') {
      const end = src.indexOf('\n', i)
      const stop = end < 0 ? src.length : end
      push('comment', i, stop, startLine)
      i = stop
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2)
      const stop = end < 0 ? src.length : end + 2
      for (let k = i; k < stop; k++) if (src[k] === '\n') line++
      push('comment', i, stop, startLine)
      i = stop
      continue
    }
    if (c === '"' || c === "'") {
      let j = i + 1
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1
      push('string', i, j + 1, startLine)
      i = j + 1
      continue
    }
    if (c === '`') {
      const end = scanTemplate(i + 1)
      push('template', i, end, startLine)
      i = end
      continue
    }
    if (c === '}' && templateStack.length > 0 && templateStack[templateStack.length - 1] === 0) {
      templateStack.pop()
      const end = scanTemplate(i + 1)
      push('template', i, end, startLine)
      i = end
      continue
    }
    if (isIdentStart(c)) {
      let j = i + 1
      while (j < src.length && isIdentPart(src[j]!)) j++
      push('ident', i, j, startLine)
      i = j
      continue
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let j = i + 1
      while (j < src.length && /[0-9A-Za-z_.]/.test(src[j]!)) j++
      push('number', i, j, startLine)
      i = j
      continue
    }
    if (c === '/') {
      const prev = lastSignificant()
      const regexAllowed = prev === undefined || REGEX_AFTER.has(prev.text)
      if (regexAllowed) {
        let j = i + 1
        let inClass = false
        while (j < src.length) {
          const d = src[j]!
          if (d === '\\') {
            j += 2
            continue
          }
          if (d === '[') inClass = true
          if (d === ']') inClass = false
          if (d === '/' && !inClass) break
          j++
        }
        j++
        while (j < src.length && /[a-z]/.test(src[j]!)) j++
        push('regex', i, j, startLine)
        i = j
        continue
      }
    }
    const three = src.slice(i, i + 3)
    const two = src.slice(i, i + 2)
    const width = PUNCT3.includes(three) ? 3 : PUNCT2.includes(two) ? 2 : 1
    if (templateStack.length > 0 && c === '{') templateStack[templateStack.length - 1]! += 1
    if (templateStack.length > 0 && c === '}') templateStack[templateStack.length - 1]! -= 1
    push('punct', i, i + width, startLine)
    i += width
  }
  return tokens
}

/** The tokens without comments. */
export function code(tokens: Token[]): Token[] {
  return tokens.filter((t) => t.kind !== 'comment')
}

// MARK: - Files

/** Every `.ts` file under `dir` (absolute paths, sorted). */
export function tsFiles(dir: string): string[] {
  const out: string[] = []
  const walk = (d: string): void => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (name.endsWith('.ts')) out.push(p)
    }
  }
  walk(dir)
  return out
}

/** Every game module (src/game, src/hud, src/app), paths relative to the repository. */
export function gameModules(): string[] {
  return GAME_DIRS.flatMap((d) => tsFiles(join(ROOT, d))).map((p) => relative(ROOT, p))
}

// MARK: - Imports and exports

export type Import = {
  /** The imported module, relative to the repository, with `.ts`. */
  module: string
  /** `import type …`: erased, never evaluated. */
  typeOnly: boolean
  /** `import * as X`: X; null for named imports. */
  namespace: string | null
  /** Named imports: local name → imported name, and whether each is `type`-only. */
  named: { local: string; imported: string; typeOnly: boolean }[]
  line: number
  /** Where the whole statement sits in the source. */
  start: number
  end: number
}

export type Export = { name: string; kind: 'type' | 'const' | 'let' | 'function' }

export type Module = {
  path: string
  src: string
  tokens: Token[]
  imports: Import[]
  exports: Export[]
}

function resolveImport(from: string, spec: string): string {
  if (!spec.startsWith('.')) return spec
  return relative(ROOT, resolve(ROOT, dirname(from), spec)) + '.ts'
}

/** The module's import statements (the code base has no side-effect-only or default imports). */
export function parseImports(path: string, tokens: Token[]): Import[] {
  const t = code(tokens)
  const out: Import[] = []
  for (let k = 0; k < t.length; k++) {
    if (t[k]!.text !== 'import' || (k > 0 && t[k - 1]!.text === '.')) continue
    if (t[k + 1]?.text === '(') continue // dynamic import
    const start = t[k]!.start
    const line = t[k]!.line
    let j = k + 1
    let typeOnly = false
    if (t[j]!.text === 'type' && t[j + 1]!.text !== ',' && t[j + 1]!.text !== 'from') {
      typeOnly = true
      j++
    }
    let namespace: string | null = null
    const named: Import['named'] = []
    if (t[j]!.text === '*') {
      namespace = t[j + 2]!.text
      j += 3
    } else if (t[j]!.text === '{') {
      j++
      while (t[j]!.text !== '}') {
        let specType = false
        if (t[j]!.text === 'type' && t[j + 1]!.kind === 'ident' && t[j + 1]!.text !== 'as') {
          specType = true
          j++
        }
        const imported = t[j]!.text
        let local = imported
        j++
        if (t[j]!.text === 'as') {
          local = t[j + 1]!.text
          j += 2
        }
        named.push({ local, imported, typeOnly: typeOnly || specType })
        if (t[j]!.text === ',') j++
      }
      j++
    }
    if (t[j]!.text !== 'from') continue
    const spec = t[j + 1]!.text.slice(1, -1)
    out.push({ module: resolveImport(path, spec), typeOnly, namespace, named, line, start, end: t[j + 1]!.end })
    k = j + 1
  }
  return out
}

/** The module's exported declarations, by kind. */
export function parseExports(tokens: Token[]): Export[] {
  const t = code(tokens)
  const out: Export[] = []
  for (let k = 0; k < t.length - 2; k++) {
    if (t[k]!.text !== 'export') continue
    let j = k + 1
    if (t[j]!.text === 'async') j++
    const kw = t[j]!.text
    if (kw === 'type' || kw === 'const' || kw === 'let' || kw === 'function') {
      out.push({ name: t[j + 1]!.text, kind: kw })
    }
  }
  return out
}

const cache = new Map<string, Module>()

/** Reads and analyses a module (cached per run). `path` is relative to the repository. */
export function readModule(path: string): Module {
  const hit = cache.get(path)
  if (hit !== undefined) return hit
  const src = readFileSync(join(ROOT, path), 'utf8')
  const tokens = lex(src)
  const mod: Module = { path, src, tokens, imports: parseImports(path, tokens), exports: parseExports(tokens) }
  cache.set(path, mod)
  return mod
}

// MARK: - Top-level code

/**
 * Marks which code tokens run while the module loads: true for top-level code, false inside a
 * function or method body, an arrow function, or a type declaration (`type X = …`, erased).
 */
export function loadTimeMask(t: Token[]): boolean[] {
  const mask = new Array<boolean>(t.length).fill(true)
  // Each open bracket remembers whether it began a deferred region (a function body).
  const stack: { char: string; deferredBody: boolean }[] = []
  let deferred = 0
  // Arrows with an expression body: the bracket depth they end at.
  const arrowDepths: number[] = []
  let typeDecl = false
  let typeDepth = 0
  let pendingBody = false
  let parenAfterFunction = false
  let parenDepthAtFunction = -1
  for (let k = 0; k < t.length; k++) {
    const tok = t[k]!
    const text = tok.text
    // End arrow expression bodies.
    while (arrowDepths.length > 0) {
      const d = arrowDepths[arrowDepths.length - 1]!
      const closes = tok.kind === 'punct' && (text === ')' || text === ']' || text === '}') && stack.length === d
      const sep = tok.kind === 'punct' && (text === ',' || text === ';') && stack.length === d
      const nextStatement = d === 0 && tok.line > t[k - 1]!.line && tok.kind === 'ident'
        && ['export', 'import', 'const', 'let', 'function', 'type'].includes(text)
      if (!(closes || sep || nextStatement)) break
      arrowDepths.pop()
      deferred--
    }
    if (typeDecl) {
      mask[k] = false
      if (text === '{' || text === '(' || text === '[' || text === '<') typeDepth++
      if (text === '}' || text === ')' || text === ']' || text === '>') typeDepth--
      const next = t[k + 1]
      const ends = typeDepth <= 0 && (next === undefined || (next.line > tok.line && next.kind === 'ident'
        && ['export', 'import', 'const', 'let', 'function', 'type'].includes(next.text)))
      if (ends) typeDecl = false
      continue
    }
    if (stack.length === 0 && deferred === 0 && text === 'type' && t[k + 1]?.kind === 'ident' && (k === 0
      || t[k - 1]!.text === 'export' || t[k - 1]!.line < tok.line)) {
      typeDecl = true
      typeDepth = 0
      mask[k] = false
      continue
    }
    mask[k] = deferred === 0
    if (text === 'function' && tok.kind === 'ident') {
      parenAfterFunction = true
      parenDepthAtFunction = stack.length
    }
    if (text === '(') {
      // A function's parameter list: its defaults are evaluated per call, not at load.
      const params = parenAfterFunction && stack.length === parenDepthAtFunction
      stack.push({ char: '(', deferredBody: params })
      if (params) deferred++
      continue
    }
    if (text === ')') {
      const top = stack.pop()
      if (top?.deferredBody) deferred--
      if (parenAfterFunction && stack.length === parenDepthAtFunction) {
        parenAfterFunction = false
        pendingBody = true
      }
      continue
    }
    if (text === '[') {
      stack.push({ char: '[', deferredBody: false })
      continue
    }
    if (text === ']') {
      stack.pop()
      continue
    }
    if (text === '=>') {
      if (t[k + 1]?.text === '{') {
        pendingBody = true
        continue
      }
      deferred++
      arrowDepths.push(stack.length)
      continue
    }
    if (text === '{') {
      const next = t[k + 1]
      const bodyLike = next !== undefined && (next.line > tok.line || next.text === '}')
      const isBody = pendingBody && bodyLike
      if (isBody) pendingBody = false
      // A method in an object literal: `name(…) {` (the parameter list just closed).
      const method = !isBody && t[k - 1]?.text === ')' && bodyLike && !pendingBody
      const opens = isBody || method
      stack.push({ char: '{', deferredBody: opens })
      if (opens) deferred++
      continue
    }
    if (text === '}') {
      const top = stack.pop()
      if (top?.deferredBody) deferred--
      continue
    }
  }
  return mask
}

export type LoadUse = {
  /** The module read at load time. */
  module: string
  /** The member read (`Npc.Tuning` → Tuning). */
  member: string
  line: number
  /** It is called (`X.f(…)`), not just read. */
  call: boolean
}

/** What the module's top-level code reads from the value exports of the modules it imports. */
export function loadTimeUses(mod: Module): LoadUse[] {
  const t = code(mod.tokens)
  const mask = loadTimeMask(t)
  const valueNs = new Map<string, string>()
  const valueNamed = new Map<string, { module: string; imported: string }>()
  for (const imp of mod.imports) {
    if (imp.typeOnly || !imp.module.endsWith('.ts')) continue
    if (imp.namespace !== null) valueNs.set(imp.namespace, imp.module)
    for (const n of imp.named) if (!n.typeOnly) valueNamed.set(n.local, { module: imp.module, imported: n.imported })
  }
  const inImport = (tok: Token): boolean => mod.imports.some((imp) => tok.start >= imp.start && tok.end <= imp.end)
  const out: LoadUse[] = []
  for (let k = 0; k < t.length; k++) {
    if (!mask[k] || t[k]!.kind !== 'ident' || inImport(t[k]!)) continue
    if (k > 0 && (t[k - 1]!.text === '.' || t[k - 1]!.text === '?.')) continue
    const ns = valueNs.get(t[k]!.text)
    if (ns !== undefined && t[k + 1]?.text === '.') {
      const member = t[k + 2]!.text
      const target = readModule(ns)
      const exp = target.exports.find((e) => e.name === member)
      if (exp === undefined || exp.kind === 'type') continue
      out.push({ module: ns, member, line: t[k]!.line, call: t[k + 3]?.text === '(' })
      continue
    }
    const named = valueNamed.get(t[k]!.text)
    if (named === undefined) continue
    // Skip object keys (`tree: …`) and type positions are not possible for value names.
    if (t[k + 1]?.text === ':' && (t[k - 1]?.text === '{' || t[k - 1]?.text === ',')) continue
    out.push({ module: named.module, member: named.imported, line: t[k]!.line, call: t[k + 1]?.text === '(' })
  }
  return out
}

// MARK: - The value-import graph

/** Module → the game modules it imports for their values (type-only imports are erased). */
export function valueGraph(paths: string[]): Map<string, string[]> {
  const g = new Map<string, string[]>()
  for (const p of paths) {
    const deps = readModule(p).imports
      .filter((imp) => !imp.typeOnly && (imp.namespace !== null || imp.named.some((n) => !n.typeOnly)))
      .map((imp) => imp.module)
      .filter((m) => paths.includes(m))
    g.set(p, [...new Set(deps)])
  }
  return g
}

/** Strongly connected components with more than one module (or a self-import): the import cycles. */
export function cycles(g: Map<string, string[]>): string[][] {
  let index = 0
  const idx = new Map<string, number>()
  const low = new Map<string, number>()
  const onStack = new Set<string>()
  const stack: string[] = []
  const out: string[][] = []
  const visit = (v: string): void => {
    idx.set(v, index)
    low.set(v, index)
    index++
    stack.push(v)
    onStack.add(v)
    for (const w of g.get(v) ?? []) {
      if (!idx.has(w)) {
        visit(w)
        low.set(v, Math.min(low.get(v)!, low.get(w)!))
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, idx.get(w)!))
      }
    }
    if (low.get(v) !== idx.get(v)) return
    const scc: string[] = []
    for (;;) {
      const w = stack.pop()!
      onStack.delete(w)
      scc.push(w)
      if (w === v) break
    }
    if (scc.length > 1 || (g.get(v) ?? []).includes(v)) out.push(scc.sort())
  }
  for (const v of [...g.keys()].sort()) if (!idx.has(v)) visit(v)
  return out
}
