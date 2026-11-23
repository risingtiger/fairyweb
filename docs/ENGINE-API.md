# Fairy Wings Web — engine API

Everything under `src/engine/` is game-agnostic. This is the contract game code is written
against: the web edition of the iOS `docs/ENGINE-API.md`, whose conventions (units, angles, frame
flow, draw-order contract, gotchas) all still hold. Each engine package completes its own section
below when it lands; **Part 1 is fixed** — it was agreed before any engine code was written so the
packages could be built in parallel, and nobody changes it without the architect. (It was amended
once, when the real asset files and the renderer landed: the `Texture` section and `MetalContext`.)

Modules are namespaces (`docs/PORTING.md` §2): `import * as Quads from '../../engine/render/quads'`.

---

## Part 1 — the shared contract (fixed)

### `core/math.ts` — free functions, imported by name

```ts
export type Vec2 = { x: number; y: number }
export const TAU: number
clamp(x, lo, hi)  sat(x)  lerp(a, b, t)  smooth(t)  smoothstep(a, b, x)  approach(v, target, maxDelta)  fract(x)
hslToRGB(h, s, l, out: { r: number; g: number; b: number }): typeof out
```

`Span`, `Spring`, `Damped` and `Rng` have methods, so each is its own module beside it
(`core/span.ts`, `core/spring.ts`, `core/damped.ts`, `core/rng.ts`), e.g. `Rng.range(rng, a, b)`,
`Damped.follow(d, target, smoothing, dt)`, `Span.width(s)`. `spawnCount(n, rng)` lives in `rng.ts`.

### `core/bundle.ts` — `Bundle` (the web's `Bundle.main`: asset name → URL)

`public/assets/index.json` lists every downloadable file: `{ "files": { "sprites/fairy/fairy.ktx2":
{ "bytes": 123456, "hash": "ab12cd34ef56ab78" }, … } }`, keyed by its path under `assets/`. Game code names
assets the way iOS does, by **stem** (path without extension): `sprites/fairy/fairy`.

```ts
init(indexUrl = './assets/index.json'): Promise<void>   // once at boot
url(path): string             // 'sprites/fairy/fairy.ktx2' → './assets/sprites/fairy/fairy.ktx2?v=ab12cd34ef56ab78'; throws if unknown
has(path): boolean            // for optional assets
audioUrl(stem): string        // 'sounds/land-1' → the URL of whichever audio file the pipeline made for it; throws if none
hasAudio(stem): boolean
fetchJson<T>(path): Promise<T>
fetchBytes(path): Promise<ArrayBuffer>
```

All URLs are relative to the page. Nothing else in the code base builds an asset URL.

### `core/prefs.ts` — `Prefs` (the web's `UserDefaults`)

The only module that touches `localStorage`. Keys keep their iOS names (`fairywings.muted`).

```ts
bool(key, fallback = false)   setBool(key, value)
number(key, fallback = 0)     setNumber(key, value)
string(key): string | null    setString(key, value)
json<T>(key): T | null        setJson(key, value)
remove(key)
```

### `render/color.ts` — `Color`

```ts
export type Color = { r: number; g: number; b: number; a: number }   // straight, 0…1, gamma space
rgba(r, g, b, a = 1)   rgb(r, g, b)        // r, g, b are bytes 0–255, exactly the spec's notation
hsl(h, s, l, a = 1)    hex(value, alpha = 1)
WHITE  BLACK  CLEAR
// These make a new Color: load time and constants only.
withAlpha(c, a)  faded(c, k)  lerp(a, b, t)  whitened(c, t)
// Frame path: write into a caller-owned scratch Color and return it.
set(out, r, g, b, a)  copy(from, into)
withAlphaInto(out, c, a)  fadedInto(out, c, k)  lerpInto(out, a, b, t)  whitenedInto(out, c, t)  hslInto(out, h, s, l, a = 1)
```

A `Color` handed to a draw call is read immediately and never kept, so one scratch can be reused
for the next call.

### `render/shape.ts` — `Shape`, `Blend`

```ts
export const Shape = { texture: 0, glow: 1, sparkle: 2, ring: 3, crescent: 4, orb: 5, disc: 6, beam: 7,
  heart: 8, box: 9, star: 10, island: 11, fade: 12, cloud: 13, arrow: 14, hand: 15, wand: 16,
  twinkles: 17, butterfly: 18, moon: 19, fish: 20 } as const
export type Shape = (typeof Shape)[keyof typeof Shape]
export const Blend = { alpha: 0, additive: 1 } as const
export type Blend = (typeof Blend)[keyof typeof Blend]
```

### `render/texture.ts` — `Texture`

```ts
// Every field is readonly.
export type Texture = { name: string; width: number; height: number;    // the image's original size, pixels
  uMax: number; vMax: number;                                           // original ÷ file size (1 unless padded)
  repeatU: boolean; disposed: boolean; /* + the GPU texture */ }
export type Loader                                    // a KTX2 loader with two transcoder workers
createLoader(r: Quads.Quads): Loader                  // one per level load
disposeLoader(loader)                                 // ends the workers once the level's textures are in; then make a new one
load(loader, stem: string): Promise<Texture>          // 'scenes/meadow/sky' → loads scenes/meadow/sky.ktx2 through Bundle
loadRepeatingU(loader, stem): Promise<Texture>        // the same, repeating in U: every texture drawn with wrapU (parallax layers)
dispose(texture)                                      // frees the GPU texture (a level's textures, when the next takes over)
fromBytes(loader, name, w, h, bytes, repeatU = false): Texture   // premultiplied RGBA bytes, top row first
create(gpu, name, w, h, repeatU = false, uMax = 1, vMax = 1): Texture   // wraps a GPU texture, or none (tests)
```

Compare textures with `===`. Files are KTX2 (Basis UASTC, zstd), already premultiplied, flagged
linear (never sRGB-decoded), top-left origin, with their mip chain inside the file.

- **Padding.** WebGPU only takes compressed textures sized in multiples of 4, so the pipeline grows
  a file to the next multiple by repeating its last column and row and records the image's real
  size in the KTX2 key `fairyweb.size` (`"1536x507"`, on every file). `Texture.width`/`height` are
  that original size, and UVs stay 0…1 of the original image: `Quads` scales them by
  `uMax`/`vMax` as it writes a quad.
- **wrapU belongs to the texture.** A quad drawn with `wrapU = true` needs a texture loaded with
  `loadRepeatingU` (it throws otherwise, and `ParallaxLayer.create` throws for a texture without
  `repeatU`). Such a texture is never padded in width; the pipeline refuses to build one.
- **Clamp.** Block compression leaves rgb above alpha on some texels (up to 80/255), which would
  glow as halos under premultiplied blending: the fragment stage takes `rgb = min(rgb, a)` right
  after sampling. This is part of the contract, not an option.
- **Drawing a disposed texture throws.**

`SpriteSheet.load(loader, stem): Promise<SpriteSheet>` loads `stem.json` and the texture beside it
named by the JSON's `image` (its extension swapped for `.ktx2`).

### `render/metalContext.ts` — `MetalContext`

```ts
create(canvas, forceWebGL = false): Promise<MetalContext>   // { renderer, backend, onDeviceLost }
```

Pass `context.renderer` to `Quads.create`. Set `context.onDeviceLost` to be told once when the GPU
is lost (Safari can drop a backgrounded tab's GPU process): the boot code shows a "tap to reload" card.

### `anim/spriteSheet.ts` — `SpriteSheet`

```ts
export type Frame = { name: string; x: number; y: number; w: number; h: number;      // rectangle in the sheet, pixels
  u0: number; v0: number; u1: number; v1: number; headX: number; headY: number;      // head relative to the pivot
  sockets: (Vec2 | null)[] }
export type Clip = { name: string; frames: number[]; fps: number; loop: boolean }
export type SpriteSheet = { texture: Texture; cellW: number; cellH: number; pivotX: number; pivotY: number;
  pivotFractionX: number; pivotFractionY: number; frames: Frame[]; clips: Map<string, Clip>; /* + private lookups */ }
frame(sheet, name): number | null          // load time only
clip(sheet, name): Clip | null             // load time only
socketID(sheet, name): number | null       // load time only
socket(sheet, id, frame, out: Vec2): boolean   // frame path: fills out, false if the frame lacks it
```

### `render/camera.ts` — `CameraView`, `CameraTarget`

```ts
export type CameraView = { x: number; y: number; width: number; height: number }
left(v)  right(v)  top(v)  bottom(v)
export type CameraTarget = { x: number; y: number; vx: number; facing: number; frozen: boolean; flying: boolean; ceremonyY: number | null }
frame(camera, alpha, aspect, out: CameraView): CameraView
```

### `render/quads.ts` — `Quads` (the iOS `QuadRenderer`)

The record is `Quads.Quads`, called `r` everywhere. Every `color` is followed by an `alpha` that
multiplies the colour's own (`c.faded(k)` on iOS → `c, k` here). Texture rectangles are four
scalars `u0, v0, u1, v1` instead of a `SIMD4`.

```ts
// Drawing. x, y in the current view; shapes and images are centred, sprites sit on their pivot.
shape(r, shape, x, y, w, h, color, alpha = 1, blend = Blend.alpha, param = 0, rotation = 0)
orb(r, x, y, size, halo, haloAlpha, core, coreAlpha, coreRatio = 0.4, falloff = 0.2, haloBlend = Blend.alpha)
sprite(r, sheet, frame, x, y, scale = 1, flipX = false, color = WHITE, alpha = 1, blend = Blend.alpha,
       rotation = 0, skew = 0, flash = 0)
spriteScaled(r, sheet, frame, x, y, sx, sy, color = WHITE, alpha = 1, blend = Blend.alpha,
             rotation = 0, skew = 0, flash = 0, hue = 0)          // iOS sprite(…sx:sy:…) and its hue form
image(r, texture, x, y, w, h, u0 = 0, v0 = 0, u1 = 1, v1 = 1, color = WHITE, alpha = 1, blend = Blend.alpha,
      rotation = 0, flash = 0, wrapU = false)                     // also covers the iOS double-precision form
imagePaint(r, texture, x, y, w, h, u0, v0, u1, v1, paint, alpha, lightness, rotation = 0)
quad(r, shape, x, y, w, h, rotation, skew, u0, v0, u1, v1, color, alpha = 1, blend = Blend.alpha, param = 0,
     texture: Texture | null = null, wrapU = false)

// Skins: a painted picture drawn wherever that shape is asked for.
export type Skin = { texture: Texture; u0: number; v0: number; u1: number; v1: number; w: number; h: number }
setSkin(r, shape, skin: Skin | null)

// Views (sticky; switching is free).
setView(r, x, y, width, height)
setViewCamera(r, view: CameraView)
setViewStyle(r, x, y, width, height, style: ViewStyle)
setViewGaps(r, x, y, width, height, style: ViewStyle, gaps: Span[], gapCount: number)
export type ViewStyle = { saturation: number; hazeColor: Color; hazeAmount: number; topFade: number;
  imageHeight: number; raggedWidth: number; raggedOverhang: number }
PLAIN_STYLE

// Glow layer (half resolution, at most two per frame).
beginGlowLayer(r)   endGlowLayer(r)   isGlowLayerAvailable(r)

// Made once. With no renderer it is headless: quads are built, batched and counted but nothing
// is drawn, so game code can be tested under `bun test`.
create(renderer: WebGPURenderer | null = null): Quads

// Frame (the frame driver calls these).
beginFrame(r)   endFrame(r)   screenWidth(r)
// Writable fields: clearColor (assign a constant Color), glowLayersEnabled, renderScale (the frame driver).
// Read-only: viewWidth, viewHeight, drawableWidth, drawableHeight, and the stats quadCount, drawCount,
// glowDrawCount, glowLayerCount, glowCompositeArea, droppedQuads, lostQuads, viewCount, cpuMilliseconds.
```

---

## Part 2 — per package (written by each package's author)

Each package's author writes its page: every exported function with one line on what it does,
plus anything that differs from the iOS engine.

- `docs/engine/render.md` — quads, shaders, textures, camera, parallax, render scale
- `docs/engine/logic.md` — core, anim, fx, physics, text
- `docs/engine/input.md` — input state, touch pad, pointer, keyboard, gamepad, the canvas surface
- `docs/engine/audio.md` — mixer, sound bank, music, voice
