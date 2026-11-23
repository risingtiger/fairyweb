# Engine render: quads, shaders, textures, camera, parallax, render scale

Everything visible except the DOM HUD goes through one instanced quad renderer, `Quads` (the iOS
`QuadRenderer`), drawing **in submission order** with one blend state. It is three.js
`WebGPURenderer` + TSL underneath; game code never touches three (only `src/engine/` imports it).
This page is the web edition of the Render, Shapes and Glow-layer sections of the iOS
`docs/ENGINE-API.md`; units, angles and the frame flow are unchanged (1080-unit-tall views, x right,
y down, radians clockwise).

Modules are namespaces: `import * as Quads from '../../engine/render/quads'`. **Frame path** = may be
called from `step`/`render`; it allocates nothing. Everything else is load or event time.

## Colour, blending, output

- **Gamma space everywhere.** Colours are the spec's byte values ÷ 255, never linearised:
  `ColorManagement` is off, the canvas is written straight (`outputColorSpace` linear passthrough,
  no tone mapping, no intermediate target), textures carry no colour space.
- **Premultiplied, one blend state:** `src × 1 + dst × (1 − srcAlpha)`. `Blend.additive` packs the
  colour premultiplied with alpha 0, which turns the same blend into `src + dst`.
- Verified by pixel readback (Chrome, WebGPU and WebGL2): clear colour (28, 24, 60) reads back
  (28, 24, 60); a 16 × 16 RGBA8 texture drawn one texel per pixel reads back byte-exact (256/256);
  opaque red then blue at 0.5 "over" = (128, 0, 128); opaque red then blue at 0.5 additive =
  (255, 0, 128, 255) (the iOS test); mid grey 128 stays 128.

## `render/metalContext.ts` — `MetalContext` (port of `MetalContext.swift`)

| Export | What it does |
|---|---|
| `MetalContext` | `{ readonly renderer, readonly backend: 'WebGPU' \| 'WebGL2', onDeviceLost: ((reason: string) => void) \| null }`. |
| `create(canvas, forceWebGL = false): Promise<MetalContext>` | Makes and initialises the renderer: opaque, no antialias/depth/stencil, gamma passthrough, `sortObjects` off, pixel ratio 1. WebGL2 when WebGPU is missing or `forceWebGL` (`?webgl`). Pass `context.renderer` to `Quads.create`. |
| `backendName(renderer)` | `'WebGPU'` or `'WebGL2'`. |

**Device loss.** iPadOS Safari can drop a backgrounded tab's GPU process; WebGL2 can lose its
context. Either way three stops rendering for good and the canvas freezes. `create` routes both
(WebGPU's `device.lost`, WebGL2's `webglcontextlost`) to `context.onDeviceLost(reason)`, called
once; **the boot code sets it** and shows a "tap to reload" card. Left null, the loss is logged once
with a clear message.

The iOS pipeline, samplers and white texture live elsewhere on the web (the quad material, the
textures, `quadPasses.ts`); WebGPU's queue paces the CPU, so there is no in-flight semaphore. An
iPad on plain `http://<LAN-IP>` has no secure context, so no WebGPU: it gets the WebGL2 fallback,
which re-sends the whole ~1 MB frame buffer every frame. It is a fallback, not a target.

## `render/color.ts` — `Color` (port of `Color.swift`)

Straight r, g, b, a (0…1, gamma space). `rgba(r, g, b, a = 1)` / `rgb` (bytes 0–255), `hsl(h, s, l,
a = 1)`, `hex(value, alpha = 1)`, `WHITE`, `BLACK`, `CLEAR`. Load time (they make a Color):
`withAlpha`, `faded`, `lerp`, `whitened`. **Frame path** (write a scratch): `set`, `copy`,
`withAlphaInto`, `fadedInto`, `lerpInto`, `whitenedInto`, `hslInto`. Swift's `packed(_ blend)` has no
counterpart: `Quads` premultiplies when it writes the quad. Every draw call takes `color, alpha`
(`c.faded(k)` on iOS → `c, k`).

## `render/shape.ts` — `Shape`, `Blend`, `QuadFlags` (port of `Shape.swift`)

`Shape` (the values the shader switches on), `Blend` (`alpha`, `additive`), `QuadFlags` (`wrapU`,
`fullScreen`, `hue`, `paint`, and the web-only `styled`). See the shape table below.

## `render/quads.ts` — `Quads` (port of `QuadRenderer.swift`, CPU half)

| Export | What it does |
|---|---|
| `create(renderer = null): Quads` | Made once. With `MetalContext.create(…).renderer` it draws (and compiles both pipelines now); with `null` it is **headless**: quads, views, batching and every stat work, nothing is drawn (`bun test`). |
| `Tuning` | `maxQuads` 16 384, `maxBatches` 256, `maxViews` 48, `maxGaps` 16, `maxGlowLayers` 2, `glowScale` 0.5, `viewHeight` 1080. |
| `beginFrame(r)` | Fits the canvas (size × min(dpr, 2) × `r.renderScale`, never 0 × 0), resets the frame, selects the screen view. The frame driver calls it. |
| `endFrame(r)` | Closes an open glow layer, counts draws, uploads the frame (one buffer write), renders the glow passes then the main pass. The frame driver calls it. |
| `screenWidth(r)` | Width of a 1080-tall view at the drawable's aspect. |
| `setDrawableSize(r, width, height)` | Headless only (tests): the drawable size `beginFrame` would take from the canvas. |
| `setView(r, x, y, width, height)` | **Frame path.** Plain view centred on (x, y). Switching is free (the view index rides on each quad). |
| `setViewCamera(r, view)` | **Frame path.** The same from a `CameraView`. |
| `setViewStyle(r, x, y, w, h, style)` | **Frame path.** Textured quads get saturation, haze, top fade. |
| `setViewGaps(r, x, y, w, h, style, gaps, gapCount)` | **Frame path.** Also cuts the first `gapCount` spans of `gaps` out of textured quads with ragged hedge edges. ≤ 16 gaps per frame across views. |
| `ViewStyle`, `PLAIN_STYLE` | `saturation` 1, `hazeColor`, `hazeAmount` 0, `topFade` (fraction of the quad's height) 0, `imageHeight` 1080, `raggedWidth` 120, `raggedOverhang` 60. |
| `shape(r, shape, x, y, w, h, color, alpha = 1, blend = alpha, param = 0, rotation = 0)` | **Frame path.** A procedural shape centred at (x, y). A skinned shape draws its picture instead. |
| `orb(r, x, y, size, halo, haloAlpha, core, coreAlpha, coreRatio = 0.4, falloff = 0.2, haloBlend = alpha)` | **Frame path.** Halo (alpha-blended) + hot core (additive) in one quad. |
| `sprite(r, sheet, frame, x, y, scale = 1, flipX = false, color = WHITE, alpha = 1, blend = alpha, rotation = 0, skew = 0, flash = 0)` | **Frame path.** A sheet frame on its pivot. |
| `spriteScaled(r, sheet, frame, x, y, sx, sy, color, alpha, blend, rotation, skew, flash, hue = 0)` | **Frame path.** Independent scales (negative `sx` mirrors), skew, flash, hue turn (a hue turn has no flash). |
| `image(r, texture, x, y, w, h, u0 = 0, v0 = 0, u1 = 1, v1 = 1, color, alpha, blend, rotation, flash, wrapU = false)` | **Frame path.** A textured quad centred at (x, y). Covers the iOS double-precision form (all numbers are doubles). `wrapU` needs a texture from `Texture.loadRepeatingU`, otherwise it throws. |
| `imagePaint(r, texture, x, y, w, h, u0, v0, u1, v1, paint, alpha, lightness, rotation = 0)` | **Frame path.** Painted `paint`'s colour keeping the light and shade (texels `lightness` light become the colour). |
| `quad(r, shape, x, y, w, h, rotation, skew, u0, v0, u1, v1, color, alpha, blend, param, texture = null, wrapU = false)` | **Frame path.** The raw call; for shapes `u0…v1` are the extra floats. |
| `Skin`, `setSkin(r, shape, skin \| null)` | A painted picture drawn wherever that shape is asked for; only the shape colour's alpha is kept. |
| `beginGlowLayer(r)`, `endGlowLayer(r)`, `isGlowLayerAvailable(r)` | **Frame path.** See the glow layer. |
| Writable fields | `clearColor` (game code; assign a constant `Color`), `glowLayersEnabled` (game code / `?noGlowLayer`), `renderScale` (**the frame driver** copies `RenderScale.update`'s result in before `beginFrame`), `quadCount` (tests may zero it to count one draw call). |
| Read-only fields | `drawableWidth/Height` (pixels, from the canvas at `beginFrame`), `viewWidth/Height`, `renderer`, `passes`; stats of the last frame: `quadCount`, `drawCount`, `glowDrawCount`, `glowLayerCount`, `glowCompositeArea`, `droppedQuads` (past 16 384), `lostQuads` (textured quads with no batch left, past 256), `viewCount`, `cpuMilliseconds` (beginFrame → end of endFrame). Everything else on the record is internal (`data`, batches, view and glow state): `readonly` to game code, written only inside `quads.ts`. |

Texture coordinates are always 0…1 of the **original image**: `Quads` multiplies them by the
texture's `uMax`/`vMax` (padding, below) when it writes the quad — sheet frames included.

### Batching rule (differs from iOS)

A **batch** is a run of consecutive quads of one pass that share **one texture**; each batch is one
draw call. A quad that needs a different texture than the open batch's starts a new batch.
Procedural shapes never break a batch (they join whatever is open; a batch of only shapes binds a
1 × 1 white texture), and view switches never break one. `endGlowLayer` starts a new main batch
(the layer's quads sit between in the buffer); the composite claims it, so the shapes after it join.
iOS bound 8 textures per draw, so the web makes more draws where several sheets interleave: one
sample per fragment and one texture binding per draw are what keep the WebGPU fragment stage
cheap. Watch `drawCount` in the stats; draw order is the Swift's and is never changed to save draws —
raise any reordering with the coordinator. Out of batches (256), textured quads are lost (as on
iOS), counted in `lostQuads` and warned about once; past 16 384 quads every quad is dropped and
counted in `droppedQuads`.

### The glow layer

```ts
Quads.beginGlowLayer(r)
Quads.shape(r, Shape.disc, cam.x, cam.y, 2.2 * cam.width, 2.2 * 1080, TINT, light, Blend.alpha, 1)
Quads.shape(r, Shape.glow, fx, fy, 2600, 2600, BLOOM, 1, Blend.additive, 0.2)
Quads.endGlowLayer(r)
```

- Quads between the brackets render into a half-resolution RGBA8 target (premultiplied, cleared to
  transparent each frame, same shader, same views), its own pass before the main pass.
- At `endGlowLayer` one `fullScreen` quad lays the layer over what is drawn so far, covering only
  the screen rectangle the layer's quads reach (rotated, skewed bounds + two glow pixels;
  `glowCompositeArea`). Alpha and additive quads inside composite as if drawn inline.
  Measured: glow layer vs `glowLayersEnabled = false` over a full parallax scene with big soft
  quads: 83.5 % of channels identical, 16.5 % differ by 1, max 3 (8-bit target rounding, half-res
  filtering at edges), on WebGPU and WebGL2.
- At most two per frame; a third (or `glowLayersEnabled` false, `?noGlowLayer`) draws inline. An
  empty or entirely off-screen layer costs nothing; a layer left open is closed by `endFrame`.
- Each used layer adds a pass, its draws (`glowDrawCount`, `glowLayerCount`) and one composite quad.
  Never put crisp things in it.

## `render/texture.ts` — `Texture` (port of `TextureLoader.swift`)

Every field of both records is `readonly`; only this module writes (`disposed`) through a private
mutable alias.

| Export | What it does |
|---|---|
| `Texture` | `name`; `width`, `height` (the image's **original** size, pixels, from `fairyweb.size`); `uMax`, `vMax` (original ÷ file size, 1 unless padded); `gpu` (the three texture, null headless); `repeatU` (loaded with `loadRepeatingU`); `disposed`. Compare with `===`. |
| `Loader` | `renderer` (null headless), `ktx2` (three's `KTX2Loader`, null headless), `disposed`. |
| `createLoader(r: Quads.Quads): Loader` | Once per level is fine: a KTX2Loader with **2** transcoder workers (`Tuning.workerLimit`; three's default is 4, each keeping a WASM heap as large as its largest job), transcoder at `./vendor/basis/`. Headless quads make a loader that cannot load. |
| `disposeLoader(loader)` | Ends the workers and their WASM heaps. Call it once a level's textures have loaded; make a new loader for the next level. Loading with a disposed loader throws. |
| `load(loader, stem): Promise<Texture>` | `stem + '.ktx2'` through `Bundle`; reads `fairyweb.size` from the bytes, transcodes (ASTC on Apple GPUs, BC7 on desktop; the chosen format is logged once per session, loudly if uncompressed), uploads now, then **frees the CPU copy** of the mips (WebGPU; the WebGL2 fallback keeps it). Clamp in U and V, linear + linear-mip filtering, no colour space. Throws if the file is missing, is not KTX2, lacks a valid `fairyweb.size`, or has a malformed key/value block. |
| `loadRepeatingU(loader, stem): Promise<Texture>` | The same, repeating in U (parallax layers). Throws if the file was padded in width (`uMax ≠ 1`; the pipeline refuses to build one). |
| `dispose(texture)` | Frees the GPU texture (a level's textures when the next level takes over; iOS relied on ARC). Its batch meshes go to the next new texture. Drawing it afterwards throws. |
| `fromBytes(loader, name, w, h, bytes, repeatU = false): Texture` | A texture from premultiplied RGBA bytes, top row first, no mips (generated pictures, the self-test). |
| `create(gpu, name, w, h, repeatU = false, uMax = 1, vMax = 1): Texture` | Wraps a three texture (or none, headless: tests) — Swift's `Texture.init`. |

**What throws when (wrapU).** `Quads.image`/`Quads.quad` with `wrapU = true` throw at once if the
texture's `repeatU` is false. A `repeatU` texture always has `uMax` 1 (checked by
`loadRepeatingU`), so its u may run past 0…1. `ParallaxLayer.create` throws for a texture without
`repeatU`. Any draw with a disposed texture throws.

- **Files:** KTX2, UASTC + zstd, premultiplied at build time, linear transfer, top-left origin,
  mips inside (sheets 4 levels, scenes the full chain). The DFD premultiplied flag is not read.
- **Padding** (`render/ktx2Header.ts`): compressed textures must be multiples of 4, so the pipeline
  pads with the last column/row and records the original size as `fairyweb.size` = `"WxH"`. The
  loader reads that key from the file's bytes *before* handing them to the transcoder; then
  `uMax = width / fileWidth`, `vMax = height / fileHeight`. Measured on `pip-wings` (622 × 569 in
  624 × 572): drawn one image pixel per screen pixel, the right-hand part matches the source PNG
  with mean |Δ| 3.1/255; one pixel off would be 19.6. The self-test checks it byte-exactly on an
  8 × 8 file holding a 6 × 6 image.
- **Clamp:** the fragment stage takes `rgb = min(rgb, a)` right after sampling (block compression
  leaves rgb up to 80/255 above alpha, which glows as halos under premultiplied blending). Not for
  the glow composite, whose additive light is rgb above alpha on purpose.
- **wrapU:** iOS chose a repeat-U sampler per quad. On the web the sampler belongs to the texture
  (one sample per fragment, one binding per draw), so a looping strip is loaded with
  `loadRepeatingU`; the u range is passed unwrapped (no `fract`, so derivatives and mip selection
  stay continuous) and the hardware repeat filters across the seam; the pipeline builds those mips
  with wrapping edges. Measured at the meadow's tile seams (on test encodes of the same art): the
  column difference at the seam sits at the 73rd–75th percentile of all columns for sky and hills
  (no seam); the ground's seam is at the 99.8th percentile because `ground.png` itself does not
  tile (its own wrap difference is in its top 0.05 %).
- Measured texel fidelity, fairy sheet at one texel per pixel vs the source PNG premultiplied:
  mean |Δ| 3.5/255, bias −0.15 (an sRGB mix-up would show a bias of tens), partial-alpha mean 5.6.

## `render/camera.ts` — `Camera`, `CameraView`, `CameraTarget`, `LevelCamera` (port of `Camera.swift`)

| Export | What it does |
|---|---|
| `CameraView`, `left/right/top/bottom(v)` | Centre and size, world units. |
| `CameraTarget` | `x`, `y` (feet), `vx`, `facing`, `frozen`, `flying`, `ceremonyY`. |
| `LevelCamera` | A level's camera as a record of functions: `centre(out)`, `update(dt, target)`, `frame(alpha, aspect, out)`, `reset(x, y)`. |
| `Tuning` | Spec 2.4: `restY` −335, lead 150 + 0.22 vx (±320), smoothing 0.7 / 0.16 / 0.22 / 0.32 s, limits 420 / 130, `topLimit` −2420, … |
| `create(x = 0, y = restY, topLimit = Tuning.topLimit)` | At rest. |
| `reset(c, x, y = restY)` | Jump there with no lead. |
| `update(c, dt, target)` | **Frame path.** Lead (held while frozen), framing, damped follow, hard limits. |
| `clampY(c, feetY)` | **Frame path.** Centre y within [feet − 420, feet + 130], kills outward velocity. |
| `frame(c, alpha, aspect, out)` | **Frame path.** Interpolated view, 1080 tall. |
| `centre(c, out)`, `levelCamera(c)` | Current centre; the `LevelCamera` record (load time). |

`render/fixedCamera.ts` — `FixedCamera` (`create(x, y)`, `centre`, `update` (nothing), `frame`,
`reset`, `levelCamera`): a camera that holds still.

## `render/parallaxLayer.ts`, `render/parallaxBackground.ts` (port of `ParallaxBackground.swift`)

| Export | What it does |
|---|---|
| `ParallaxLayer.create(texture, scale, top, factorX, factorY, saturation = 1, fogColor = WHITE, fogAmount = 0, fadeTop = 0, isGround = false)` | One layer (needs a `loadRepeatingU` texture). `tileWidth(layer)`, `height(layer)`. |
| `ParallaxBackground.create(layers)` | Back to front; `layers` may be replaced. |
| `draw(bg, r, camera, holes, drawBeneath)` | **Frame path.** Non-ground layers, then `drawBeneath(r)` in the plain camera view, then the ground with `holes` cut out (only gaps within `gapMargin` 200 of the view, ≤ 16). Ends on the camera view. Pass a function made once, never a closure written at the call. |
| `drawBack(bg, r, camera)`, `drawGround(bg, r, camera, holes)` | **Frame path.** The two halves. |
| `Tuning` | `restY` −335, `raggedWidth` 120, `raggedOverhang` 60, `gapMargin` 200. |

Each layer is one quad over the view in its own styled view (centre x = camera.x × factorX, y =
restY + (camera.y − restY) × factorY), u anchored to the world in double precision.

## `core/renderScale.ts` — `RenderScale` (no Swift counterpart)

| Export | What it does |
|---|---|
| `create(pinned = null)` | At scale 1, or fixed at `pinned` (`?renderScale=`). |
| `update(rs, frameSeconds): number` | **Frame path.** Feed every displayed frame's duration; returns the scale. |
| `setPaused(rs, paused)` | No sampling while a level loads (hitches are not GPU load). |
| `reset(rs)` | Back to 1 (or the pinned value), governing again: at each level start. |
| `Tuning` | `steps` 1 → 0.85 → 0.75 → 0.6, `budgetMs` 18, `holdSeconds` 2, `settleSeconds` 1, `minImprovement` 0.15, `smoothing` 0.1, `maxFrameSeconds` 0.25. |

When the smoothed frame time stays over budget for 2 s the next scale down is tried — as a
**probe**: if one second later the frame time has not dropped by 15 %, the slowness was not fill
rate (Low Power Mode's 30 Hz cap, vsync, the CPU), so the step is undone and the governor latches
until `reset`. A step that helped is kept; it never steps back up within a level. The boot code /
frame driver feeds it, pauses it around loads, resets it per level, and copies the scale into
`r.renderScale`; `Quads.beginFrame` resizes the canvas when it changes.

## Shapes

`p` = local position −1…1 (y down), `r = |p|`, `k = param`. Colour = tint × coverage unless noted.

| Shape | `param` (k) | Look |
|---|---|---|
| `texture` 0 | flash toward white 0…1 (hue turn with `QuadFlags.hue`) | Textured quad (`sprite`/`image`). |
| `glow` 1 | (1 − r)^(2 + k); 0.2 soft … 1 tighter; −1.4 dense | Soft radial glow. |
| `sparkle` 2 | — | Four-point twinkle. |
| `ring` 3 | thickness 0.05 … 0.15 | Soft ring touching the edge. |
| `crescent` 4 | — | Slash bulging toward +x. |
| `orb` 5 | core ratio (0 → 0.4); `Quads.orb` for full control | Halo + additive core. |
| `disc` 6 | 0 very soft … 1 hard | Soft ellipse. |
| `beam` 7 | sideways sharpness | God ray from −x, widening toward +x. |
| `heart` 8 | edge softness | Heart, point down. |
| `box` 9 | corner radius 0 … 1 | Rounded rectangle. |
| `star` 10 | inner radius (0 → 0.38) | Five-point star. |
| `island` 11 | whole-number seed (aspect from w/h) | Floating meadow island, its own colours × tint; surface at local y −0.38. |
| `fade` 12 | solid from k of the way down | Vertical gradient. |
| `cloud` 13 | softness (0.55 typical) | Cumulus puff. |
| `arrow` 14, `hand` 15, `wand` 16, `twinkles` 17, `butterfly` 18 | — | Touch-pad icons. |
| `moon` 19, `fish` 20 | grows the edge outward (outline) | Crescent moon; fish facing right. |

The shader (`shaders/`, all TSL) is `Shaders.metal` line for line: same constants, same formulas,
integer hash, value noise, Worley cells, the island, the ragged gap cut-outs.

## How a frame reaches the GPU (and why)

- **One storage buffer** of vec4 holds the frame's 48 views, 16 gaps and up to 16 384 quads (64
  bytes each: uv rect, centre + size, premultiplied colour, rotation/skew/param/packed word;
  `shaderTypes.ts`). `endFrame` sends the used part with **one** `writeBuffer` (a persistent update
  range on one `StorageBufferAttribute`). No uniforms at all: per draw three binds only the texture,
  its sampler and the buffer.
- **No vertex attributes.** The vertex stage finds its quad from `vertex_index` (a shared 16-bit
  index buffer on WebGPU — 32-bit on WebGL2, which restarts primitives at 0xFFFF — 4 vertices per
  quad), so a batch is just an index range of the one buffer (three has no
  first-instance offset). The view index rides on the quad; views and gaps are read from the same
  buffer (style reads only for `styled` quads).
- **Batches are pooled meshes, one pool per texture**, so a mesh always shows the same texture and
  its bind group never changes; `onBeforeRender` points the single material's texture node at the
  mesh's texture. One material, one shader build, two pipelines (canvas and glow-target formats,
  both compiled in `create`). Each pass fills the one scene's children in order; `sortObjects` off.
- **Fragment stage:** the texture sample and every derivative (`dpdx`/`dpdy` of p, `fwidth(r)`) come
  first, in uniform control flow, then a real branch on the shape id (checked in the generated WGSL).
  Shapes that anti-alias with `fwidth(d)` of their own distance (heart, box, star, arrow, moon, fish)
  evaluate d at the neighbouring pixel in x and in y as well (three emits `dpdy` negated, so the y
  neighbour is the one above). p is affine across a quad, so its derivatives are exact; the result
  is a per-pixel forward difference where the hardware takes one per 2 × 2 quad, so they agree to
  within the change of d's slope over a pixel. Shape quads sample texel (0, 0) at mip 0.
- **WebGL2 fallback** (`?webgl`) works: the buffer is read through three's PBO texture, which is
  re-sent whole each frame (~1 MB; fallback only); the self-test passes 10/10 there too.

## Measured (Chrome on this Mac, WebGPU, 2048 × 1536 drawable; frames paced by GPU completion)

| Frame | Quads | Draws | CPU ms (build + submit) | of which submit |
|---|---:|---:|---:|---:|
| Demo scene (parallax, grid, fairies, glow layer) | 104 | 11 | 0.064 | 0.056 |
| + 2 400 stress quads | 2 504 | 12 | 0.20 | 0.084 |
| + 7 900 stress quads | 8 004 | 12 | 0.53 | 0.18 |
| + 25 / 100 / 200 extra batches | 129 / 204 / 304 | 36 / 111 / 211 | 0.067 / 0.12 / 0.20 | 0.058 / 0.11 / 0.19 |

Cost per additional batch ≈ 0.75 µs on this machine (36 → 211 draws: +0.13 ms). "Build" includes
the demo's own per-quad maths. Expect the A12X in Safari to be roughly 3–5× slower on the CPU:
about 0.6–1 ms for 2 500 quads, 2–2.7 ms for 8 000, 3–4 µs per draw — inside the 6 ms budget.

**Allocation:** our frame path allocates nothing. `tests/engine/render/allocation.test.ts` runs a
full headless frame (every draw call, views past the 48-view limit, gaps, a glow layer, parallax,
16 384 quads and a dropped one) in three windows of 2 000 frames after a collection and requires
JSC's `heapCapacity` — which grows with every block the allocator takes and does not wait for a
collection — to stay exactly unchanged; it measures 0, and catches as little as three small arrays
per frame (≈230 KB per window). Inside three.js and the browser's WebGPU bindings, `render()`
allocates per pass and per draw (command encoder, pass, command buffer and canvas-view wrappers,
`renderBundles = []`, descriptor objects); Chrome's `performance.memory` is too coarse to give a
reliable figure, but it is of the order of a few KB per frame: a young-generation collection every
few seconds, not avoidable without patching three.

## Differences from the iOS renderer

- One texture per draw instead of 8 slots (see the batching rule); `endGlowLayer` opens a fresh main
  batch instead of copying slots; the glow composite is a batch of its own texture.
- U addressing belongs to the texture (`loadRepeatingU`), not the quad; `wrapU` on a clamped texture
  throws.
- f32 instance data (64 bytes) instead of 48 bytes with halves; positions keep full precision.
- `fwidth(d)` of shape distances by per-pixel forward differences (WGSL uniformity); within the
  change of slope over one pixel of the hardware's per-quad difference.
- Textures come pre-premultiplied in KTX2; original size from `fairyweb.size`, UVs scaled on the CPU;
  `rgb = min(rgb, a)` after sampling; `Texture.dispose`.
- The canvas size and render scale are the renderer's business (`beginFrame`); iOS's host set
  `drawableSize`.
- No GPU timer, no in-flight semaphore, no load-time premultiply kernel; device loss is reported
  (`MetalContext.onDeviceLost`); the render scale governs itself (`RenderScale`).

## Gotchas for game porters

- Pass UVs in 0…1 of the original image, never of the file; never pre-scale by `uMax`.
- `drawBeneath` and any callback: a function made once. A closure at the call allocates per frame.
- Interleaving two sheets sprite by sprite costs a draw each time; shapes in between cost nothing.
  Past 256 batches textured quads are lost: watch `lostQuads` (and the one-time console warning).
- Keep `Quads` stats reads after `endFrame`; `endFrame` recomputes `drawCount` and friends (as iOS).
- `Texture.dispose` a level's textures only after the last frame that draws them; drawing one after
  throws.
- A third glow layer silently draws inline; crisp things in a glow layer go soft.
- Headless (`Quads.create(null)`) behaves exactly like the GPU path for counts: test game drawing
  under `bun test` with `Texture.create(null, name, w, h)` textures and `Quads.setDrawableSize`.
- `Color.WHITE`/`BLACK`/`CLEAR` and `Quads.PLAIN_STYLE` are frozen: copy them (`{ ...PLAIN_STYLE }`)
  to make a variant.
- `Texture.disposeLoader` after a level's loads; a new `createLoader` for the next level.

## Self-test (`?demo=render&selftest`, `window.__demo.selfTest()`)

Ten checks by readback and inspection, each reporting what it read: clear-colour passthrough;
byte-exact texture passthrough (16 × 16 RGBA8); premultiplied "over" (128, 0, 128) and additive
(255, 0, 128); three textures interleaved A B C A B in one frame, 5 draws, each showing its own
texels; a texture first used mid-frame; a padded texture's UV mapping (6 × 6 image in an 8 × 8 file,
36/36 exact, no padding visible); the `min(rgb, a)` clamp (rgb above alpha clamped, rgb under alpha
0 gone); the glow layer within 3/255 of inline; the storage attribute's single persistent upload
range and its byte count; the generated shader (no texture-matrix uniform; sample and derivatives
ahead of the shape branch). Chrome on this Mac: **10/10 on WebGPU and 10/10 on WebGL2**. Breaking
the `clearUpdateRanges` or `updateMatrix` coupling (below) makes the matching check fail with a
specific message (tried).

## three.js internals this renderer relies on (r187)

All three were verified against three r187's source; each is guarded by the self-test. If three
changes, these break silently (no error), so re-run the self-test on every three upgrade.

1. **The texture swap in `onBeforeRender`.** One material serves every batch; each batch mesh's
   `onBeforeRender` sets the shared texture node's `value` to the mesh's texture. This relies on
   `Renderer.renderObject` calling `object.onBeforeRender` (`src/renderers/common/Renderer.js:3924`)
   before `_renderObjectDirect` updates the bindings (`Renderer.js:4083`), and on
   `NodeSampledTexture.update` / `NodeSampler.update` re-reading `textureNode.value`
   (`src/renderers/common/nodes/NodeSampledTexture.js:58`, `NodeSampler.js:48`). If three cached the
   value or reordered those calls, every batch would show one texture. Guard: "interleaved textures
   A B C A B" and "a texture first used mid-frame".
2. **The persistent upload range.** The storage attribute holds one update range object whose
   `count` changes per frame; three would drop it after each upload
   (`src/renderers/webgpu/utils/WebGPUAttributeUtils.js:328` calls `clearUpdateRanges()`, ranges read
   at `:272`), so `clearUpdateRanges` is replaced on that attribute by a no-op. If three stopped
   calling it the override is harmless; if it read ranges differently, the upload could shrink to
   nothing (stale quads) or grow to the whole 1 MB buffer each frame. Guard: "one persistent upload
   range".
3. **No texture matrix.** A TextureNode made without a uv turns on `updateMatrix`
   (`src/nodes/accessors/TextureNode.js:190`), and `sample()` (`:804`) clones through that
   constructor, so three adds a per-object `mat3` uniform and a multiply per fragment (`:480`). The
   material sets `updateMatrix = false` on the sampled node. If the flag moved, the uniform would come
   back: correct pictures, but a uniform buffer per draw. Guard: "shader: no uv matrix".

On the WebGL2 fallback, three copies a storage attribute into a DataTexture over a new, padded array
once (`src/renderers/webgl-fallback/nodes/GLSLNodeBuilder.js:472–478`) and never refreshes it; the
renderer copies the frame into that array and flags the texture each frame.
