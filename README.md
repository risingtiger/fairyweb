# Fairy Wings Web

A TypeScript port of the Fairy Wings iPad reading game (Swift + Metal) to the browser, drawn with
three.js `WebGPURenderer` and TSL shaders, built and served with Bun, published on GitHub Pages.
The target is Safari on a 2018 iPad Pro at 60 fps; it falls back to WebGL2 where WebGPU is missing.

The iOS game (`~/Code/fairywings`) is the specification: every module is a file-by-file port of its
Swift, and `docs/reference/ios/` holds screenshots and a walkthrough of the original to compare with.

## Playing and testing

Open the page and tap **Play** (browsers start sound only inside a tap). The iOS launch arguments
are URL options:

| Option | What it does |
|---|---|
| `level=meadow` `tree` `treeFoot` `clouds` `castle` `dragons` `dragonBoss` | Start at that level. |
| `autopilot` | The game plays itself and logs each story beat to the console. `beatPause` holds it a moment at each beat. |
| `skipTalk` | Skips the spoken lines. |
| `touchPad` | Keeps the on-screen pad even with a keyboard or controller connected. |
| `showStats` | Frames per second, CPU time, quads, draw calls, render scale. |
| `showGrownUps` `showHelp` `showPhrases` `showSounds` `pictures` | Open that panel at launch. |
| `sentence=<id>` | Start with that sentence. `ending` skips to a level's ending where it has one. |
| `renderScale=0.75` | Pins the render scale (otherwise it steps down by itself if frames run long). |
| `webgl` | Forces the WebGL2 fallback. `noGlowLayer` draws glows at full resolution, for comparing. |
| `demo=render` `input` `audio` `fx` `hud` `pictures` `sign` | An engine demo page instead of the game. |

For example `http://localhost:3000/?level=clouds&autopilot&skipTalk&showStats`.

## Quick start

Needs [Bun](https://bun.sh) at the version `packageManager` names in `package.json`, and Git LFS
(`git lfs install` once per machine, before cloning).

```bash
bun install
bun run dev        # http://localhost:3000
```

## Commands

| Command | What it does |
|---|---|
| `bun run dev` | Builds `dist/` (without copying `public/`), rebuilds when `src/` or `index.html` change, and serves `dist/` with `public/` behind it, in place, on all interfaces, printing both the `localhost` and LAN IP URLs: a file changed under `public/` is served fresh on the next request, no rebuild. No hot reload: refresh the page. While the latest build is broken, pages show the build error and everything else still comes from the last good build. |
| `bun run dev:https` | Same as `bun run dev`, served over HTTPS (`bun server.ts --https`). Uses `~/.fairyweb/{cert,key}.pem` if present, or auto-generates and caches a self-signed certificate for `localhost` and the machine's LAN IP. |
| `bun run build` | Production build into `dist/`: minified, content-hashed JS and CSS, sourcemaps as separate files, `public/` and the Basis transcoder copied alongside. |
| `bun run typecheck` | Two programs: `src/` as browser code (DOM, no Bun or Node globals, `src/tsconfig.json`), and `scripts/`, `tests/`, `server.ts` with Bun's types (`tsconfig.json`). |
| `bun run test` | Runs `tests/` with a 60-second limit per test (whole-level play-throughs take seconds each; plain `bun test` stops a test at 5 s, which a busy machine or a CI runner can exceed). |
| `bun run assets` | The asset pipeline: converts what changed in `assets-src/` (PNG, WAV, MP3, JSON) into `public/assets/` (KTX2 textures, FLAC and MP3 audio, `index.json`). Needs the `ktx` and `flac` tools; see `docs/ASSETS.md`. Only after changing `assets-src/`: the outputs are committed. |

`bun run dev` reads these environment variables:

- `PORT`: the port (default `3000`).
- `BASE`: mounts the site under a sub-path the way GitHub Pages does: `BASE=/fairyweb/ bun run dev`,
  then open `http://localhost:3000/fairyweb/`.
- `HTTPS`: set to `1` (or pass `--https` / run `bun run dev:https`) to serve over HTTPS using
  `~/.fairyweb/{cert,key}.pem` if present, or an auto-generated self-signed certificate.
- `TLS_CERT`, `TLS_KEY`: paths to a PEM certificate and key; with both set the server speaks HTTPS.

Every URL the build emits is relative, so the same `dist/` works at `/` and under `/fairyweb/`.

### Testing on an iPad

Safari only offers WebGPU in a secure context. `http://localhost` counts, but a plain-HTTP LAN
address does not, so a real iPad needs HTTPS (without it, it gets the WebGL2 fallback). The iOS
Simulator's Safari offers only WebGL2 whatever the address: it shows the game running in iPad
Safari, but desktop Safari is the WebGPU check on a Mac.

Quick start (self-signed certificate, no extra tools needed):

```bash
bun run dev:https
```

The server prints its LAN IP URL (for example `https://192.168.1.42:3000/`). Open that URL in
Safari on the iPad (on the same Wi-Fi network), tap **Show Details → visit this website**, and
confirm.

To avoid the certificate warning, create a locally trusted certificate with
[mkcert](https://github.com/FiloSottile/mkcert):

1. Install it and create a local certificate authority: `brew install mkcert`, then `mkcert -install`.
2. Make a certificate for the Mac's Bonjour name (System Settings → General → Sharing shows it,
   e.g. `my-mac.local`), outside the repository:
   `mkdir -p ~/.fairyweb && mkcert -cert-file ~/.fairyweb/cert.pem -key-file ~/.fairyweb/key.pem my-mac.local localhost`
3. Trust the authority on the iPad: AirDrop the file `rootCA.pem` from the folder
   `mkcert -CAROOT` prints, install the profile in Settings → General → VPN & Device Management,
   then enable it under Settings → General → About → Certificate Trust Settings.
4. Serve with `bun run dev:https` (it picks up `~/.fairyweb/{cert,key}.pem` automatically, or pass
   `TLS_CERT` and `TLS_KEY` explicitly) and open `https://my-mac.local:3000/` on the iPad.

## Dependencies

Runtime:

- `three` **0.187.0** (pinned exactly): the renderer: `WebGPURenderer`, TSL, and the KTX2 loader
  whose Basis transcoder the build copies to `dist/vendor/basis/`.

Development:

- `typescript` 7.0.2: type checking only (`bun run typecheck`); Bun strips types when it bundles.
- `@types/bun` 1.4.3: types for the Bun APIs used by `server.ts`, `scripts/` and `tests/`.
- `@types/three` 0.187.0: types for `three`, including `three/webgpu` and `three/tsl`.

`@types/three` pulls in a few packages of its own (`@types/webxr`, `fflate`, `meshoptimizer`, …).
They are development-only and none of them reaches the bundle. `@webgpu/types` is not needed:
TypeScript 7's DOM library declares WebGPU.

three's addons (`KTX2Loader`, …) import the bare specifier `three`. The build resolves it to
`three/webgpu`, which re-exports the same core, so the WebGL renderer is never bundled. An addon that
needs a WebGL-only export (`WebGLRenderer`, `ShaderChunk`, `UniformsLib`, …) fails to build.

## Publishing

Pushing to `main` runs `.github/workflows/pages.yml`: checkout, download the LFS files under
`public/` (cached), `bun install --frozen-lockfile`, typecheck, test, build, refuse any LFS pointer
file in `dist/`, then deploy `dist/` with GitHub's Pages actions. The site appears at
`https://<user>.github.io/fairyweb/`. Pull requests and other branches run the same checks without
deploying (`.github/workflows/check.yml`).

One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

Pages must deploy from Actions rather than from a branch because images and audio are stored in
Git LFS. A branch deploy serves the files exactly as committed, and for LFS files that is a small
text pointer, not the image. The workflow fetches the real files before it builds.

## What is where

`docs/ARCHITECTURE.md` describes the layout, rendering, levels and assets; `docs/PORTING.md` is the
rule book for translating the Swift code. In short:

- `index.html`: the page; `src/hud/hud.css`: the base page styles.
- `src/app/`: boot, the play scene, URL options, autopilots; `src/engine/`: the game-agnostic engine;
  `src/game/`: the levels and the reading game; `src/hud/`: the DOM overlay.
- `scripts/build.ts`: the build; `server.ts`: the dev server; `scripts/assets/`: the asset pipeline.
- `public/`: copied into `dist/` as is by `bun run build`; `tests/`: `bun test`.
