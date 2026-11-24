# Porting rules: Swift → TypeScript

Every module in `src/` is a translation of a Swift file in `~/Code/fairywings/FairyWings/`. These
rules make independent ports fit together without negotiation: two people applying them to the
same Swift file must arrive at the same file name, the same exported names and the same argument
order. Follow them exactly; when a rule cannot work, say so in your report instead of improvising.

## 1. Fidelity

- The Swift source is the specification. Port **behaviour, numbers, order of operations, draw
  order and comments' meaning**. Do not "improve" gameplay, tune constants, reorder draws or merge
  phases. If the Swift looks wrong, port it as written and note it in your report.
- Keep every tunable with its name, value and unit comment.
- Carry the doc comments over (trimmed): they say what a thing is *for*.
- Port the Swift tests that cover what you port (`FairyWingsTests/FooTests.swift` →
  `tests/<area>/foo.test.ts`, `bun test`). Float comparisons use a tolerance; Swift `Float` is 32-bit,
  ours are doubles.

## 2. Files and names

- `FairyWings/<Path>/FooBar.swift` → `src/<path lower-cased>/fooBar.ts`. First line:
  `// Port of FairyWings/<Path>/FooBar.swift`.
- One Swift type per module where the Swift has one per file. A Swift extension file
  (`Foo+Bar.swift`) becomes `fooBar.ts`.
- **Modules are namespaces.** Import with `import * as Npc from '../actors/npc'` and call
  `Npc.walkTo(elf, x)`. A module exports:
  - its main record type under the module's name: `export type Npc = { … }` (used as `Npc.Npc`);
  - `create(...)`: the Swift `init`, returning the record;
  - one exported function per Swift method, **same name as the Swift method**, taking the record
    as its first parameter: `elf.walkTo(x)` → `Npc.walkTo(elf, x)`;
  - computed properties as functions of the same name: `story.talking` → `Story.talking(story)`;
    stored properties are plain fields, read directly;
  - a stored property with a `didSet`/`willSet` becomes a `readonly` field plus
    `setX(record, value)` holding the observer's code (`touch.isEnabled = false` →
    `TouchController.setEnabled(touch, false)`), so writing the field directly does not compile;
  - `export const Tuning = { … } as const` for the Swift `enum Tuning`;
  - static members as module-level exports.
- **Arguments are positional, in the Swift declaration order**, labels dropped, defaults kept:
  `func hop(to x: Float, height: Float = 120)` → `hop(npc: Npc, x: number, height = 120)`.
- Overloads that differ by label get the label appended: `setView(_ view:)` → `setViewCamera`.
- **Top-level Swift functions** (`clamp`, `lerp`, `smoothstep`) are plain named exports, imported
  by name: `import { clamp, lerp } from '../../engine/core/math'`.
- **A file with several types:** a secondary type that has methods of its own becomes its own
  module in the same folder, named after the type (`Math.swift`'s `Rng` → `core/rng.ts`). Data-only
  secondary types and nested types stay in the file's module under their own name
  (`Camera.CameraView`, `Player.State`).
- **SIMD values in signatures are spelled out as scalars**: a `Vec2` parameter becomes `x, y`; a
  `SIMD4` uv rectangle becomes `u0, v0, u1, v1`. Stored `Vec2` fields stay `{ x, y }` records.
- The engine's shared contract (`docs/ENGINE-API.md` Part 1) is fixed; code against it exactly.

## 3. Functional style

- **No classes, no `this`, no inheritance, no decorators.** State is a plain record; behaviour is
  module-level functions that take it. (three.js objects are the only class instances around.)
- **Flat functions with guard clauses.** Return early; no `else` after a `return`; no nesting past
  two levels — pull the inner block into a named function. One function does one thing and its
  name says what (`stepFlight`, `drawShadow`, `pickNextTake`), not how.
- **Narrow modules.** A module owns one concept. If a Swift file holds several, keep them together
  only when they are private to each other.
- Protocols become structural types: a record of data fields (`Platform`, `Reachable`) or a record
  of functions (`Story`, `LevelCamera`). Enums with payloads become discriminated unions; plain
  enums become string-literal unions, or numeric `as const` objects when they are stored per quad
  or compared in hot loops.
- Optionals are `T | null`, never `undefined`.
- No defensive code and no speculative generality. Do not handle edge cases the Swift does not
  handle; where you knowingly leave one, write a one-line `// NOTE:` comment saying what is not
  handled. A missing asset or impossible state throws an `Error` with a clear message.
- Minimum viable: no abstraction layers, registries, event buses or config systems beyond what the
  Swift has.

## 4. Nothing allocates on the frame path

The Swift code allocates nothing per frame; the port must not either (garbage collection pauses
are the stutter you see on an old iPad). In anything reached from `step` or `render`:

- No object or array literals, no `new`, no spread, no closures, no `map`/`filter`/`forEach`/
  `for…of` over non-arrays, no string building, no `Array.prototype.sort`, no destructuring that
  makes objects.
- **Swift value types are the trap.** `Vec2`, `Color`, `Span`, `CameraView` and friends are copied
  freely in Swift; in JavaScript every one is a heap object and **assignment aliases instead of
  copying**. So:
  - Per-frame vector maths is written out in scalars (`const dx = bx - ax`).
  - A function that returned a struct takes an `out` record as its **last** parameter and returns
    it (`frame(camera, alpha, aspect, out)`); an optional struct result returns `boolean` and
    fills `out`.
  - Records that persist (`prev = current`) are copied field by field or with the module's
    `copy(from, into)`. Never store a reference where Swift stored a copy.
  - Scratch records are module-level `const`s made once.
- **Colours** are immutable module-level constants (`const SHADOW = Color.rgba(40, 20, 60, 0.28)`).
  Every draw call takes `color, alpha` where `alpha` multiplies the colour's own: Swift
  `c.faded(k)` → pass `c, k`. For colours computed per frame use the `into` forms with a
  module-level scratch (`Color.lerpInto(scratch, a, b, t)`).
- Load-time and event-time code (level load, a button tap, a sound trigger, a phase change) may
  allocate freely; options objects are welcome there.

## 5. Numbers

- `Float`/`Double`/`Int` → `number`. Integer division truncates: use `Math.trunc(a / b)`.
- `UInt32` arithmetic (the RNG, hashes): `Math.imul`, `>>> 0`.
- `rounded()` is round-half-away-from-zero in Swift; `Math.round` rounds half up. Match Swift
  where a value can be negative.
- `truncatingRemainder` → `%`; Swift `fmod` semantics match JavaScript's `%`.
- **Timers count in 32 bits.** A *timer* is a Swift `Float` that changes by `dt` (or a constant ×
  `dt`) each step and whose crossing of a constant, or of another such timer, changes something
  discrete: a state or phase, an event or a sound, a flag, shown or hidden, a counter. Accumulate
  it with `f32Add(t, dt)` / `f32Sub(t, dt)`, set it with `f32(value)`, and compare it with
  `f32(limit)` (`engine/core/math.ts`). That is the step on which iOS changes state: 3 s of flight
  is 360 steps in `Float` and 361 in doubles, a 0.2 s cheer 24 and 25. It covers state and phase
  timers, countdowns (flight left, reactions, waves, invulnerability), idle and wait timers,
  differences of two timers, a constant-rate ramp compared with a threshold, an animation clip's
  clock and a particle's age. Everything else stays in doubles: positions, velocities under
  gravity, springs and damped followers, eased values, angles and phases that only feed
  `sin`/`cos`, interpolation, colours, anything that is only drawn, and countdowns started from a
  random value. `GameLoop.dt` stays exactly 1/120; the helpers round it. No module defines its own
  `fround` alias or keeps a rounded `dt` local.

## 6. Platform translations

| iOS | Web |
|---|---|
| `QuadRenderer` methods | `Quads.*` functions (`docs/ENGINE-API.md`) |
| `CACurrentMediaTime()` | `performance.now() / 1000` |
| `UserDefaults` | `engine/core/prefs.ts` (`Prefs`) only |
| `Bundle` resources | `engine/core/bundle.ts` (`Bundle`), by the same names |
| SwiftUI views | DOM builders in `src/hud/` |
| `print` | `console.log` with the same `[tag]` prefix |
| launch arguments | `app/launchOptions.ts` (URL query) |
| `@MainActor`, `Sendable`, `nonisolated` | drop |
| `DispatchQueue` / audio worker | not needed; Web Audio calls do not block |

## 7. TypeScript

- `strict` is on. No `any`, no non-null `!` except right after a load-time lookup that must exist.
- `type` aliases, not `interface`. Named exports only; no default exports.
- Relative imports without extensions. Within `src/`, only `src/engine/` may import `three`
  (developer tools under `scripts/` are not bound by this).
- `src/` is checked twice: as browser code (`src/tsconfig.json`: DOM only, no Bun or Node globals)
  and, for every file a test imports, alongside Bun's types. So never use `process`, `Bun`,
  `Buffer`, `__dirname`, `require` or `node:` imports in `src/`, and type timer handles as
  `ReturnType<typeof setTimeout>`, never `number`.
- Unused locals and parameters are errors; prefix a parameter you must keep with `_`.

## 8. Working in the repository

- Work only in your own git worktree and branch (your brief names them). Never edit the main
  checkout, another worktree, or files outside the folders your brief gives you. If you need a
  change in someone else's folder, describe it in your report.
- Commit early and often on your branch: small commits, imperative subject, a line of why.
- Large binaries (`*.png`, `*.ktx2`, audio) are tracked by Git LFS through `.gitattributes`; never
  commit one outside LFS.
- When your code needs a module that is not there yet, import it by the path and names these rules
  give it, and list every such assumption in your report.
- **Done means:** `bun run typecheck` clean, `bun test` green, no `TODO` left without a `// NOTE:`
  explaining it, and you have compared your port against the Swift file once more from top to
  bottom, constant by constant.
- **Report:** what you ported (Swift file → TS file), what you deliberately left out and why, every
  assumption about modules you do not own, anything in the Swift you think is a bug, and how you
  verified the work. State plainly what you did not verify.

## 9. Skeletons first

The game's modules lean on each other in every direction, so their contracts are fixed before
their bodies are written. A **skeleton** of a Swift file is its TypeScript module with everything
other files can see and nothing else:

- the header `// Port of …` followed by `// SKELETON: signatures only`;
- every type: the record with each stored property that is not `private` (doc comments kept),
  nested types, enums, protocols as structural types;
- `Tuning` and other small constants in full (signatures default to them);
- every non-private `init`, method, computed property and static as an exported function with its
  final name, parameters, defaults and return type, its doc comment, and the body
  `return notPorted('Player.step')` (`src/game/notPorted.ts`);
- larger data tables as a typed export with an empty value and `// SKELETON: data not ported`.

Signatures are decided here, with the frame path in mind (§4): a function that returns a struct
on iOS takes its `out` record now. Whoever later fills a skeleton in adds private state and
helpers freely, but changes an exported signature only by also fixing every caller, and says so in
the report. A filled-in module drops the `// SKELETON` line; when none is left the port is whole.

Rules the skeleton settled (checked by `bun scripts/gameConventions.ts`; the full list with examples
is under "Reconciliation decisions" in `docs/GAME-MODULES.md`):

- A Swift `static let` that runs game code (a level, the registry, a generated layout) is a
  function of the same name that computes once: `Meadow.meadow()`, `LevelRegistry.all()`. Modules
  never read one another at load time; `tests/game/imports.test.ts` proves it.
- An extension declared in another file lives in that file's module under its Swift name, prefixed
  with the extended type only on a clash (`climbLayoutTree`).
- Conformances are named after the protocol: `story(quest)`, `levelCamera(cam)`,
  `levelAutopilot(pilot)`; every story module also has `fromStory(story): X | null`.
- Filling a kept record from an initialiser is `set<What>(out, …)` with the record first (like
  `Color.set`); computed results keep `out` last. Swift defaults that sit before a trailing `out`
  are kept, and callers pass them.
- A stored optional value record is a kept record plus a `has…` flag; `T | null` is for references
  and immutable data. An optional `Vec2` parameter is `Readonly<Vec2> | null`, read at once.
- Overloads: append the label, or the parameter's name when there is no label (`preparePhrase`); a
  static that clashes with an instance member takes `From`.
- Named imports are for engine free functions, `Shape`/`Blend` and `notPorted` only; everything
  else is a namespace import.

## 10. Filling a skeleton in

- You own the modules your brief lists and nothing else. Port each body from its Swift, top to
  bottom: same numbers, same order of operations, same draw order. Add private state and private
  helpers freely.
- **Exported signatures are frozen.** If one cannot be implemented faithfully (it must allocate on
  the frame path, it contradicts the Swift, a member is missing), fix it in your module, keep going,
  and list it under "CONTRACT CHANGES" in your report with the exact before and after: other people
  are coding against it right now.
- Code against other packages' modules as their skeletons declare them. Their bodies may still be
  `notPorted`, so a test that needs one is written anyway and marked `test.todo('… needs <module>')`.
- Port the Swift tests that cover your files into `tests/game/<package>/`. Where a pure function or
  state machine can be checked cheaply against the real Swift (the engine's golden harness in
  `tests/engine/core/swift-golden/` shows how), do it.
- Per-frame functions allocate nothing: measure it the way
  `tests/engine/render/allocation.test.ts` does, for each `update`/`step`/`draw` you port.
- When a module is whole, remove its `// SKELETON` line. Before you finish: `bun run typecheck`,
  `bun test`, `bun scripts/gameConventions.ts`, and `bun scripts/gameModules.ts` (commit the
  regenerated page; the coordinator regenerates it again when branches merge).
