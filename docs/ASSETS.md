# Assets: the pipeline, its settings and what they cost

`assets-src/` holds the lossless masters, laid out exactly like the iOS app's `Resources/`
(`scenes/ sprites/ sounds/ music/ voice/`, plus the app icon under `Assets.xcassets/`).
`bun run assets` turns them into `public/assets/` (what the game downloads) and the page icons in
`public/`. Both trees are committed through Git LFS: the Pages build has no encoders.

## Running it

```bash
bun run assets                    # encode what changed; prints one line per file it made
bun scripts/assets/report.ts      # the size and GPU-memory tables below, as Markdown
bun test tests/assets             # the outputs against the masters, the index and the settings
```

**Tools** (on `PATH`), pinned: **`ktx` v4.4.2** from KTX-Software (`~/.local/bin/ktx`; `toktx` is
not used) and **ffmpeg 9.0.2** (`/opt/homebrew/bin`). No npm packages. A missing tool stops the
build before any work. The recipe hash includes each tool's version line, so another version
re-encodes everything it touches: if a full re-encode comes **only** from a tool-version change,
do not commit it (it changes every file for no reason and re-downloads the whole game for every
player); install the pinned version instead, or make the upgrade its own reviewed change.

**Incremental.** `scripts/assets/record.json` (committed) remembers, for every output, the SHA-256
of its master, a recipe hash and the output's own SHA-256. The recipe covers the rule's settings,
the encoder's version line and the source of the pipeline modules that shape that kind of file,
so changing a setting, upgrading `ktx` or editing `texture.ts` re-encodes exactly what it affects.
A second run with nothing changed prints `nothing to do` in about 0.2 s. Delete `record.json` to
force a full rebuild (about 70 s on 14 cores; the largest RDO texture alone takes about 65 s).

**Parallel and deterministic.** One encoder process per core, biggest master first. Each `ktx`
runs single-threaded with single-threaded RDO (`--uastc-rdo-m`), and ffmpeg runs with `bitexact`
and no metadata. Two clean builds gave byte-identical outputs, index and record.

**Loud.** The build stops with exit code 1 on any encoder error, a `ktx validate` failure, a FLAC
that does not decode to the WAV's exact samples, a master no rule covers, two masters writing one
file, an audio manifest that names a file that is not beside it, a sheet or atlas JSON whose
`"image"` is not a texture master beside it (checked before any work starts), or a texture marked
`wrapU` whose width is not a multiple of 4. Outputs are written to `*.partial`
and renamed, so an interrupted run never leaves half a file. Files in `public/assets/` that no
master makes any more are deleted, then `index.json` is rewritten.

## Adding or changing an asset

1. Put the file in `assets-src/` at the path the iOS code uses (`sprites/<name>/<name>.png` plus its
   `<name>.json`, `scenes/<world>/<name>.png`, `sounds/<name>-<n>.wav` plus its entry in
   `sounds/sounds.json`, …). Binaries go through LFS automatically (`.gitattributes`).
2. `bun run assets`, then `bun test tests/assets`.
3. Commit the master, the outputs, `public/assets/index.json` and `scripts/assets/record.json`.

A new kind of file needs a row in the settings table (`scripts/assets/settings.ts`): the build
refuses a master no rule covers. If a level's asset list changes, update the lists at the top of
`scripts/assets/report.ts` so the per-level numbers stay true.

## The settings table

The first rule whose glob matches a master's path decides (`scripts/assets/settings.ts`):

| Glob | Output | Settings | Why |
|---|---|---|---|
| `Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png` | `public/favicon-32.png`, `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png` | area-average downscale | the page icons |
| `sprites/hud/*.png` | the PNG, copied | – | HUD pictures: iOS shows them through `UIImage`, the web HUD (DOM) as `<img>`; no renderer draws them, so there is no KTX2 |
| `sprites/{magic,fire,magic-star}/*.png` | `.ktx2` | UASTC q2, **no RDO**, zstd 19, 4 levels | glowing effects: RDO leaks colour into their transparent surroundings |
| `sprites/**/*.png` | `.ktx2` | UASTC q2, **RDO λ 1**, zstd 19, 4 levels | sheets and atlases (`MetalContext.Tuning.sheetMipLevels = 4`) |
| `scenes/meadow/{sky,hills,forest,ground}.png` | `.ktx2` | as scenes, plus **`wrapU`** | the only textures the game draws with `wrapU`: must not need padding in width |
| `scenes/**/*.png` | `.ktx2` | UASTC q2, **RDO λ 1**, zstd 19, full chain | parallax layers and scenery (iOS: full chain) |
| `sounds/*.wav` | `.flac` | FLAC level 8 (subset), lossless round-trip checked | sample-exact onsets |
| `{music,voice}/*.mp3` | copied | – | already MP3; no lossless master exists |
| `{sounds/sounds,music/tracks}.json` | rewritten | file names swapped for the encoded ones | `jump-1.wav` → `jump-1.flac` |
| `**/*.json` | copied | – | sheet, atlas and scene data (sheets keep `"image": "x.png"`; the loader swaps the extension) |
| `**/CREDITS.md` | rewritten | shipped file names swapped in (`→ jump-1.wav` becomes `→ jump-1.flac`; the source names it cites stay) | attribution ships with the files it credits |
| `**/README.md` | skipped | – | notes for the iOS project |

## Textures

### What every `.ktx2` is

- **Basis Universal UASTC**, Zstandard-supercompressed. three's `KTX2Loader` transcodes it to
  **ASTC 4×4** where the GPU has ASTC (the iPad, Apple-silicon Macs) and to **BC7** elsewhere;
  UASTC → ASTC is lossless by design (UASTC blocks are a subset of ASTC 4×4).
- **Premultiplied** before anything else: `rgb = round(rgb × a / 255)`, so a fully transparent
  texel is (0, 0, 0, 0). The DFD's `KHR_DF_FLAG_ALPHA_PREMULTIPLIED` is set (three copies it to
  `texture.premultiplyAlpha`; compressed uploads never premultiply again).
- **Mips built from the premultiplied pixels** by area averaging (a 2×2 box for even sizes, the
  exact covered area for odd ones), each level `max(1, size >> level)` as Metal and WebGPU count
  them. The chain is carried in floats and each level is rounded to bytes once (rounding each
  level and averaging the bytes had brightened opaque skies by 0.4 levels at level 3 and a whole
  level at 1 × 1). Mirrors iOS: 4 levels for sheets and atlases, the full chain for the rest.
- **Linear transfer function, unspecified primaries**: three's `KTX2Loader` maps that to
  `NoColorSpace`, so the bytes reach the shader untouched (iOS `.SRGB: false`).
- **Top-left origin** (`KTXorientation = rd`); nothing is flipped.
- **Block-aligned.** WebGPU refuses a block-compressed texture whose base size is not a multiple
  of the block (4 × 4); 17 masters are not (`castle-cloudbank` is 1536×507, `twinkle-wings`
  363×493, …). They are grown to the next multiple of 4 by repeating the last column and row (so
  clamp-to-edge filtering at the image's own border is unchanged), and the master's own size is
  recorded in the key/value pair **`fairyweb.size`** (`"1536x507"`), present on every texture.
  The browser load check found this: before padding, all 17 failed `CreateTexture` in Chrome.
- **Wrapping.** Edge-repeat padding is right for textures drawn whole or tiled with adjacent
  clamped quads (every padded layer), but would put repeated texels inside a `wrapU` wrap. The
  only `wrapU` textures are the meadow's four layers, 2172 × 724 and unpadded; their rule carries
  `wrapU: true` and the build stops if such a master is ever not a multiple of 4 wide.

### For the renderer (`render/texture.ts`)

- `Texture.width/height` should be the **master size** from `fairyweb.size` (what iOS reports and
  what game code lays out with). For a padded texture, every texture coordinate must be scaled by
  `width / paddedWidth`, `height / paddedHeight` (the KTX2's `pixelWidth/Height`) before sampling;
  a `wrapU` quad never needs it (see "Wrapping"). 42 of the 59 textures are unpadded (scale 1).
- `KTX2Loader` does not expose key/value data: fetch the bytes (`Bundle.fetchBytes`), read the
  header (layout in `scripts/assets/ktx2.ts` `readHeader`; the pair sits in the first ~300 bytes),
  then `loader.parse(buffer, …)`. `parse` hands the buffer to a worker, so read the header first.
- **The clamp `rgb = min(rgb, a)` right after sampling is mandatory.** Block compression is lossy
  at alpha edges. Decoded at level 0, rgb exceeds alpha by up to **80/255 on `sky-sights`, 67 on
  `crystal-back`, 63 on `dragon-fight`** (59 `boss-dragon`, 54 `dragon`, 53 `meadow-things`); up
  to 1 % of a texture's covered texels are above alpha by more than 2 (`twinkle-wings`). Around
  sprites, up to 0.21 % of the transparent texels decode non-zero (worst 70/255 on
  `crystal-back`). Under premultiplied blending all of these add light: halos, worse under
  additive blending. No UASTC setting removes them (quality 2–4, with or without RDO, all leave
  edge texels 21–39 above alpha on the small sheets tested). Bilinear filtering of valid
  premultiplied texels never makes rgb > a, so the clamp removes only compression error. Alpha
  that leaks into transparent texels is not removed by it.
- Set `texture.colorSpace = NoColorSpace` anyway (docs/THREE-NOTES.md item 3); with unspecified
  primaries the loader already does.

### How the settings were chosen

Candidates were encoded from the premultiplied, mipmapped masters, decoded back with
`ktx extract --transcode rgba8` (what the ASTC hardware sees, since UASTC → ASTC is lossless) and
compared with the premultiplied master. Each cell is **size kB · PSNR (dB) over covered texels
(alpha > 0, all four channels) · ffmpeg SSIM over the whole image** (RGBA as planar GBRA). The
two HUD icons were measured as the small-icon category; they no longer ship as KTX2 (no renderer
draws them).

| Sample (size) | PNG kB | UASTC q2 | λ 0.5 | **λ 1** | λ 2 | λ 4 | ETC1S q255 |
|---|---:|---:|---:|---:|---:|---:|---:|
| HUD icon-wand 96×96 | 11 | 6 · 29.6 · 0.997 | 6 · 29.6 · 0.997 | 6 · 29.6 · 0.996 | 6 · 29.5 · 0.996 | 6 · 29.3 · 0.996 | 4 · 22.9 · 0.978 |
| HUD star 128×128 | 16 | 12 · 36.6 · 0.995 | 11 · 36.5 · 0.993 | 11 · 36.2 · 0.992 | 10 · 35.6 · 0.990 | 10 · 34.2 · 0.985 | 6 · 29.6 · 0.939 |
| cloudsea-far (clouds, alpha) 1536×446 | 788 | 599 · 48.5 · 0.993 | 463 · 46.6 · 0.988 | 421 · 45.2 · 0.984 | 382 · 43.4 · 0.978 | 353 · 41.5 · 0.970 | 152 · 38.9 · 0.937 |
| objects (object atlas) 952×1040 | 1105 | 536 · 33.2 · 0.993 | 518 · 33.2 · 0.992 | 506 · 33.0 · 0.992 | 489 · 32.6 · 0.990 | 469 · 31.8 · 0.987 | 196 · 24.8 · 0.959 |
| castle-sky (smooth gradient, opaque) 1536×1024 | 1048 | 1396 · 54.1 · 0.996 | 624 · 50.3 · 0.989 | 595 · 49.2 · 0.988 | 583 · 47.4 · 0.986 | 569 · 45.4 · 0.983 | 106 · 41.0 · 0.960 |
| fairyland-lands (busy background) 2611×870 | 3509 | 1858 · 38.2 · 0.987 | 1830 · 37.9 · 0.986 | 1760 · 36.9 · 0.983 | 1620 · 34.7 · 0.974 | 1423 · 32.2 · 0.957 | 474 · 29.6 · 0.914 |
| fairy (character sheet) 1408×1540 | 2006 | 846 · 33.7 · 0.996 | 831 · 33.7 · 0.996 | 817 · 33.6 · 0.995 | 794 · 33.2 · 0.994 | 764 · 32.2 · 0.992 | 296 · 25.5 · 0.972 |
| meadow sky (painted far landscape, opaque) 2172×724 | 2746 | 1850 · 39.2 · 0.988 | 1624 · 38.9 · 0.985 | 1563 · 38.2 · 0.982 | 1482 · 36.7 · 0.975 | 1390 · 34.5 · 0.964 | 385 · 29.0 · 0.902 |
| magic (glowing particles) 2376×1568 | 3019 | 1637 · 38.3 · 0.993 | 1539 · 38.0 · 0.993 | 1473 · 37.3 · 0.991 | 1388 · 35.7 · 0.989 | 1292 · 33.4 · 0.985 | 547 · 28.6 · 0.943 |
| elf-moves (biggest atlas) 4928×3072 | 8402 | 4425 · 36.5 · 0.998 | 4187 · 36.4 · 0.998 | 4092 · 36.2 · 0.997 | 3958 · 35.4 · 0.996 | 3788 · 33.8 · 0.994 | 1162 · 28.0 · 0.986 |
| sky-sights (picture atlas) 3048×4072 | 9710 | 5706 · 39.0 · 0.996 | 5232 · 38.8 · 0.995 | 5085 · 38.4 · 0.994 | 4905 · 37.4 · 0.992 | 4699 · 35.5 · 0.988 | 1456 · 30.0 · 0.971 |
| **All 11** | 32.2 MB | 19.3 MB | 17.3 MB | **16.7 MB** | 16.0 MB | 15.1 MB | 4.9 MB |

Transparent texels that decode non-zero, count (largest value):

| Sample | UASTC q2 | λ 0.5 | **λ 1** | λ 2 | λ 4 | ETC1S q255 |
|---|---:|---:|---:|---:|---:|---:|
| fairy | 3633 (34) | 3732 (34) | 3924 (34) | 4254 (46) | 4879 (65) | 15782 (92) |
| elf-moves | 7925 (41) | 8104 (41) | 8474 (43) | 9682 (66) | 11311 (90) | 41276 (109) |
| sky-sights | 11138 (48) | 11783 (48) | 12942 (48) | 15226 (65) | 18691 (83) | 100696 (125) |
| objects | 978 (34) | 1122 (34) | 1209 (43) | 1335 (59) | 1523 (76) | 5543 (100) |
| **magic** | **37 (5)** | 1313 (9) | **5524 (20)** | 9799 (20) | 12064 (25) | 2707 (24) |

Also measured: zstd 18 / 20 / 22 differ by under 0.2 % in size (19.35 / 19.33 / 19.31 MB), so
level 19, the highest non-"ultra" level, is used. UASTC quality 3 instead of 2 gains 0.1–0.9 dB for
0.5 % more bytes and 2–3× the encode time. RDO with a stronger smooth-block guard
(`--uastc-rdo-b 30`) cost 4 % more bytes than plain λ 1 for no visible difference.

What the crops showed (each strip: master | candidates | |difference| × 8, composited over a
game-like sky colour, viewed at 2× and 3×, which is larger than the game shows them: a texel
covers about 1.9 device pixels on the iPad's 2048-pixel-tall screen):

- **ETC1S is out.** Even at its highest quality it shows 4×4 blocks on the fairy's face, blocky
  stamens on the sky-sights flower, posterised bands in the castle sky's gradient (visible without
  any contrast boost), and 5–10× the halo leaks of UASTC. On the iPad it would also transcode to
  ETC2, not ASTC.
- **UASTC without RDO and with λ 0.5–4 were indistinguishable from the master** at 2× in every
  worst-error window (the fairy's hair and line art, the elf's face, the busy flower field, cloud
  edges, the castle sky's gradient). Only under a 20× contrast stretch of the gradient does RDO
  show its 4×4 block structure (the master's fine noise becomes flat blocks of ±1–3 levels);
  nothing is visible without the stretch.
- **λ 1 is the knee.** It takes the big wins (castle sky −57 %, clouds −30 %, the meadow layer
  −16 %, sprites −3 to −11 %; −13.5 % over the samples) while losing ≤ 1.3 dB and not raising the
  largest halo leak over no-RDO on sprites. λ 2 and λ 4 save another 4–10 % but lose 3.5 and
  6 dB against no RDO on the busy background and raise the largest leaks to 65–90/255, which become halos when a sprite is
  magnified.
- **Glowing effects stay without RDO**: on `magic` λ 1 turns 37 leaking texels into 5 524, around
  soft additive particles, for a 10 % saving on three files (≈ 0.5 MB in total).

These samples were measured at level 0 before the mip chain became exact (which changes only
levels ≥ 1). Every shipped texture, decoded back the same way after the final encode (PSNR over
covered texels): worst 33.0 dB (`objects`), then 33.5–33.6 dB for the line-art-heavy sheets
(`pip-wings-emerald`, `tree-top`, `fairy`, `battle-things`), median 36.3 dB, best 49.8 dB
(`clouds/sky`).

## Audio

| | Masters | Shipped | Choice |
|---|---|---|---|
| Sound effects | 66 WAV, 44.1 kHz mono 16-bit, 5.1 MB (≈ 706 kbit/s) | FLAC, 2.9 MB (≈ 400 kbit/s average) | lossless |
| Music | 10 MP3, 112 kbit/s CBR stereo, 20.7 MB, 24.7 min | the same files | unchanged |
| Voice | 42 MP3, 128 kbit/s CBR mono, 2.9 MB, 3.0 min | the same files | unchanged |

**Better masters:** none exist. The originals folder's `sounds/` and `voice/` are byte-identical to
the shipped files and it has no music; the music was made by `tools/audio/fetch-music.mjs` in the
iOS project (looped, faded, loudness-normalised, MP3-encoded). Re-encoding the MP3s would be lossy
→ lossy for at most ~1.7 MB (voice to Opus) and ~3 MB (music to 96 kbit/s AAC), so they ship as
they are.

**Sound effects: FLAC.** Web Audio decodes FLAC in Safari (iOS 11+), Chrome and Firefox, it has no
encoder priming, and it is lossless, so onsets are exact by construction (the build decodes every
FLAC back and demands the WAV's samples). Measured in the browser (Chrome 156, `decodeAudioData`
in a 44.1 kHz `OfflineAudioContext`, onset = first sample above −50 dBFS, against the WAV):

| Codec (all 66 sfx) | Size | Onset shift | Length change |
|---|---:|---|---|
| FLAC level 12 (non-subset) | 2.79 MB | 0 on all 66 | 0 on all 66 |
| **FLAC level 8 (shipped)** | **2.89 MB** | **0 on all 66** | **0 on all 66** |
| Opus 64 kbit/s (Ogg) | 0.52 MB | −90 … +89 samples (≤ 2 ms) | −1 … 0 |
| AAC 96 kbit/s (m4a, AudioToolbox) | 0.82 MB | −24 … +88 samples | **+6 … +1016 frames** of trailing padding |
| MP3 128 kbit/s (LAME) | 0.99 MB | −185 … +141 samples (≤ 4.2 ms) | 0 … +40 |

Chrome honours the encoders' priming info here; the lossy shifts are pre-echo smearing the
threshold crossing, not latency. Safari's handling of AAC/MP3 priming and of Ogg Opus in
`decodeAudioData` could not be measured (no Safari here), which is one more reason for FLAC: it
has nothing to trim. The ~2.4 MB it costs over Opus is paid once per visit.

**Level 8, not 12.** ffmpeg's level 12 searches LPC orders up to 32, outside the FLAC *subset*
(order ≤ 12 and blocks ≤ 4608 at 44.1 kHz) that streaming and hardware decoders may assume: 58 of
the 66 files came out non-subset, for 103 kB (3.6 %) less. The shipped level-8 files were checked
with the reference tools: highest LPC order 12 (`flac -a`), largest block 4096 (`metaflac`), and
`flac -t` passes on all 66.

## Sizes

### By category

| Category | Masters (MB) | Shipped (MB) | Ratio |
|---|---:|---:|---:|
| Scenes (PNG → KTX2) | 37.5 | 18.9 | 0.51 |
| Sprites (PNG → KTX2) | 117.7 | 56.8 | 0.48 |
| HUD pictures (PNG, for the DOM) | 0.1 | 0.1 | 1.00 |
| Sound effects (WAV → FLAC) | 5.1 | 2.9 | 0.57 |
| Music (MP3, unchanged) | 20.7 | 20.7 | 1.00 |
| Voice (MP3, unchanged) | 2.9 | 2.9 | 1.00 |
| Data (JSON, CREDITS.md) | 0.2 | 0.2 | 1.00 |
| index.json | – | 0.0 | |
| **Total** | **184.2** | **102.5** | 0.56 |

The largest single file is `sprites/dragon-fight/dragon-fight.ktx2`, 5.9 MB (GitHub's limit is 100 MB).

### By level, and GPU memory

From the iOS asset lists (`Assets.sharedSheets` and `ObjectArt`, then each level's layers,
textures, sheets, atlases and data files in `Game/World/*.swift`). GPU memory is what the level's
textures take as ASTC 4×4 (BC7 is the same size): 16 bytes per 4×4 block on every mip level.
The same textures uncompressed (RGBA8, as iOS keeps them) would take 4× as much.

| Level | Art + data (MB) | New after the levels before (MB) | GPU textures (MB, ASTC 4×4 + mips) |
|---|---:|---:|---:|
| Level 1: the meadow | 22.7 | 22.7 | 72.1 |
| Level 2: the tall tree | 26.4 | 6.1 | 83.2 |
| Level 2: Pip gets his wings | 16.0 | 0.0 | 48.9 |
| Level 3: across the clouds | 32.8 | 14.5 | 110.8 |
| Level 4: Twinkle's castle | 32.8 | 0.0 | 110.8 |
| Level 4: the dragon fights (and dragonBoss) | 53.7 | 32.5 | 191.4 |

Once per visit, before the first level: every voice line (2.9 MB, `GameAudio.loadVoice` preloads
them all) and every sound effect (2.9 MB, `loadSounds`). Music streams while it plays (≈ 0.84 MB
per minute at 112 kbit/s).

**The dragon fights exceed the 130 MB texture budget** (docs/ARCHITECTURE.md) at 191 MB. The
largest residents: `elf-moves` 20.1 MB (loaded as a shared sheet although the level has no elf),
`dragon-fight` 19.0, `sky-sights` 16.5, `boss-dragon` 15.2, `rhonoa` 13.1, `twinkle-fight` 12.1,
`meadow-things` 11.5, `crystal-fight` 11.1. Every other level is within budget.

### Every texture

| Texture | Size (padded) | Levels | PNG (kB) | KTX2 (kB) | GPU (MB) |
|---|---|---:|---:|---:|---:|
| scenes/castle/castle-cloudbank.ktx2 | 1536x507 (1536x508) | 11 | 783 | 453 | 1.0 |
| scenes/castle/castle-land-far.ktx2 | 1536x657 (1536x660) | 11 | 2184 | 1086 | 1.4 |
| scenes/castle/castle-sky.ktx2 | 1536x1024 | 11 | 1048 | 595 | 2.1 |
| scenes/castle/castle-tower.ktx2 | 989x1536 (992x1536) | 11 | 1807 | 938 | 2.0 |
| scenes/castle/castle-towers-back.ktx2 | 918x931 (920x932) | 10 | 1237 | 607 | 1.1 |
| scenes/clouds/castles.ktx2 | 1063x578 (1064x580) | 11 | 638 | 329 | 0.8 |
| scenes/clouds/cloudsea-far.ktx2 | 1536x446 (1536x448) | 11 | 788 | 421 | 0.9 |
| scenes/clouds/cloudsea-mid.ktx2 | 1536x409 (1536x412) | 11 | 642 | 365 | 0.8 |
| scenes/clouds/cloudsea-near.ktx2 | 1536x287 (1536x288) | 11 | 426 | 244 | 0.6 |
| scenes/clouds/sky.ktx2 | 1536x1024 | 11 | 1037 | 647 | 2.1 |
| scenes/fairyland/fairyland-cloudbank.ktx2 | 2150x538 (2152x540) | 12 | 565 | 319 | 1.6 |
| scenes/fairyland/fairyland-clouds-near.ktx2 | 1536x768 | 11 | 566 | 307 | 1.6 |
| scenes/fairyland/fairyland-hills.ktx2 | 2150x717 (2152x720) | 12 | 1741 | 869 | 2.1 |
| scenes/fairyland/fairyland-lands.ktx2 | 2611x870 (2612x872) | 12 | 3509 | 1765 | 3.0 |
| scenes/fairyland/fairyland-peaks.ktx2 | 1843x614 (1844x616) | 11 | 879 | 454 | 1.5 |
| scenes/fairyland/fairyland-sky.ktx2 | 1024x512 | 11 | 435 | 285 | 0.7 |
| scenes/garden/garden-castle.ktx2 | 2172x724 | 12 | 1946 | 1017 | 2.1 |
| scenes/garden/garden-ground.ktx2 | 2172x724 | 12 | 1619 | 895 | 2.1 |
| scenes/garden/garden-hedges.ktx2 | 2172x724 | 12 | 1714 | 854 | 2.1 |
| scenes/garden/garden-sky.ktx2 | 2172x724 | 12 | 1739 | 1045 | 2.1 |
| scenes/garden/garden-spires.ktx2 | 2172x724 | 12 | 1242 | 662 | 2.1 |
| scenes/meadow/forest.ktx2 | 2172x724 | 12 | 2872 | 1343 | 2.1 |
| scenes/meadow/ground.ktx2 | 2172x724 | 12 | 1502 | 681 | 2.1 |
| scenes/meadow/hills.ktx2 | 2172x724 | 12 | 2013 | 975 | 2.1 |
| scenes/meadow/sky.ktx2 | 2172x724 | 12 | 2746 | 1563 | 2.1 |
| scenes/tree/tree-base.ktx2 | 1024x1536 | 11 | 2786 | 1291 | 2.1 |
| scenes/tree/tree-middle-1.ktx2 | 1024x1025 (1024x1028) | 11 | 1534 | 703 | 1.4 |
| scenes/tree/tree-middle-2.ktx2 | 1024x1075 (1024x1076) | 11 | 1666 | 769 | 1.5 |
| scenes/tree/tree-middle-3.ktx2 | 1024x1096 | 11 | 1614 | 755 | 1.5 |
| scenes/tree/tree-top.ktx2 | 1024x1536 | 11 | 1596 | 739 | 2.1 |
| sprites/battle-things/battle-things.ktx2 | 1776x2016 | 4 | 2430 | 1175 | 4.8 |
| sprites/boss-dragon/boss-dragon.ktx2 | 4640x2464 | 4 | 12517 | 5527 | 15.2 |
| sprites/boss-things/boss-things.ktx2 | 1752x2680 | 4 | 3029 | 1361 | 6.2 |
| sprites/climb/extras.ktx2 | 472x1496 | 4 | 746 | 374 | 0.9 |
| sprites/climb/perches.ktx2 | 1984x2032 | 4 | 2362 | 1128 | 5.4 |
| sprites/cloud-perches/cloud-perches.ktx2 | 2024x1080 | 4 | 2013 | 1124 | 2.9 |
| sprites/crystal-back/crystal-back.ktx2 | 2496x2400 | 4 | 3260 | 1533 | 8.0 |
| sprites/crystal-fight/crystal-fight.ktx2 | 2912x2880 | 4 | 5633 | 2718 | 11.1 |
| sprites/dragon-fight/dragon-fight.ktx2 | 4640x3080 | 4 | 12365 | 5803 | 19.0 |
| sprites/dragon/dragon.ktx2 | 1856x1232 | 4 | 2170 | 1056 | 3.0 |
| sprites/elf/elf-moves.ktx2 | 4928x3072 | 4 | 8402 | 4094 | 20.1 |
| sprites/elf/elf.ktx2 | 1536x1440 | 4 | 1668 | 843 | 2.9 |
| sprites/fairy/fairy.ktx2 | 1408x1540 | 4 | 2006 | 817 | 2.9 |
| sprites/finale-things/finale-things.ktx2 | 1520x2048 | 4 | 2169 | 997 | 4.1 |
| sprites/fire/fire.ktx2 | 2992x1728 | 4 | 3048 | 1850 | 6.9 |
| sprites/garden-things/garden-things.ktx2 | 2036x928 | 4 | 2094 | 836 | 2.5 |
| sprites/magic-star/magic-star.ktx2 | 944x1152 | 4 | 1113 | 592 | 1.4 |
| sprites/magic/magic.ktx2 | 2376x1568 | 4 | 3019 | 1637 | 4.9 |
| sprites/meadow-things/meadow-things.ktx2 | 3056x2840 | 4 | 6493 | 3587 | 11.5 |
| sprites/objects/objects.ktx2 | 952x1040 | 4 | 1105 | 506 | 1.3 |
| sprites/pip-back/pip-back.ktx2 | 2080x1656 | 4 | 2263 | 1071 | 4.6 |
| sprites/pip-fight/pip-fight.ktx2 | 2784x1344 | 4 | 2864 | 1383 | 5.0 |
| sprites/pip-hover/pip-hover.ktx2 | 1952x1920 | 4 | 1950 | 716 | 5.0 |
| sprites/pip-wings-emerald/pip-wings-emerald.ktx2 | 575x543 (576x544) | 4 | 369 | 172 | 0.4 |
| sprites/pip-wings/pip-wings.ktx2 | 622x569 (624x572) | 4 | 388 | 186 | 0.5 |
| sprites/rhonoa-eat/rhonoa-eat.ktx2 | 1280x640 | 4 | 336 | 128 | 1.1 |
| sprites/rhonoa/rhonoa.ktx2 | 2560x3840 | 4 | 4635 | 2135 | 13.1 |
| sprites/sky-sights-2/sky-sights-2.ktx2 | 2444x2092 | 4 | 6039 | 2552 | 6.8 |
| sprites/sky-sights/sky-sights.ktx2 | 3048x4072 | 4 | 9710 | 5085 | 16.5 |
| sprites/sky-things/sky-things.ktx2 | 1008x3504 | 4 | 3356 | 1653 | 4.7 |
| sprites/star/star.ktx2 | 2160x1080 | 4 | 2173 | 764 | 3.1 |
| sprites/twinkle-fight/twinkle-fight.ktx2 | 3960x2304 | 4 | 5077 | 2521 | 12.1 |
| sprites/twinkle-wings/twinkle-wings.ktx2 | 363x493 (364x496) | 4 | 264 | 134 | 0.2 |
| sprites/twinkle/twinkle.ktx2 | 2208x2656 | 4 | 4437 | 1996 | 7.8 |
| sprites/wings-open/wings-open.ktx2 | 736x1872 | 4 | 1377 | 676 | 1.8 |
| sprites/wings-purple/wings-purple.ktx2 | 604x508 | 4 | 411 | 159 | 0.4 |
| sprites/wings/wings.ktx2 | 376x360 | 4 | 156 | 69 | 0.2 |

## Verification

- `bun test tests/assets`: the index lists exactly the files on disk with their byte counts and
  SHA-256 prefixes; every PNG master (but the HUD's, which ship as PNG) has its `.ktx2` and every
  master the outputs its rule names;
  every sheet JSON's `image` has its texture; every name in `sounds.json` and `tracks.json` is
  shipped and resolves through `Bundle.audioUrl`; every KTX2 header says UASTC, zstd, linear,
  unspecified primaries, premultiplied, top-left, block-aligned size, the master's size under
  `fairyweb.size`, the expected level count and the settings of its rule; every FLAC has its WAV's
  rate, channels, depth and frame count; `record.json` matches the masters and the outputs, so a
  master edited without `bun run assets` fails the tests. `decode.test.ts` decodes three small
  sheets (`wings`, `wings-purple`, the padded `twinkle-wings`) with `ktx extract` and requires
  ≥ 30 dB over covered texels, no texel more than 32 above alpha and fewer than 0.01 % more than
  20 above, and level 1 closer to "premultiply, then mip" than to the reverse order; it fails for
  a mirrored and channel-swapped `wings.ktx2`, for mips built before premultiplying, and for a
  texture never premultiplied (each tried).
- **Git LFS pointers.** CI's Pages job has real files only under `public/` and the branch check has
  pointers everywhere. A test that needs the real bytes of a tree skips, with the reason in its
  name and one warning line per tree, when that tree holds pointers; tests that need only names
  and JSON always run. Simulated in scratch clones (`GIT_LFS_SKIP_SMUDGE=1`): all pointers →
  19 pass, 257 skip; `git lfs pull --include="public/**"` → 147 pass, 129 skip; 0 fail in both.
  `decode.test.ts` also skips when `ktx` is not on `PATH`.
- **Browser load check** (`scripts/assets/loadcheck.ts`, see its header): every texture is loaded
  through the site served by `server.ts` with three r187's `KTX2Loader` and `WebGPURenderer`,
  checked (format, size, levels and their sizes, colour space, premultiplied flag, `fairyweb.size`),
  a crop of level 0 is drawn 1:1 on the GPU, read back and compared with the premultiplied master,
  and a minified copy is drawn through the mip chain. Run in the desktop app's Chromium (Chrome
  156, WebGPU, macOS on Apple silicon; features `texture-compression-astc`, `-bc`, `-etc2`):
  **59/59 as ASTC 4×4, then 59/59 with ASTC switched off as BC7, 0 WebGPU errors**; GPU crop PSNR
  32.2–48.4 dB (median 37.0 ASTC, 36.8 BC7), rows top-first as expected (re-run after the final
  re-encode). All 66 FLACs decode to
  their WAV's length and onset, within one 16-bit step (largest difference 0.9 of a step: Chrome
  apparently scales by 1/32767 where the reference uses 1/32768);
  all 52 MP3s decode; all 10 music tracks load in `<audio>`.
- **Deterministic.** A clean rebuild in a scratch clone (masters pulled, `public/assets/`, the page
  icons and `record.json` deleted, `bun run assets`) is byte-identical to the committed tree.
- **Not verified:** Safari (macOS or iPadOS) and Firefox were not available; the iPad's ASTC path
  was exercised only through Chrome's ASTC on Apple silicon, which takes the same transcoder
  branch.
