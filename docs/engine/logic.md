# Engine logic: core, anim, fx, physics, text

The engine's non-rendering half: the fixed-step loop and the frame driver, maths, sprite sheets
and animation, particles and swarms, terrain, the stroke font. Each module is a translation of the
Swift file named on its first line and keeps that file's numbers, order of operations and edge
behaviour; this page lists every export with one line on what it does, then what differs from iOS.

Modules are namespaces (`docs/PORTING.md` §2): `import * as ParticlePool from '../../engine/fx/particlePool'`.
Free functions (`clamp`, `lerp`, `closed`, …) are imported by name. **Frame path** marks what you
may call from `step` / `render`: it allocates nothing. Everything else is load or event time.

## Frame flow

`FrameDriver.start(driver)` runs this once per `requestAnimationFrame` (or call
`FrameDriver.frame(driver, seconds)` yourself):

1. `GameLoop.beginFrame(loop, t0)` turns the real time since the last frame (capped at 0.25 s)
   into 0–6 steps of exactly 1/120 s (the first frame, and the first after a hidden tab, runs one).
2. `scene.frameBegan(loop, frameDt)`: poll input. `frameDt` is the real gap, capped at 0.25 s
   (1/120 on the first frame).
3. n × `scene.step(GameLoop.dt, loop.now)` then `GameLoop.endStep(loop)`. A step sees `loop.now`
   *before* it advances: the very first step runs at t0 − 1/120. Keep a `prev` copy of anything
   that moves, before you move it.
4. `Quads.beginFrame(r)` → `scene.render(r, loop.alpha)` → `Quads.endFrame(r)`. Draw moving things
   at `lerp(prev, current, alpha)`. Particles are not interpolated (spec).
5. `scene.frameEnded()`: `InputSystem.endFrame`.
6. Stats (`driver.stats`).

On `visibilitychange` to hidden the loop forgets its time history (`GameLoop.reset`) and so does
the driver's `frameDt`, so coming back runs one step instead of catching up. Clock:
`performance.now() / 1000`; `loop.now` is in the same timebase, as the input timestamps are.

## core

### `core/gameLoop.ts` — `GameLoop` (port of `Engine/Core/GameLoop.swift`)

| Export | What it does |
|---|---|
| `Tuning` | `dt` 1/120 s, `maxStepsPerFrame` 6, `maxFrameTime` 0.25 s. |
| `dt` | The step for simulation code, 1/120 (Swift's `GameLoop.dt`; a double here, not `Float(1/120)`). |
| `create()` | A loop that has never run a frame. |
| `beginFrame(loop, time)` | Starts a frame at wall time `time` (s); returns how many steps to run. First frame: 1. Over 6: 6, and the extra time is dropped. |
| `endStep(loop)` | After each step: `now += dt`, recomputes `alpha`. |
| `reset(loop)` | Forget the time history (the next frame is a first frame). |
| fields | `now` (simulated clock, s), `alpha` (0…1), `stepsThisFrame`, `stepsRequested`, `stepCount`, `frameTime`, `frameStart`: read only. `accumulator`, `lastFrame`: private. |

### `core/frameDriver.ts` — `FrameDriver`, `GameScene`, `FrameStats` (port of `Engine/Core/FrameDriver.swift`)

| Export | What it does |
|---|---|
| `type GameScene` | `{ frameBegan(loop, frameDt), step(dt, now), render(r, alpha), frameEnded() }`, all required. |
| `type GameSceneParts` | The same with `frameBegan` and `frameEnded` optional (input of `withDefaults`). |
| `withDefaults(parts)` | Makes a `GameScene`, filling the two optional hooks with no-ops (the Swift protocol extension). |
| `type FrameStats` | `fps`, `cpuMilliseconds`, `simMilliseconds` (averaged over 0.5 s), `frameCpuMilliseconds`, `frameSimMilliseconds` (last frame), `quads`, `draws`, `glowDraws`, `glowLayers`, `glowArea`, `droppedQuads`, `steps` (last frame), and `drawableWidth`, `drawableHeight`, `renderScale`, which the driver never writes: the boot code fills them from the renderer once the render package is merged. No `gpuMilliseconds`. |
| `type Host` | What the driver needs from the browser: `now()` (s), `requestFrame(cb)`, `cancelFrame(handle)`, `visibility` (a `VisibilitySource` or null). |
| `type VisibilitySource` | The part of `document` used: `visibilityState`, `add/removeEventListener('visibilitychange', …)`. |
| `browserHost()` | The real `performance.now`, `requestAnimationFrame`, `document` (browser only: tests and scripts pass their own `Host`). |
| `Tuning` | `statsWindow` 0.5 s, `displayRateEvery` 1 s. |
| `create(renderer, host = browserHost())` | The driver for a `Quads` record: fields `renderer`, `loop`, `scene` (set it before `start`), `stats`, `logsDisplayRate`, `host`, `running`. |
| `start(driver)` | Starts a frame per animation frame and the hidden-tab listener. Twice is harmless. Each animation frame requests the next one before running, so exactly one request is ever pending: `stop`, or `stop` then `start`, from inside a frame leaves one chain (or none), and a frame that throws does not end the loop. |
| `stop(driver)` | Cancels the pending frame and removes the listener. A scene may call it mid-frame (the current frame finishes). |
| `frame(driver, t0)` | One whole frame at wall time `t0` (s) — the frame flow above. For tests and automation (a hidden pane throttles rAF). With no scene it does nothing. Frame path. |
| `logsDisplayRate` | When true, logs once a second `[fps] drawn (web: no present times) 60.0 fps over 60 frames (gaps a–b ms, 0 not shown) · drawable W×H · render scale s`. |

`cpuMilliseconds` is the steps plus everything from `Quads.beginFrame` to the end of `Quads.endFrame`
(iOS subtracts the time spent waiting for a drawable; the web never waits there).

### `core/presentClock.ts` — `PresentClock` (port of `PresentClock` in `FrameDriver.swift`)

The driver's `[fps]` bookkeeping. `create()`, `makeWindow()` (an empty `Window`: `frames`, `first`,
`last`, `minGap`, `maxGap`, `dropped`), `add(clock, time)` (a frame at `time`; `time ≤ 0` counts as
not shown), `take(clock, out)` (copies the window into `out`, starts a new one).

### `core/closedRange.ts` — Swift's `ClosedRange<Float>`

| Export | What it does |
|---|---|
| `type ClosedRange` | `{ lowerBound, upperBound }` — the Swift names, so `r.lowerBound` ports unchanged. |
| `closed(lowerBound, upperBound)` | Swift's `a...b` as a new record: constants and load time. Throws on a reversed range, as Swift traps. |
| `set(out, lowerBound, upperBound)` | Frame path: `out = a...b` into a range you keep (same throw). |
| `copy(from, into)` | Frame path: Swift's range assignment, field by field. |

**Constants** (recipes, `Tuning` tables) are written `closed(a, b)` and made once at load time:
`speed: 175...500` → `speed: closed(175, 500)`; a fixed `14...14` → `closed(14, 14)`. Read one on
the frame path as `Rng.range(rng, r.lowerBound, r.upperBound)`.

**Ranges built or stored per step** (the climb's `candidateSpan(stop:)`, the camera's
`show: ClosedRange<Float>?`) keep one record made at load time and fill it:
`ClosedRange.set(this.span, lo, hi)` for `span = lo...hi`, `ClosedRange.copy(src, this.show)` for
`show = src` (import the module as `import * as ClosedRange`). A Swift optional range becomes the
record plus a `hasShow` flag, or `null` while unset and the kept record otherwise — never a new
`closed(…)` per step.

### `core/math.ts` (port of `Engine/Core/Math.swift`, free functions)

| Export | What it does |
|---|---|
| `type Vec2` | `{ x, y }`. Stored state only: frame-path maths is written out in scalars. |
| `TAU` | 2π. |
| `clamp(x, lo, hi)` | `min(max(x, lo), hi)`. |
| `sat(x)` | Clamp to 0…1. |
| `lerp(a, b, t)` | `a + (b − a)·t`, t unclamped (the Vec2 overload is written out in scalars). |
| `smooth(t)` | t²(3 − 2t), t not clamped. |
| `smoothstep(a, b, x)` | `smooth(sat((x − a)/(b − a)))`. |
| `approach(v, target, maxDelta)` | Toward target by at most maxDelta, never past it. |
| `fract(x)` | `x − floor(x)`, also for negatives. |
| `f32(x)` | `Math.fround`: a value as Swift's `Float` holds it. Set a timer, or round the limit it is compared with. |
| `f32Add(t, dt)` / `f32Sub(t, dt)` | `t ± dt` as Swift's `Float` computes it (`dt` rounded too). Accumulate timers with these. Frame path. |
| `hslToRGB(h, s, l, out)` | Spec hsl (h in turns, wrapping) to rgb 0…1, into `out` `{ r, g, b }`. Frame path. |

### `core/span.ts` — `Span`

`create(left, right)`, `width(s)`, `middle(s)`, `containsStrictly(s, x)` (edges don't count). Fields
`left`, `right`.

### `core/spring.ts` — `Spring`

`create(stiffness, damping, value = 0, target = 0)`; `update(s, dt)` (semi-implicit Euler:
`velocity += (−k(value − target) − c·velocity)·dt; value += velocity·dt`); `kick(s, v)` (adds to
the velocity). Fields `stiffness`, `damping`, `value`, `velocity`, `target`. Frame path.

### `core/damped.ts` — `Damped`

`create(value = 0)`; `follow(d, target, smoothing, dt)` (critically damped glide over about
`smoothing` s, never overshoots; returns the new value); `reset(d, value)` (there, at rest). Fields
`value`, `velocity`. Frame path.

### `core/rng.ts` — `Rng` (mulberry32; the spec's seeds reproduce)

| Export | What it does |
|---|---|
| `create(seed)` | A generator (seed taken as a UInt32). |
| `copy(rng)` | A new generator at the same point (Swift copies the struct to fork a sequence). Load time. |
| `seed(rng, seed)` | Restarts `rng` at `seed` exactly as `create(seed)` would start, in place; returns it. Frame path. |
| `nextUInt32(rng)` | The next raw 32-bit output. |
| `nextDouble(rng)` | output / 2³², the old game's exact value. |
| `next(rng)` | 0..<1 with 24 bits, Swift's `Float` value exactly. |
| `range(rng, a, b)` | Uniform a…b. |
| `spread(rng, m)` | Uniform −m…m. A zero `m` still uses a number. |
| `chance(rng, p)` | True with probability p. |
| `int(rng, n)` | 0..<n; the product is rounded to 32 bits as Swift's `Float` is, so indices match iOS. |
| `sign(rng)` | −1 or +1. |
| `spawnCount(n, rng)` | floor(n) plus one more with probability fract(n) (note: `n` first). |

All but `create` and `copy` are frame path. Pass the record, never a copy, where Swift passed `inout`.

Swift draw code often makes a generator per frame or per item (`BossScene`, `BattleMagic`,
`SpellMagic`, `BossFinale`), e.g. `var g = Rng(seed: UInt32(truncatingIfNeeded: tick &* 37 &+ i &* 149))`.
`Rng.create` allocates, so keep one module-level scratch and reseed it at each use (`seed` takes
the low 32 bits, as `truncatingIfNeeded` does; write `&*` as `Math.imul`):

```ts
const sparkleRng = Rng.create(0)                                   // module level, made once
// in draw, per item:
const g = Rng.seed(sparkleRng, Math.imul(tick, 37) + Math.imul(i, 149))
```

### `core/bundle.ts` — `Bundle` (the web's `Bundle.main`; no Swift file)

`init(indexUrl = './assets/index.json')` (fetch the index once at boot); `use(baseUrl, files)`
(install an index directly: tests, and `init`); `url(path)` (`./assets/<path>?v=<hash>`, throws if
unknown); `has(path)`; `audioUrl(stem)` (whichever audio file the pipeline made, preferring m4a,
ogg, opus, mp3, flac, wav; throws if none); `hasAudio(stem)`; `fetchJson<T>(path)`;
`fetchBytes(path)` (both throw on a failed response, naming the path).

### `core/prefs.ts` — `Prefs` (the web's `UserDefaults`; no Swift file)

`bool(key, fallback = false)` / `setBool`, `number(key, fallback = 0)` / `setNumber` (a stored
non-number gives the fallback), `string(key)` (null if unset) / `setString`, `json<T>(key)` /
`setJson`, `remove(key)`. Keys keep their iOS names (`fairywings.muted`). Storage is probed once
on first use; if the browser refuses it (Safari with "Block All Cookies" throws a `SecurityError`
on any `localStorage` access) the preferences live in a `Map` for the session instead, so the game
still starts and nothing is remembered. A write refused later (storage full) still throws.

## anim

### `anim/spriteSheet.ts` — `SpriteSheet`, `Frame`, `Clip` (port of `Engine/Anim/SpriteSheet.swift`)

| Export | What it does |
|---|---|
| `type SpriteSheet` | `texture`, `cellW`, `cellH`, `pivotX`, `pivotY` (pixels), `pivotFractionX/Y`, `frames`, `clips: Map<string, Clip>`; `frameIndex`, `socketNames` are private lookups. |
| `type Frame` | `name`, `x, y, w, h` (pixels), `u0, v0, u1, v1`, `headX, headY` (relative to the pivot, y down; (0, 0) if the JSON has none), `sockets` (indexed by socket id; null = this frame lacks it). |
| `type Clip` | `name`, `frames` (sheet frame indices), `fps`, `loop`. |
| `makeClip(name, frames, fps = 1, loop = false)` | Swift's `Clip(name:frames:fps:loop:)`; `name` is required. Load time. |
| `load(loader, stem)` | Fetches `stem.json` through `Bundle.fetchJson` and the texture named by its `image` from the same folder through `Texture.load(loader, folder/imageStem)` (so `sprites/fairy/fairy.json` with `"image": "fairy.png"` loads `sprites/fairy/fairy.ktx2`). Errors name the file. |
| `decode(json, texture)` | The Swift `init(json:texture:)`: frames in reading order of their cells (top row first, left to right), uv = rectangle / texture size, heads, sockets, clips (unknown frame names dropped; fps 1 and loop false by default). Throws on a missing `image`, `cell`, `pivot` or `frames`. |
| `type SheetFile`, `SheetFrame`, `SheetAnimation` | The JSON's shape (extra keys such as `source` are ignored). |
| `textureStem(stem, image)` | The texture name `load` uses. |
| `frame(sheet, name)` | Frame index or null. Load time. |
| `clip(sheet, name)` | The clip or null. Load time. |
| `socketID(sheet, name)` | Socket id or null if no frame has it. Load time. |
| `socket(sheet, id, frame, out)` | The socket's offset from the pivot in `frame` (pixels) into `out`; false and `out` untouched if the frame lacks it or is out of range. Frame path. |
| `socketNamed(sheet, name, frame, out)` | String form of `socket`. Load time. |

World position of a sheet point (px, py) drawn at (x, y) with scales (sx, sy) and skew:
`x + px·sx + py·sy·skew`, `y + py·sy` (spec 3.2).

### `anim/animator.ts` — `Animator` (port of `Engine/Anim/Animator.swift`; a Swift struct)

| Export | What it does |
|---|---|
| `create(clip)` | Starts on a clip: `time` 0, `rate` 1, `flip` false. |
| `play(a, clip, restart = false)` | Switch clips; an equal clip (every field, as Swift's `==`) doesn't restart unless asked. |
| `update(a, dt)` | `time += dt × rate` in 32 bits, every operand and the product rounded as Swift's `Float`s; sets `frameChanged` when the shown step changed. |
| `step(a)` | floor(time × fps), the product in 32 bits. |
| `index(a)` | Index within the clip: looping `step % n`, one-shot `min(step, n − 1)`; 0 for an empty clip. |
| `frame(a)` | Sheet frame to draw now; −1 if the clip is empty. |
| `isFinished(a)` | One-shot clips: every frame has shown its full time. Looping: never. |
| `copy(from, into)` | Struct assignment (store animators by copying, never by sharing a record). |
| fields | `clip`, `time`, `frameChanged` read only; `rate`, `flip` yours. |

All but `create` are frame path.

## fx

### `fx/particlePool.ts` — `ParticlePool`, `Spray`, `Particle` (port of `Engine/FX/ParticlePool.swift`)

Fixed capacity, structure of arrays in typed arrays, swap-remove, nothing allocated after `create`.
One pool per space: world effects (4 000), sentence sign (1 600, screen), wand stream (900, screen).

| Export | What it does |
|---|---|
| `create(capacity, seed = 1234)` | The pool. Fields `capacity`, `count` (read only), `rng` (its own `Rng`); the arrays are private. |
| `spray(pool, x, y, recipe, scale = 1, facing = 1, colors = null)` | Launches round(count × scale) particles (speed × scale too); `facing` −1 mirrors (π − angle); `colors` overrides the palette (pass a stored array). Frame path. |
| `emit(pool, p)` | One fully specified `Particle` (its colour is copied). Dropped if full. Frame path. |
| `ring(pool, x, y, size0, size1, life, color, thickness = 0.1, blend = Blend.alpha)` | One growing Ring particle. Frame path. |
| `glow(pool, x, y, size0, size1, life, color, param = 0.5, blend = Blend.additive)` | One Glow particle. Frame path. |
| `update(pool, dt)` | Age (in 32 bits), die at life (swap-remove), drag (`keep = max(0, 1 − drag·dt)`), gravity (+ down), move, spin. Frame path. |
| `draw(pool, r)` | Into the current view: **every alpha-blended particle, then every additive one**. fade = min(1, age/fadeIn, (1 − t)/fadeOut); size = lerp(size0, size1, t); streaks (`stretch` > 0) widen by speed × stretch and turn along the velocity. One `Quads.shape` per particle. Frame path. |
| `clear(pool)` | Remove all. |
| `makeSpray(fields = {})` | Swift's `Spray(…)`: the defaults below with the given fields changed; copies arrays and `jitter`. Load time. |
| `makeParticle(x, y)` | Swift's `Particle(x:y:)`. Load time. |
| `resetParticle(p, x, y)` | Back to `Particle(x:y:)` defaults: reuse one module-level scratch on the frame path. |
| `type Particle` | `x, y, vx = 0, vy = 0, life = 1, size0 = 20, size1 = 5, fadeIn = 0.04, fadeOut = 0.4 (fraction of life), gravity = 0, drag = 0, rotation = 0, spin = 0, stretch = 0, shape = sparkle, param = 0, color = WHITE, blend = alpha`. |

#### Writing a `Spray` recipe

A recipe is a module-level constant made once with `makeSpray`. Every Swift argument keeps its
name; ranges become `closed(a, b)`, `Vec2(x, y)` becomes `{ x, y }`, `.pi` becomes `Math.PI`,
shapes and blends come from `render/shape.ts`, colours are `Color` constants:

```ts
import { closed } from '../../engine/core/closedRange'
import * as ParticlePool from '../../engine/fx/particlePool'
import { Shape } from '../../engine/render/shape'

/** DUST_PUFF (jump, land, stomp). */
export const dustPuff = ParticlePool.makeSpray({
  count: 7, shape: Shape.disc, direction: -0.5, spread: 0.4, mirror: true, speed: closed(70, 180),
  jitter: { x: 40, y: 5 }, life: closed(0.35, 0.6), size: closed(24, 40), end: closed(60, 95), drag: 4,
  colors: Palette.dust,
})
// in a step:
ParticlePool.spray(fx.particles, x, y, dustPuff, 2.5, facing)
```

Fields and defaults (spec 10.1): `count` 10 (× scale, rounded half away from zero) · `shape`
sparkle, `param` 0 · `direction` 0 (radians: 0 right, π/2 down, −π/2 up) · `spread` π (± around
the direction; π = any) · `even` false (angle = i/n·2π ± spread instead) · `mirror` false (every
other particle mirrors its angle) · `speed` `closed(100, 200)` units/s (× scale) · `rise` 0 (added
to vy; negative = up) · `jitter` `{ x: 0, y: 0 }` (± start offset) · `life` `closed(0.5, 1)` s ·
`size` `closed(30, 40)` and `end` `closed(10, 10)` (birth and death size) · `drag` 0 (fraction of
velocity lost per second) · `gravity` 0 (units/s², + down) · `spin` 0 (U(±spin) rad/s) · `tilt` 0
(initial rotation U(±tilt)) · `stretch` 0 (streaks: seconds of travel added to the width) ·
`fadeIn` 0.04 s · `fadeOut` 0.4 (fraction of life) · `colors` `[WHITE]` (picked at random; empty =
white) · `shine` `[]`, `shineChance` 0 (that chance of a highlight from `shine`, always additive) ·
`blend` alpha (of the ordinary particles).

The random numbers are drawn in Swift's order (angle spread, speed, x jitter, y jitter, life,
size, end, spin, tilt, then the shine roll and colour index), so a pool with the same seed fed the
same calls makes the same particles as iOS.

### `fx/swarm.ts` — `Swarm` (port of `Engine/FX/Swarm.swift`)

Formation flock (spec 7.4, 7.5, 10.5): orbs sprung to slots of a shape around a moving anchor.

| Export | What it does |
|---|---|
| `create(capacity)` | Storage made once; per-orb seeds from `fract(sin(12.9898·i + 4.1414)·43758.5453)`. |
| `setFormation(s, points)` | Slots in formation units (copied; beyond `capacity` ignored). Orbs past the old count start at the anchor at rest. Load or event time (it reads an array you made). |
| `snap(s)` | Every orb at rest on its slot now. |
| `scatter(s, x, y, radius, speed, rng)` | Every orb into a disc round (x, y) (r = √U·radius) with a random velocity ≤ speed. |
| `dissolve(s, dt, height)` | The hide: form −1.6/s, cloud +2.5·height/s, turbulence 700. Frame path. |
| `update(s, dt, t)` | One step at time `t` (any steadily increasing clock). Frame path. |
| `position(s, i, alpha, out)` | Orb `i` between the last two steps, into `out`. Frame path. |
| parameters | `anchor` (a `Vec2` record: set `anchor.x`/`anchor.y`, never assign another record), `scale`, `form` (0 cloud … 1 shape), `cloudRadius` 30, `spin` ±1, `stiffness` 10, `damping` 0.8, `trail`, `turbulence`, `flex`, `jitter`, `tilt`. |
| state (read only) | `capacity`, `count`, `slots`, `position`, `previous`, `velocity` (arrays of `Vec2` records updated in place: copy the fields out, don't keep the record), `seed` (`Float64Array`, per-orb sd in 0..<1). `seed2`, `seed3`, `lastAnchor`, `anchorVelocity`, `ripple`, `hasAnchor` are private. |

Drawing is yours (e.g. one `Quads.orb` per orb).

## physics

### `physics/terrain.ts` — `Terrain`, `Platform`, `Support`, `Reachable` (port of `Engine/Physics/Terrain.swift`)

| Export | What it does |
|---|---|
| `type Platform` | `{ readonly left, right, y, moved, movedY }`: a one-way platform. Any record: stored fields the platform refreshes each step, or getters. **`movedY` is required** (0 for platforms that only glide sideways: Swift's protocol default). Found by identity. |
| `type Support` | `{ y, platform: number \| null }` (null = the ground). |
| `type Reachable` | `{ readonly x, centreY, halfWidth, isActive }` (for `Reach.nearestInFront`). |
| `Tuning` | `lip` 40 (feet this far below the grass still scramble up), `standEpsilon` 0.5. |
| `create(groundY = 0, gaps = [], platforms = [])` | Copies the gaps and the platform list (Swift arrays are values; the platforms themselves are shared, as Swift's class references are). Fields `groundY`, `gaps`, `platforms`. |
| `makeSupport()` | `{ y: 0, platform: null }` to fill. Load time: keep one per caller. |
| `remove(t, platform)` | Takes it out by identity (later indices shift); true if it was there. Event time. |
| `contains(t, platform)` | By identity. |
| `gapAt(t, x)` | Index of the gap strictly containing x, or null. |
| `isSolid(t, x)` | Not strictly inside any gap. |
| `landing(t, x, previousY, newY, usePlatforms, out)` | Landing this step: the highest surface crossed into `out`, or false. Ground: newY ≥ ground, previousY ≤ ground + lip, solid. Platforms: x in [left, right], previousY ≤ y − movedY (where it was), y ≤ newY. Frame path. |
| `supportAt(t, x, y, vy, usePlatforms, out)` | What she stands on (within 0.5) into `out`, or false; never while vy < 0. Frame path. |
| `ride(t, x, y, usePlatforms, out)` | How far a platform she stands on carried her, `{ moved, movedY }` or (0, 0), into `out`. Frame path. |
| `carry(t, x, y)` | `ride(…).x`. Frame path. |
| `shadowFloor(t, x, y)` | The highest surface at or below the feet, or null over an empty gap. Frame path. |

Swift's defaults before the result (`platforms: Bool = true`, `vy: Float = 0`) are **spelt out**:
the `out` record comes last, so the arguments before it are required (`landing(t, x, py, ny, true, s)`).

### `physics/aabb.ts` — `AABB` (port of `AABB` in `Terrain.swift`)

`create(minX, minY, maxX, maxY)`; `createCenterX(centerX, centerY, halfWidth, halfHeight)` (Swift's
`init(centerX:…)`); `width(a)`; `height(a)`; `center(a, out)`; `intersects(a, o)` (touching
counts); `contains(a, x, y)` (edges count); `expanded(a, d, out)` (grown by d on every side; `out`
may be `a`). All frame path except `create*`.

### `physics/reach.ts` — `Reach` (port of `Reach` in `Terrain.swift`)

`Tuning` (`reach` 220, `behind` 50, `height` 200, `heightPerWidth` 0);
`nearestInFront(targets, x, y, facing, reach = 220, behind = 50, height = 200, heightPerWidth = 0)`:
index of the nearest active target in front (ahead = (target.x − x)·facing within
[−halfWidth − behind, halfWidth + reach], |centreY − y| ≤ height + halfWidth·heightPerWidth;
smallest ahead wins, the first of equals), or null. `targets` is an array. Frame path.

## text

### `text/strokeFont.ts` — `StrokeFont`, `Glyph`, `StrokePoint`, `GlyphPlacement` (port of `Engine/Text/StrokeFont.swift`)

Every glyph of spec 7.2 (A–Z, a–z, and `?`), point for point. Glyph units: letter height 1,
re-centred so x is about the glyph's middle and y runs −0.5 (cap top) to +0.5 (baseline), tails
to +0.82.

| Export | What it does |
|---|---|
| `shared` | The font (built when the module loads). |
| `create()` | Builds another (only tests need to). |
| `glyph(font, c)` | The `Glyph` for a one-character string, or null (space, most punctuation). |
| `characters(font)` | All 53, sorted. |
| `points(font, c, spacing)` | Points every `spacing` letter heights along the strokes (spec algorithm; A 37, B 49 at 0.07). Cached per (letter, spacing): **the returned array is the cache**, typed read only so the compiler refuses an in-place edit; copy the fields out (`x + p.position.x * h`). `[]` for a letter without a glyph. Load time. |
| `layout(font, word)` | One-line layout: `GlyphPlacement`s (`glyph`, `x` centre, `width`) in letter heights, word centred on 0, `Spacing.letter` apart; unknown characters skipped. Load time. |
| `width(font, word)` | Σ widths + 0.3·(letters − 1). |
| `Spacing` | `letter` 0.3, `word` 0.85, `line` 1.65, `minSeparation` 0.55. |
| `type Glyph` | `character`, `strokes` (re-centred polylines), `width`, `middle`, `bottom`, `centreOffsetX`; shared and read only (points `Readonly<Vec2>`). |
| `type StrokePoint` | `position`, `tangent` (unit), both `Readonly<Vec2>`. |

Multiply by the letter height (world units) and add the letter's anchor to draw.

## Differences from the iOS engine

- **Numbers are doubles, timers are 32-bit.** Swift's simulation runs in 32-bit `Float`s; the port
  keeps doubles except where a `Float` decides something discrete, which it rounds to 32 bits so
  the outcome is iOS's on the same step:
  - **timers** (docs/PORTING.md §5 "Timers count in 32 bits"): an animation clip's clock
    (`Animator.time` and the step product) and a particle's age with the life it is compared with
    (stored in `Float32Array`; a spray's life is drawn with Swift's `Float` range arithmetic). Frames
    change, `frameChanged`/`isFinished` fire and particles die on exactly the iOS step, so a pool's
    swap-remove order and every quad's draw order are iOS's;
  - whole numbers from a `Float`: `Rng.int`, a spray's particle count (15 × 2.1 is 31.5 in doubles
    but 31.499998 in `Float`: 31 particles, not 32; 25 × 0.58 gives 15, not 14), the stroke font's
    spacing.

  Everything else (positions, velocities, sizes, colours, the swarm, springs) agrees to rounding
  noise; measured against the Swift engine (see Tests), particle quads match to 3·10⁻⁵ in order,
  terrain exactly, swarm positions after 360 steps to 0.006 world units.
- **`GameLoop.dt` is 1/120 exactly**, not `Float(1/120)`.
- **The frame driver** runs from `requestAnimationFrame` and takes a `Quads` record and an
  injectable `Host` instead of owning a Metal context. No GPU time (`gpuMilliseconds` is gone: the
  web has no portable GPU timer); the drawable size and render scale in `FrameStats` are filled
  by the boot code from the renderer, not by the driver. A hidden tab resets the loop (iOS never needs to: the view stops drawing).
  The `[fps]` line counts frames drawn, as the iOS simulator build does (no present times).
- **`GameScene`** is a record of four functions; `withDefaults` supplies the two optional ones.
- **Out records.** Everything that returned a struct takes an `out` as its last argument
  (`SpriteSheet.socket`, `Swarm.position`, `Terrain.landing`/`supportAt`/`ride`, `AABB.center`/
  `expanded`) and returns it or a `boolean` for an optional. Swift defaults that sit before `out`
  become required arguments (`landing(…, usePlatforms, out)`, `supportAt(…, vy, usePlatforms, out)`,
  `ride(…, usePlatforms, out)`).
- **Socket ids** are numbered in the order frames appear in the JSON (Swift walks a dictionary in
  hash order, so its numbers are arbitrary; only name → id is stable on either side).
- **`SpriteSheet.load(loader, stem)`** names the sheet by its full stem (`sprites/fairy/fairy`)
  instead of `(name, subdirectory:)`, and loads the KTX2 (mips inside it) instead of a PNG.
- **Value types.** `Animator`, `Rng`, `Span`, `AABB` and the Swift structs inside records are plain
  records: copy them (`Animator.copy`, `Rng.copy`, field by field) where Swift copied. Particles
  copy their colour's components when emitted, so a scratch `Color` is safe to pass.
- **`Spray`/`Particle`/`Clip` initialisers** are `makeSpray` (options object), `makeParticle`/
  `resetParticle`, `makeClip` (name first and required).
- **`Platform.movedY` is required** (TypeScript records have no protocol defaults).
- **`Reach.nearestInFront` takes an array** (Swift took any `Collection` and returned its index type).
- **`setFormation` takes an array of `Vec2`** (Swift took any `Collection`).

## Tests

`bun test tests/engine` runs the ports of `CoreTests`, `StrokeFontTests` and the engine cases of
`WorldTests`, `SmokeTests`, `ClimbTests` and `AllocationTests`, plus golden-value tests:
`tests/engine/core/swift-golden/` compiles the real Swift engine files (read from the iOS
checkout) with a recording renderer and runs fixed scenarios — RNG sequences, a frame-time script,
an animator script and 60 s runs of twelve clips at the game step (matched exactly), sprays,
emitted particles and lives on step boundaries drawn over 250 steps (the count after every step
exact, every quad in order), a 360-step swarm, every terrain query over a
grid, every glyph — writing `tests/engine/*/golden.json`; the TypeScript is compared with them.
Regenerate with `bun tests/engine/core/swift-golden/generate.ts` (needs Xcode's `swiftc`).
`bun tests/engine/core/bench.ts` times the hot loops and checks they leave the heap untouched.
