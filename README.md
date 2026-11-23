# Fairy Wings Web

A TypeScript port of the Fairy Wings iPad reading game (Swift + Metal) to the browser, drawn with
three.js `WebGPURenderer` and TSL shaders, built and served with Bun, published on GitHub Pages.
The target is Safari on a 2018 iPad Pro at 60 fps; it falls back to WebGL2 where WebGPU is missing.

Right now `src/app/main.ts` is a temporary proof scene (instanced quads, TSL, custom blending), not
the game. Append `?webgl` to the URL to force the WebGL2 fallback.

## Quick start

Needs [Bun](https://bun.sh) 1.4.3 and Git LFS (`git lfs install` once per machine, before cloning).

```bash
bun install
bun run dev        # http://localhost:3000
```

## Commands

| Command | What it does |
|---|---|
| `bun run dev` | Builds `dist/`, rebuilds when `src/`, `public/` or `index.html` change, and serves `dist/` on all interfaces. No hot reload: refresh the page. |
| `bun run build` | Production build into `dist/`: minified, content-hashed JS and CSS, sourcemaps as separate files, `public/` and the Basis transcoder copied alongside. |
| `bun run typecheck` | `tsc --noEmit` over `src/`, `scripts/`, `tests/` and `server.ts`. |
| `bun test` | Runs `tests/`. |
| `bun run assets` | The asset pipeline (`assets-src/` → `public/assets/`). Not written yet. |

`bun run dev` takes two environment variables: `PORT` (default `3000`) and `BASE`, which mounts the
site under a sub-path the way GitHub Pages does: `BASE=/fairyweb/ bun run dev`, then open
`http://localhost:3000/fairyweb/`.

Every URL the build emits is relative, so the same `dist/` works at `/` and under `/fairyweb/`.

### Testing on an iPad

The server listens on all interfaces, so an iPad on the same network can open
`http://<your-mac's-address>:3000/`. Safari only offers WebGPU in a secure context, and a plain-HTTP
LAN address is not one: over the LAN the iPad gets the WebGL2 fallback. `localhost` is secure, so the
iOS Simulator on the same Mac gets WebGPU, and so does the published HTTPS site.

## Dependencies

Runtime:

- `three` **0.187.0** (pinned exactly): the renderer: `WebGPURenderer`, TSL, and the KTX2 loader
  whose Basis transcoder the build copies to `dist/vendor/basis/`.

Development:

- `typescript` 7.0.2: type checking only (`tsc --noEmit`); Bun strips types when it bundles.
- `@types/bun` 1.4.3: types for the Bun APIs used by `server.ts`, `scripts/` and `tests/`.
- `@types/three` 0.187.0: types for `three`, including `three/webgpu` and `three/tsl`.

`@types/three` pulls in a few type-only packages of its own (`@types/webxr`, `fflate`, …); none of
them reach the bundle. `@webgpu/types` is not needed: TypeScript 7's DOM library declares WebGPU.

## Publishing

Pushing to `main` runs `.github/workflows/pages.yml`: checkout with LFS, `bun install
--frozen-lockfile`, typecheck, test, build, then deploy `dist/` with GitHub's Pages actions. The
site appears at `https://<user>.github.io/fairyweb/`.

One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

Pages must deploy from Actions rather than from a branch because images and audio are stored in
Git LFS. A branch deploy serves the files exactly as committed, and for LFS files that is a small
text pointer, not the image. The workflow checks out with `lfs: true`, so the build sees the real
files.

## What is where

`docs/ARCHITECTURE.md` describes the layout, rendering, levels and assets; `docs/PORTING.md` is the
rule book for translating the Swift code. In short:

- `index.html`: the page; `src/hud/hud.css`: the base page styles.
- `src/app/`: boot code (now the proof scene); `src/engine/`, `src/game/`, `src/hud/`: the port.
- `scripts/build.ts`: the build; `server.ts`: the dev server; `scripts/assets/`: the asset pipeline.
- `public/`: copied into `dist/` as is; `tests/`: `bun test`.
