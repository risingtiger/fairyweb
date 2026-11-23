// The game's module conventions (docs/PORTING.md, docs/GAME-MODULES.md "Conventions"), checked over
// every module in src/game, src/hud and src/app. `bun scripts/gameConventions.ts` prints each check
// and its hits; tests/game/conventions.test.ts fails on any hit.
//
// Checks that need the Swift source (`create` where the Swift has an `init`, a wrapper for every
// protocol conformance) run only when ~/Code/fairywings is there (FAIRYWINGS overrides the path).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { code, gameModules, lex, loadTimeMask, readModule, type Module, type Token } from './gameSource'

export type Hit = { check: string; module: string; line: number; text: string }

/** Modules that port no Swift file: they are exempt from the header check. */
export const NOT_PORTS: Record<string, string> = {
  'src/app/main.ts': 'the page entry script (boots on import)',
  'src/game/notPorted.ts': 'the skeleton marker',
}
const isDemo = (path: string): boolean => path.startsWith('src/app/demo/')

/** Named imports allowed (PORTING §2: free functions by name; ENGINE-API spells Shape and Blend). */
export const NAMED_IMPORTS: Record<string, readonly string[] | '*'> = {
  'src/game/notPorted.ts': '*',
  'src/engine/core/math.ts': '*',
  'src/engine/core/closedRange.ts': ['closed'],
  'src/engine/core/rng.ts': ['spawnCount'],
  'src/engine/render/shape.ts': ['Shape', 'Blend'],
}

/** The Swift protocols ported as records of functions (or data), and the engine's. */
export const PROTOCOLS = [
  'CeremonyCharm', 'CeremonyOrbs', 'CeremonyPlayer', 'CeremonyWings', 'ClimbEvents', 'ClimbReadingEvents',
  'ClueCandidate', 'ClueStage', 'CourseEvents', 'ExitPlatformDrawer', 'LevelAutopilot', 'PerchPainter',
  'PhonicsEvents', 'PlayerEvents', 'Reactor', 'SoundPlayer', 'Story', 'StoryEvents', 'VoicePlayer', 'GameScene',
  'LevelCamera',
]

/** Functions named like a field on purpose: a protocol requirement a stored property satisfies in
 *  Swift (the engine's `FixedCamera.centre` field and `centre(c, out)` likewise). */
export const PROTOCOL_GETTERS: Record<string, string> = {
  'src/game/battle/battleCamera.ts:centre': 'LevelCamera.centre',
}

/** Stored optionals of these mutable value records are a kept record plus a `has…` flag (§4). */
const VALUE_RECORDS = ['Vec2', 'ClosedRange.ClosedRange', 'Camera.CameraView', 'Camera.CameraTarget', 'Span.Span']
/** Optional value fields that are immutable data, made at load and never written. */
export const IMMUTABLE_OPTIONALS: Record<string, string> = {
  'src/game/world/level.ts:playfield': 'level data, made once at load',
}

const pascal = (path: string): string => {
  const b = basename(path, '.ts')
  return b[0]!.toUpperCase() + b.slice(1)
}

// MARK: - Type declarations

type TypeDecl = { name: string; start: number; end: number }

/** The module's `type X = …` declarations: where each starts and ends (code-token indices). */
function typeDecls(t: Token[]): TypeDecl[] {
  const mask = loadTimeMask(t)
  const out: TypeDecl[] = []
  for (let k = 0; k < t.length; k++) {
    if (t[k]!.text !== 'type' || mask[k] || t[k + 1]?.kind !== 'ident') continue
    if (k > 0 && t[k - 1]!.text !== 'export' && t[k - 1]!.line === t[k]!.line) continue
    let e = k + 1
    while (e + 1 < t.length && !mask[e + 1] && !(t[e + 1]!.text === 'type' && t[e + 1]!.line > t[e]!.line)
      && !(t[e + 1]!.text === 'export' && t[e + 1]!.line > t[e]!.line)) e++
    out.push({ name: t[k + 1]!.text, start: k, end: e })
  }
  return out
}

function enclosingType(decls: TypeDecl[], k: number): string | null {
  for (const d of decls) if (k >= d.start && k <= d.end) return d.name
  return null
}

// MARK: - Exported functions

type Fn = { name: string; params: string[]; returns: string; line: number }

/** Exported functions with their parameter names and declared return type. */
export function exportedFunctions(mod: Module): Fn[] {
  const t = code(mod.tokens)
  const out: Fn[] = []
  for (let k = 0; k < t.length; k++) {
    if (t[k]!.text !== 'export' || t[k + 1]?.text !== 'function') continue
    const name = t[k + 2]!.text
    let j = k + 3
    if (t[j]!.text !== '(') continue
    let depth = 0
    const params: string[] = []
    let expectName = true
    for (; j < t.length; j++) {
      const x = t[j]!.text
      if (x === '(' || x === '[' || x === '{' || x === '<') depth++
      if (x === ')' || x === ']' || x === '}' || x === '>') depth--
      if (depth === 0) break
      if (depth === 1 && x === ',') {
        expectName = true
        continue
      }
      if (depth === 1 && expectName && t[j]!.kind === 'ident') {
        params.push(x)
        expectName = false
      }
    }
    let r = j + 1
    let returns = ''
    if (t[r]?.text === ':') {
      r++
      while (r < t.length && !(t[r]!.text === '{' && t[r + 1] !== undefined && (t[r + 1]!.line > t[r]!.line
        || t[r + 1]!.text === '}'))) {
        returns += (returns && /\w$/.test(returns) && /^\w/.test(t[r]!.text) ? ' ' : '') + t[r]!.text
        r++
      }
    }
    out.push({ name, params, returns, line: t[k]!.line })
  }
  return out
}

// MARK: - The checks

function checkHeader(mod: Module, hits: Hit[]): void {
  if (NOT_PORTS[mod.path] !== undefined || isDemo(mod.path)) return
  const lines = mod.src.split('\n')
  const header = /^\/\/ Port of FairyWings\/[A-Za-z/+]+\.swift( \([A-Za-z]+\))?$/
  if (!header.test(lines[0]!)) hits.push({ check: 'header', module: mod.path, line: 1, text: lines[0]! })
  const t = code(mod.tokens)
  const stubs = t.some((tok, k) => tok.text === 'notPorted' && t[k + 1]?.text === '(')
  const skeleton = /^\/\/ SKELETON: signatures only/.test(lines[1] ?? '')
  if (stubs && !skeleton) hits.push({ check: 'header', module: mod.path, line: 2, text: 'notPorted bodies but no SKELETON line' })
  if (!stubs && skeleton) hits.push({ check: 'header', module: mod.path, line: 2, text: 'SKELETON line but no notPorted body' })
}

function checkSyntax(mod: Module, hits: Hit[]): void {
  for (const tok of mod.tokens) {
    if (tok.kind === 'comment' && /@ts-(ignore|expect-error|nocheck)/.test(tok.text)) {
      hits.push({ check: 'syntax', module: mod.path, line: tok.line, text: tok.text.trim() })
    }
  }
  const t = code(mod.tokens)
  for (let k = 0; k < t.length; k++) {
    const x = t[k]!
    if (x.kind !== 'ident' || (k > 0 && (t[k - 1]!.text === '.' || t[k - 1]!.text === '?.'))) continue
    if (t[k + 1]?.text === ':' && x.text !== 'any') continue // a field named like a keyword
    const bad = x.text === 'any' || x.text === 'interface' || x.text === 'class' || x.text === 'enum'
      || x.text === 'namespace' || (x.text === 'default' && t[k - 1]?.text === 'export')
    if (bad) hits.push({ check: 'syntax', module: mod.path, line: x.line, text: x.text })
  }
}

function checkOptional(mod: Module, hits: Hit[]): void {
  const t = code(mod.tokens)
  const decls = typeDecls(t)
  // Load-time arguments (`*Parts`, `*Fields`, `*Options`) and JSON file shapes (`*File`: keys a
  // file may leave out) may have optional members.
  const allowed = (k: number): boolean => /(Parts|Fields|Options|File)$/.test(enclosingType(decls, k) ?? '')
  for (let k = 0; k < t.length; k++) {
    const x = t[k]!
    if (x.text === 'undefined' && x.kind === 'ident') {
      hits.push({ check: 'optional', module: mod.path, line: x.line, text: 'undefined' })
    }
    const optionalMember = x.text === '?' && t[k + 1]?.text === ':' && t[k - 1]?.kind === 'ident'
      && enclosingType(decls, k) !== null
    if (optionalMember && !allowed(k)) {
      hits.push({ check: 'optional', module: mod.path, line: x.line, text: `${t[k - 1]!.text}?:` })
    }
    if (x.text === 'Partial' && t[k + 1]?.text === '<' && !allowed(k)) {
      hits.push({ check: 'optional', module: mod.path, line: x.line, text: 'Partial<…> outside a *Parts/*Fields/*Options/*File type' })
    }
  }
}

function checkImports(mod: Module, hits: Hit[]): void {
  if (isDemo(mod.path)) return
  for (const imp of mod.imports) {
    const allowed = NAMED_IMPORTS[imp.module]
    for (const n of imp.named) {
      if (allowed === '*' || (allowed ?? []).includes(n.imported)) continue
      hits.push({ check: 'imports', module: mod.path, line: imp.line, text: `{ ${n.imported} } from ${imp.module}` })
    }
  }
}

function checkObjectMethods(mod: Module, hits: Hit[]): void {
  // `name(…) {` or `name(…): T {` at the start of a line inside an object literal, or a method
  // signature `name(…): T` inside a type.
  const lines = mod.src.split('\n')
  lines.forEach((line, i) => {
    if (/^\s+(async\s+)?[a-zA-Z]+\([^)]*\)(:\s*[^={]+)?\s*\{$/.test(line) && !/^\s*(if|for|while|switch|function)\b/.test(line)) {
      hits.push({ check: 'methods', module: mod.path, line: i + 1, text: line.trim() })
    }
    if (/^\s+[a-zA-Z]+\([^)]*\):\s*[^={]+$/.test(line) && !/^\s*(\*|\/\/)/.test(line)) {
      hits.push({ check: 'methods', module: mod.path, line: i + 1, text: line.trim() })
    }
  })
}

function checkMainType(mod: Module, hits: Hit[]): void {
  const create = exportedFunctions(mod).find((f) => f.name === 'create')
  if (create === undefined) return
  const main = pascal(mod.path)
  if (!mod.exports.some((e) => e.kind === 'type' && e.name === main)) {
    hits.push({ check: 'record', module: mod.path, line: create.line, text: `create but no type ${main}` })
    return
  }
  const r = create.returns.replace(/^Promise<(.*)>$/, '$1')
  if (r !== main && r !== `${main}|null`) {
    hits.push({ check: 'record', module: mod.path, line: create.line, text: `create returns ${create.returns}, not ${main}` })
  }
}

function checkWrappers(mod: Module, hits: Hit[]): void {
  const fns = exportedFunctions(mod)
  for (const f of fns) {
    const m = f.returns.match(/^(?:[A-Za-z]+\.)?([A-Za-z]+)$/)
    if (m === null || !PROTOCOLS.includes(m[1]!)) continue
    if (f.params.length !== 1) continue // makers (`best`, `make`, `makeCamera`, `featured`, `withDefaults`)
    const want = m[1]![0]!.toLowerCase() + m[1]!.slice(1)
    if (f.name === want || f.name.endsWith('WithDefaults') || f.name === 'withDefaults') continue
    if (/^(best|featured|targetCandidate)$/.test(f.name)) continue
    hits.push({ check: 'wrappers', module: mod.path, line: f.line, text: `${f.name}(…): ${f.returns} should be ${want}(…)` })
  }
  const isStory = fns.some((f) => f.name === 'story' && /^Story\.Story$/.test(f.returns))
  if (!isStory) return
  for (const name of ['fromStory', 'phaseNames', 'allPhases', 'phaseIndex']) {
    if (!mod.exports.some((e) => e.name === name)) hits.push({ check: 'wrappers', module: mod.path, line: 1, text: `a story without ${name}` })
  }
  const phaseNames = mod.exports.find((e) => e.name === 'phaseNames')
  if (phaseNames !== undefined && phaseNames.kind !== 'const') {
    hits.push({ check: 'wrappers', module: mod.path, line: 1, text: 'phaseNames must be the static const' })
  }
}

function checkOut(mod: Module, hits: Hit[]): void {
  for (const f of exportedFunctions(mod)) {
    const i = f.params.findIndex((p) => /^_?(out|into)$/.test(p))
    if (i < 0 || i === f.params.length - 1) continue
    // `setX(out, …)` fills a kept record from an init's arguments: the record comes first, like
    // the engine's `Color.set` and `ClosedRange.set`.
    if (i === 0 && /^set[A-Z]?/.test(f.name)) continue
    hits.push({ check: 'out', module: mod.path, line: f.line, text: `${f.name}(${f.params.join(', ')})` })
  }
}

function checkStoredOptionals(mod: Module, hits: Hit[]): void {
  const lines = mod.src.split('\n')
  const re = new RegExp(`^\\s+(readonly )?([a-zA-Z]+): (Readonly<)?(${VALUE_RECORDS.map((v) => v.replace('.', '\\.')).join('|')})>? \\| null$`)
  lines.forEach((line, i) => {
    const m = line.match(re)
    if (m === null) return
    if (IMMUTABLE_OPTIONALS[`${mod.path}:${m[2]}`] !== undefined) return
    hits.push({ check: 'optionals', module: mod.path, line: i + 1, text: `${line.trim()} (keep a record and a has… flag)` })
  })
}

/** A record field and a module function with the same name: a Swift label overload missing its label. */
function checkFieldNames(mod: Module, hits: Hit[]): void {
  const main = pascal(mod.path)
  const t = code(mod.tokens)
  const decl = typeDecls(t).find((d) => d.name === main)
  if (decl === undefined) return
  const fields = new Set<string>()
  let depth = 0
  for (let k = decl.start; k <= decl.end; k++) {
    const x = t[k]!.text
    if (x === '{' || x === '(' || x === '[' || x === '<') depth++
    if (x === '}' || x === ')' || x === ']' || x === '>') depth--
    if (depth === 1 && t[k]!.kind === 'ident' && (t[k + 1]?.text === ':' || t[k + 1]?.text === '?')
      && (t[k - 1]?.text === '{' || t[k - 1]?.text === 'readonly' || t[k - 1]!.line < t[k]!.line)) fields.add(x)
  }
  for (const f of exportedFunctions(mod)) {
    if (!fields.has(f.name) || PROTOCOL_GETTERS[`${mod.path}:${f.name}`] !== undefined) continue
    hits.push({ check: 'names', module: mod.path, line: f.line, text: `field and function both named ${f.name}` })
  }
}

// MARK: - Checks against the Swift

/** The Swift source folder, if it is on this machine. */
export function swiftRoot(): string | null {
  const root = process.env.FAIRYWINGS ?? join(homedir(), 'Code/fairywings')
  return existsSync(join(root, 'FairyWings/Game')) ? root : null
}

function swiftFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? swiftFiles(p) : n.endsWith('.swift') ? [p] : []
  })
}

/** Every Swift file of the game, the app and the HUD (path from the repository root → source). The
 *  app's folder may be missing from the working tree: then its files come from HEAD. */
function swiftSources(root: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const dir of ['FairyWings/Game', 'FairyWings/App', 'FairyWings/HUD']) {
    for (const path of swiftFiles(join(root, dir))) out.set(path.slice(root.length + 1), readFileSync(path, 'utf8'))
    if (existsSync(join(root, dir))) continue
    const list = Bun.spawnSync(['git', '-C', root, 'ls-tree', '-r', '--name-only', 'HEAD', dir]).stdout.toString()
    for (const file of list.split('\n').filter((f) => f.endsWith('.swift'))) {
      out.set(file, Bun.spawnSync(['git', '-C', root, 'show', `HEAD:${file}`]).stdout.toString())
    }
  }
  return out
}

type SwiftDecl = { file: string; kind: string; name: string; text: string; isPrivate: boolean }

/** Top-level Swift declarations (types and extensions) with their source text. */
function swiftDecls(root: string): SwiftDecl[] {
  const out: SwiftDecl[] = []
  for (const [file, src] of swiftSources(root)) {
    const t = code(lex(src))
    let depth = 0
    for (let k = 0; k < t.length; k++) {
      const x = t[k]!.text
      if (x === '{') depth++
      if (x === '}') depth--
      if (depth !== 0 || !['struct', 'enum', 'class', 'protocol', 'extension'].includes(x) || t[k + 1]?.kind !== 'ident') continue
      let j = k
      while (j < t.length && t[j]!.text !== '{') j++
      let d = 0
      let e = j
      for (; e < t.length; e++) {
        if (t[e]!.text === '{') d++
        if (t[e]!.text === '}' && --d === 0) break
      }
      const isPrivate = t.slice(Math.max(0, k - 3), k).some((y) => y.text === 'private' || y.text === 'fileprivate')
      out.push({ file, kind: x, name: t[k + 1]!.text, text: src.slice(t[k]!.start, t[e]!.end), isPrivate })
      k = e
    }
  }
  return out
}

/** The TS module that ports a Swift type, from the modules' headers. */
function portOf(type: string, file: string): string | null {
  for (const path of gameModules()) {
    const first = readModule(path).src.split('\n')[0]!
    if (first === `// Port of ${file} (${type})`) return path
  }
  for (const path of gameModules()) {
    const first = readModule(path).src.split('\n')[0]!
    if (first === `// Port of ${file}` && pascal(path) === type) return path
  }
  return null
}

/** The modules that port (part of) a Swift file. */
function modulesPorting(file: string): string[] {
  return gameModules().filter((path) => readModule(path).src.split('\n')[0]!.startsWith(`// Port of ${file}`))
}

/**
 * Swift files with no TypeScript module, and why (docs/GAME-MODULES.md lists them). `notPorted`:
 * deliberately left out; `later`: not part of this skeleton yet.
 */
export const UNPORTED_SWIFT: Record<string, { kind: 'notPorted' | 'later'; why: string }> = {
  'FairyWings/App/CompanionLink.swift': { kind: 'notPorted', why: 'the companion remote: a socket to a server the grown-up runs; the site has no server' },
  'FairyWings/App/PhaseStats.swift': { kind: 'notPorted', why: '`-logStats` per-phase peaks for tuning on the device (with `StatPeaks`)' },
  'FairyWings/App/FairyWingsApp.swift': { kind: 'notPorted', why: 'the SwiftUI app entry; the page boot is app/main.ts' },
  'FairyWings/App/RootView.swift': { kind: 'notPorted', why: 'the SwiftUI root (loading card, game view, HUD); app/main.ts does this with GameHost and the HUD' },
  'FairyWings/Game/Climb/PlaceholderPerchPainter.swift': { kind: 'notPorted', why: 'stand-in perches drawn only when the perch atlases are missing; its two values used in play (the debris tints, the glow wash) are kept as NOTEs in climbCourse.ts and atlasPerchPainter.ts' },
  'FairyWings/Game/FX/SpectacleDemoScene.swift': { kind: 'notPorted', why: 'a demo scene' },
  'FairyWings/Game/Reading/ReadingDemoScene.swift': { kind: 'notPorted', why: 'a demo scene' },
  'FairyWings/Game/World/ActorsDemoScene.swift': { kind: 'notPorted', why: 'a demo scene' },
  'FairyWings/HUD/HudModel+Preview.swift': { kind: 'notPorted', why: 'SwiftUI previews' },
  'FairyWings/HUD/ControlsHelpPanel.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/EndingVeil.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/GrownUpsPanel.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud (without its companion section)' },
  'FairyWings/HUD/HudArt.swift': { kind: 'later', why: 'the HUD\'s pictures: src/hud' },
  'FairyWings/HUD/HudShapes.swift': { kind: 'later', why: 'the HUD\'s vector shapes: src/hud (SVG or CSS)' },
  'FairyWings/HUD/HudStyle.swift': { kind: 'later', why: 'the HUD\'s styles: src/hud/hud.css' },
  'FairyWings/HUD/HudView.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/KeyboardCornerHint.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/LoadingAndErrorCards.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/PhrasePoolPanels.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/SkipTalkingButton.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/SpeechCaption.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/StarRow.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/StatsOverlay.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud (no GPU time: no portable GPU timer)' },
  'FairyWings/HUD/TurnSidewaysCard.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
  'FairyWings/HUD/WingBadge.swift': { kind: 'later', why: 'a HUD view: a DOM builder in src/hud' },
}

/** A non-private `init` in a Swift type's own body (nested types' inits excluded). */
function hasInit(text: string): boolean {
  const t = code(lex(text))
  let depth = 0
  for (let k = 0; k < t.length; k++) {
    const x = t[k]!.text
    if (x === '{') depth++
    if (x === '}') depth--
    if (depth !== 1 || x !== 'init') continue
    if (t[k + 1]?.text !== '(' && t[k + 1]?.text !== '?') continue
    const before = t.slice(Math.max(0, k - 3), k).map((y) => y.text)
    if (before.includes('private') || before.includes('fileprivate') || before.includes('override')) continue
    return true
  }
  return false
}

function checkAgainstSwift(hits: Hit[]): void {
  const root = swiftRoot()
  if (root === null) return
  const decls = swiftDecls(root)
  for (const d of decls) {
    if (d.kind === 'extension' || d.kind === 'protocol' || !hasInit(d.text)) continue
    if (UNPORTED_SWIFT[d.file] !== undefined || /Demo|Preview/.test(d.file) || d.isPrivate) continue
    const path = portOf(d.name, d.file)
    if (path === null) {
      // A data type kept in its file's module: its maker is `create<Type>`.
      const holders = modulesPorting(d.file)
      const found = holders.some((h) => readModule(h).exports.some((e) => e.kind === 'function' && e.name.startsWith(`create${d.name}`)))
      if (!found) hits.push({ check: 'create', module: holders[0] ?? d.file, line: 1, text: `${d.name} has an init in ${d.file}; no create${d.name}` })
      continue
    }
    const mod = readModule(path)
    if (!mod.exports.some((e) => e.kind === 'function' && /^create/.test(e.name))) {
      hits.push({ check: 'create', module: path, line: 1, text: `${d.name} has an init in ${d.file}; no create` })
    }
  }
  for (const file of swiftSources(root).keys()) {
    if (modulesPorting(file).length > 0 || UNPORTED_SWIFT[file] !== undefined) continue
    hits.push({ check: 'coverage', module: file, line: 1, text: 'no module ports it and it is not listed as unported' })
  }
  const protocolRe = new RegExp(`:\\s*[^{]*\\b(${PROTOCOLS.join('|')})\\b`)
  for (const d of decls) {
    if (d.kind === 'protocol' || /Demo|Preview/.test(d.file + d.name)) continue
    const head = d.text.slice(0, d.text.indexOf('{'))
    if (!protocolRe.test(head)) continue
    const names = [...head.matchAll(new RegExp(`\\b(${PROTOCOLS.join('|')})\\b`, 'g'))].map((m) => m[1]!)
    if (UNPORTED_SWIFT[d.file] !== undefined) continue
    // A conformance declared on the type lives in the type's module; one declared by an extension in
    // another file lives in that file's module (PORTING §2: a file is a module).
    const holders = d.kind === 'extension' ? modulesPorting(d.file) : [portOf(d.name, d.file)].filter((p) => p !== null)
    for (const p of names) {
      const want = p[0]!.toLowerCase() + p.slice(1)
      const found = holders.some((h) => readModule(h).exports.some((e) => e.kind === 'function' && e.name === want))
      if (!found) hits.push({ check: 'conformances', module: holders[0] ?? d.file, line: 1, text: `${d.name}: ${p} has no ${want}()` })
    }
  }
}

// MARK: - Run

export const CHECKS = ['header', 'syntax', 'optional', 'imports', 'methods', 'record', 'wrappers', 'out', 'optionals',
  'names', 'create', 'conformances', 'coverage'] as const

export function checkConventions(): Hit[] {
  const hits: Hit[] = []
  for (const path of gameModules()) {
    const mod = readModule(path)
    checkHeader(mod, hits)
    checkSyntax(mod, hits)
    if (isDemo(path)) continue
    checkOptional(mod, hits)
    checkImports(mod, hits)
    checkObjectMethods(mod, hits)
    checkMainType(mod, hits)
    checkWrappers(mod, hits)
    checkOut(mod, hits)
    checkStoredOptionals(mod, hits)
    checkFieldNames(mod, hits)
  }
  checkAgainstSwift(hits)
  return hits
}

if (import.meta.main) {
  const hits = checkConventions()
  for (const check of CHECKS) {
    const mine = hits.filter((h) => h.check === check)
    console.log(`${check}: ${mine.length} hit${mine.length === 1 ? '' : 's'}`)
    for (const h of mine) console.log(`  ${h.module}:${h.line}  ${h.text}`)
  }
  if (swiftRoot() === null) console.log('(the Swift source is not here: create, conformances and coverage not checked)')
  process.exitCode = hits.length === 0 ? 0 : 1
}
