# Fairy Wings Web — architecture

A port of the native iPad game (`~/Code/fairywings`, Swift + Metal) to the browser: TypeScript,
three.js `WebGPURenderer` with TSL shaders, built and served with Bun, published on GitHub Pages.

The iOS game is the specification. The port is a **faithful, file-by-file translation**: same
numbers, same state machines, same draw order, same module boundaries. When this document and the
Swift source disagree about behaviour, the Swift source wins. Read `docs/PORTING.md` next: it is
the rule book for translating Swift into this code base.

## Goals

- **Device:** 2018 iPad Pro 12.9" (A12X, 4 GB, 2732×2048), evergreen Safari, landscape. Desktop
  Chrome/Safari are the development browsers.
- **Frame rate:** a locked 60 fps (Safari drives `requestAnimationFrame` at 60 Hz). The simulation
  still steps at 120 Hz, two steps per displayed frame, exactly as on iOS.
- **Budgets per frame on the target:** JavaScript ≤ 6 ms (steps + building quads); ≤ 60 draw calls in
  normal play; ≤ 2 500 quads in normal play, ≤ 8 000 in bursts; **no allocation on the frame path**
  (see PORTING.md); compressed GPU textures only (ASTC on the iPad), ≤ 130 MB of texture memory.
- **Static hosting:** GitHub Pages serves `dist/` and nothing else. No server-side state of any
  kind: no accounts, no tracking, no saved progress. Every visitor gets the same files. Preferences
  live on the device in `localStorage`.
- **Minimal dependencies:** runtime `three` only. Dev: `typescript`, type packages. Bun is the
  server, the bundler, the test runner and the script runner. No Vite, no frameworks.
- **Easy to extend:** a level is a folder, a `Level` record and one line in the level registry.

## Repository layout

```
package.json  tsconfig.json  .gitattributes  .gitignore  README.md  CLAUDE.md
index.html                 the page: one <canvas>, the HUD root, links src/app/main.ts + the HUD css
server.ts                  Bun.serve: builds on change, serves dist/ (dev and local preview only)
scripts/
  build.ts                 Bun.build → dist/ (hashed js/css, public/ copied alongside, three's
                           Basis transcoder copied to dist/vendor/basis/)
  assets/                  the asset pipeline (PNG → KTX2, audio → compressed, manifests)
assets-src/                lossless masters, exactly the iOS app's Resources/ (PNG, WAV, MP3, JSON)   [LFS]
public/
  assets/                  what the game downloads: .ktx2, compressed audio, .json, index.json        [LFS]
src/
  engine/                  game-agnostic; nothing in here knows about fairies
    core/                  math, gameLoop (fixed 120 Hz), frameDriver (rAF), renderScale,
                           bundle (asset name → URL), prefs (localStorage)
    render/                color, shape, texture loading (KTX2), quads (the instanced quad renderer),
                           shaders/ (TSL), camera, parallaxBackground
    anim/                  spriteSheet, animator
    fx/                    particlePool, swarm
    physics/               terrain (AABB, gaps, one-way platforms, reach)
    text/                  strokeFont
    input/                 inputState, inputSystem, touchController, pointer, keyboardInput,
                           gamepadInput, surface (pointer/keyboard events on the canvas)
    audio/                 audioMixer, soundBank, musicPlayer, voiceQueue (Web Audio)
  game/                    the reading game built on the engine (mirrors FairyWings/Game/)
    config/ world/ actors/ prizes/ pool/ reading/ fx/ quest/ adapters/
    climb/ climbReading/   Level 2
    clouds/                Level 3 and the castle
    battle/                Level 4
    game.ts  assets.ts     one level composed: update order, draw order; per-level asset loading
  hud/                     the DOM overlay (mirrors FairyWings/HUD/): model, panels, css
  app/                     main (boot), playScene, launchOptions (URL query), autopilots
tests/                     bun test, mirroring FairyWingsTests/
docs/                      this file, PORTING.md, ENGINE-API.md, engine/ (one page per engine package),
                           THREE-NOTES.md, reference/ios/ (screenshots of the iOS game)
.github/workflows/         pages.yml (build with LFS, deploy dist/)
```

Every TypeScript file that ports a Swift file sits at the same relative path, lower-camel-cased
(`FairyWings/Game/Battle/DragonStory.swift` → `src/game/battle/dragonStory.ts`), and starts with
`// Port of FairyWings/Game/Battle/DragonStory.swift`. That mapping is how reviewers check a port.

## Coordinates, units, colour

Identical to iOS so every number carries over unchanged.

- World units are pixels of a **1080-unit-tall view**; width follows the canvas aspect. **x right,
  y down**, ground at y = 0. Angles in radians, positive = clockwise on screen.
- Screen space is the same scale centred on (0, 0).
- **Gamma space everywhere.** Colours are the spec's byte values; nothing is ever linearised. The
  renderer's output colour space is linear-passthrough, textures carry no colour space, tone mapping
  is off. Blending is premultiplied alpha; **additive = premultiplied colour with alpha 0**, so one
  blend state draws everything in submission order.

## Rendering

One instanced quad renderer (`src/engine/render/quads.ts`) draws everything except the DOM HUD. It
is the iOS `QuadRenderer` rebuilt on three.js:

- `WebGPURenderer` (`antialias: false`, opaque canvas, no depth use), one `OrthographicCamera`, one
  `Scene` per render target. All shading is TSL (`three/tsl`); no raw WGSL/GLSL strings.
- **Per-instance data** as on iOS: centre, size, rotation, skew, uv rect, premultiplied colour,
  shape id, param, view index. The vertex stage expands a unit quad; the fragment stage samples the
  batch's texture and evaluates the signed-distance shape (`shaders/shapes.ts`, a port of
  `Shaders.metal`).
- **Batches.** Quads draw in exactly the order submitted. A batch is a run of quads sharing one
  texture; shapes never break a batch (they ignore the texture). Each batch is one pooled
  instanced mesh with its own instance buffer range and `renderOrder`. Expect 10–40 draws a frame.
- **WGSL rule the shader must respect:** every screen-space derivative (`fwidth`, `dFdx`) and the
  texture sample happen in uniform control flow, *before* the branch on shape id.
- **Views.** `setView` switches the 2D view (world camera or screen space) at no cost: the view
  index rides on each quad and indexes a uniform array of view transforms and styles (saturation,
  haze, top fade, ground gap cut-outs with ragged hedge edges).
- **Glow layer.** Big soft quads (tints, blooms, god rays) go between `beginGlowLayer` /
  `endGlowLayer` into a half-resolution render target, composited with one quad at that point in
  the order. At most two per frame.
- **Textures** are KTX2 (UASTC, zstd), premultiplied at build time, mipmapped, transcoded by
  three's `KTX2Loader` to ASTC (iPad) or BC7 (desktop).
- **Render scale.** Backing size = CSS size × min(devicePixelRatio, 2) × `renderScale`.
  `core/renderScale.ts` steps the scale down (1 → 0.85 → 0.75 → 0.6) when the frame time stays
  over budget, and never back up within a level. `?renderScale=` pins it.

The engine's public API, signature by signature, is `docs/ENGINE-API.md` (the web edition of the
iOS document of the same name). Game code calls only what is listed there.

## Simulation

- `gameLoop`: fixed **1/120 s** step with an accumulator, at most 6 steps per frame, interpolation
  `alpha` for drawing. Clock: `performance.now() / 1000`.
- `frameDriver` runs, per `requestAnimationFrame`: `scene.frameBegan` → n × `scene.step` →
  `Quads.beginFrame` → `scene.render` → `Quads.endFrame` → `scene.frameEnded`.
- Hidden tab (`visibilitychange`): the loop forgets its time history and the audio suspends.

## Audio

Web Audio. One `AudioContext`, three gain buses (sfx, music, voice) as on iOS.

- Browsers start audio only after a tap: the boot card's "Play" button resumes the context.
- `soundBank`: every sfx decoded once to an `AudioBuffer`; a play makes a one-shot source node with
  rate and gain (same take-picking and jitter rules as iOS).
- `musicPlayer`: streamed `<audio>` elements routed through gain nodes, 2 s crossfades, shuffle bag,
  ducking and hush.
- `voiceQueue`: lines in order, skippable, ducks the music.

## Input

Pointer Events on the canvas feed the same `InputState` / `TouchController` / `Pointer` as iOS
(floating stick left, thumb-arc buttons right, sentence zone on top). Keyboard via
`KeyboardEvent.code`, gamepads via the Gamepad API. The page disables scrolling, zooming, text
selection and the long-press callout.

## HUD

A DOM overlay above the canvas (`src/hud/`), a translation of the SwiftUI HUD: plain functions that
build elements once and patch them from a plain `HudModel` record at most once per frame. No
framework. Styles in `src/hud/hud.css`.

## Levels and stories

- `Level` is data (`game/world/level.ts`): id, parallax layers, course, start positions, music set,
  the list of assets to load, and a `makeStory` factory.
- A `Story` is a record of functions (`game/quest/story.ts`): `start`, `update`, and the optional
  hooks the iOS protocol defaults (`beforePlayer`, `drawWorld`, `cameraTarget`, …).
  `Story.withDefaults` fills the hooks a story leaves out.
- `game/world/levelRegistry.ts` lists the levels in play order, exactly as iOS does. Level code is
  bundled together (it is small next to three.js); a level's **assets** download when it is next.

**Adding a level:** make `src/game/<name>/` with its story, add `game/world/<name>.ts` exporting the
`Level`, put its art under `assets-src/` and run `bun run assets`, and add the level to
`levelRegistry.ts`.

## Assets

- `assets-src/` holds the lossless game-ready masters, laid out exactly like the iOS bundle
  (`scenes/`, `sprites/`, `sounds/`, `music/`, `voice/`). Raw source art is not in this repo.
- `bun run assets` (`scripts/assets/`) converts changed files into `public/assets/` and writes
  `public/assets/index.json` (logical path → file, bytes, content hash). Both trees are tracked
  with Git LFS; the outputs are committed so the Pages build needs no encoders.
- The game asks for assets by their iOS names (`sprites/fairy/fairy`); `engine/core/bundle.ts`
  resolves them through `index.json` and appends the content hash to the URL so caches never serve
  a stale file. All URLs are **relative** (the site lives under `/<repo>/` on GitHub Pages).

## Launch options

The iOS launch arguments become URL query parameters: `?level=tree&autopilot&skipTalk`,
`showStats`, `showGrownUps`, `renderScale=0.75`, `touchPad`, `ending`, `noGlowLayer`, `sentence=`.

## Preferences

`engine/core/prefs.ts` is the only module that touches `localStorage` (the iOS `UserDefaults` keys keep
their names: `fairywings.muted`, …). Nothing is ever sent to a server.

## Not ported

The companion remote (`CompanionLink`, it needs a server), the three demo scenes, SwiftUI previews,
placeholder painters for art that now exists, device GPU timing.

## Build, run, test, publish

```bash
bun install
bun run dev        # server.ts: rebuilds on change, http://localhost:3000
bun run build      # dist/
bun run typecheck  # tsc --noEmit
bun run test       # bun test with a 60 s limit per test
bun run assets     # only after changing assets-src/
```

Pushing to `main` runs `.github/workflows/pages.yml`: checkout with LFS, `bun run build`, deploy
`dist/` to GitHub Pages.
