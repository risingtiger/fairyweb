# Fairy Wings Web

A port of the iPad game in `~/Code/fairywings` (Swift + Metal) to TypeScript on three.js
`WebGPURenderer` + TSL, built and served with Bun, published on GitHub Pages.

Read before writing code:

1. `docs/ARCHITECTURE.md` — layout, rendering, levels, assets, budgets.
2. `docs/PORTING.md` — the Swift → TypeScript rule book (names, style, zero allocation, workflow).
3. `docs/ENGINE-API.md` — the engine functions game code may call.
4. `docs/THREE-NOTES.md` — three.js WebGPU/TSL/Bun pitfalls (engine work only).
5. `docs/reference/ios/` — screenshots and a walkthrough of the iOS game: the visual ground truth.

Rules that are easy to forget:

- The Swift source is the spec. Port it; do not redesign it.
- Pure Bun: no Vite, no frameworks. Runtime dependency: `three` only.
- Functional modules, flat functions, guard clauses, no classes.
- Nothing allocates in `step` or `render`.
- Gamma-space colour, premultiplied alpha, additive = alpha 0, quads draw in submission order.
- All URLs relative (GitHub Pages serves the site from a sub-path). No server state, ever.
- Binaries go through Git LFS.

Commands: `bun run dev`, `bun run build`, `bun run typecheck`, `bun run test`, `bun run assets`.
