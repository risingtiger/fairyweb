# three.js WebGPU + TSL + Bun: what bites

Found while building the scaffold's proof scene (three r187, Bun 1.4.3). Read before touching the
renderer.

1. **`renderer.outputColorSpace` defaults to sRGB.** Because that differs from the working space,
   three renders every frame into an internal half-float target and adds a fullscreen conversion
   pass: slow on the iPad and the colours are wrong. Set `outputColorSpace = LinearSRGBColorSpace`
   and `toneMapping = NoToneMapping` to draw straight to the canvas in gamma space.
2. **`ColorManagement.enabled` defaults to true**: hex colours given to `setClearColor`/`Color`
   are converted sRGB → linear (darker). Set `ColorManagement.enabled = false` once at boot. Raw
   Float32 attributes and `NoColorSpace` textures are never converted.
3. **`KTX2Loader` tags textures from the file.** An sRGB-tagged KTX2 is sampled through an `-srgb`
   format (linearised in hardware). Masters are encoded with a linear transfer function; also set
   `texture.colorSpace = NoColorSpace` before first use.
4. **A 2-component `position` attribute** works in TSL but `computeBoundingSphere` yields NaN
   (three logs an error and, with `sortObjects` on, ordering between meshes becomes unreliable).
   Use 3 components, set `geometry.boundingSphere` yourself, or turn `renderer.sortObjects` off.
5. **Frustum culling uses the unit quad's bounds**, not the instances'. `mesh.frustumCulled = false`.
6. **Draw order across meshes:** every `transparent: false` item draws before every transparent
   one whatever `renderOrder` says: keep `transparent` identical on all quad materials. Order
   batches with `renderOrder`, or `sortObjects = false` and scene order. Within one instanced draw,
   instance order is draw order.
7. **No first-instance offset.** `firstInstance` is always 0 and the count comes from
   `geometry.instanceCount`: batches cannot draw sub-ranges of one shared instance buffer. One
   buffer per batch, or a storage buffer with `instanceIndex` plus a per-batch base uniform.
8. **Instance data:** `InstancedInterleavedBuffer` + `InterleavedBufferAttribute`, read in TSL with
   `attribute('name', 'vec4')`, works on both backends; `buffer.needsUpdate = true` uploads.
   Interleave: WebGPU allows 8 vertex buffers.
9. **Attributes in the fragment stage** become varyings automatically. `material.fragmentNode`
   bypasses lighting, fog and three's premultiply step. `positionNode` is still multiplied by the
   model and camera matrices.
10. **Blending:** `CustomBlending` applies regardless of `transparent`. `One` / `OneMinusSrcAlpha`
    gives premultiplied blending with alpha 0 acting as additive (verified by pixel readback).
11. **A y-down `OrthographicCamera`** (top < bottom) flips winding: `side: DoubleSide`. Near/far
    must include z = 0 (use −1, 1; the default near 0.1 clips z = 0 quads).
12. **A 0×0 canvas** given to `setSize` produces WebGPU validation errors every frame. Skip
    resizes to zero.
13. **Backend check** only after `await renderer.init()` (the WebGL2 fallback happens inside it):
    `'isWebGPUBackend' in renderer.backend`. `forceWebGL: true` (the page's `?webgl`) forces the
    fallback.
14. **WebGPU needs a secure context.** An iPad loading `http://<LAN-IP>:3000` gets WebGL2;
    `localhost` (the iOS Simulator) and the HTTPS Pages site get WebGPU.
15. **Bundle size:** `three/webgpu` + TSL is ~812 kB minified (218 kB gzip) however little is
    used; the node library barely tree-shakes. `three.tsl.js` and `three.webgpu.js` share one core.
16. **Bun's HTML bundler** resolves every `href`/`src` in `index.html` and fails on one it cannot
    find; it emits relative URLs and hashes what it bundles.
17. **`Bun.serve`** answers Range requests for `Response(Bun.file())` by itself (206/416).
18. **A hidden browser pane or background tab throttles `requestAnimationFrame`.** For automated
    checks expose a way to run frames by hand rather than waiting on rAF.
