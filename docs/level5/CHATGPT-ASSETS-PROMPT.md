# Fairy Wings — Level 5 ("The Castle Gardens") Visual Asset Generation Prompt

> **How to use this file:** Copy everything below the horizontal rule (`---`) and paste it directly into ChatGPT (with image generation and file export enabled). When ChatGPT finishes generating the assets, download/extract them into `incoming/level5-assets/` in this repository so they can be reviewed, packed into sprite sheets/atlases, and encoded via `bun run assets`.

---

You are the lead 2D illustrator and technical artist for **Fairy Wings**, a joyful children's reading adventure game. Please generate all **42 visual assets** for **Level 5: "The Castle Gardens"** following every artistic, compositional, and technical specification below.

## Output Folder Structure (Required)

Save **ALL** generated PNG files into the temporary holding folder `incoming/level5-assets/` using these exact four subfolders and exact lowercase filenames:

- `incoming/level5-assets/scenes/` — **5** Castle Gardens parallax layers
- `incoming/level5-assets/garden-things/` — **15** floating platforms, carrots, harvest props, and finale spectacle sprites
- `incoming/level5-assets/rhonoa-extra/` — **2** optional ground carrot-eating frames for Rhonoa the unicorn
- `incoming/level5-assets/phrase-pictures/` — **20** reading-phrase picture sprites (including 2 tintable `-paint` overlays)

Do **not** rename files, add numeric prefixes, change extensions, or combine individual sprites into contact sheets. Deliver **42 individual PNG files** in the exact paths listed below.

---

## 1. Shared Art Style Bible & Technical Pipeline Rules

Every single image across all four folders MUST share one unified visual language matching *Fairy Wings* Levels 1–4:

### Visual Style
- **Medium & Look:** Luminous storybook-watercolor / hand-painted 2D children's fantasy illustration.
- **Lighting:** Warm golden-morning fairytale sunlight coming gently from the upper-left, soft ambient bounce light, delicate magical sparkle accents where specified.
- **Line & Form:** Crisp, readable painterly silhouettes with soft, warm hand-drawn outlines (warm sepia, plum, or deep colored ink — never harsh pure-black vector strokes).
- **Color Palette:** Vibrant pastel-and-jewel tones — sunlit blush pink, royal rose, goldenrod, sky turquoise, emerald garden greens, lavender, and warm cream stone.
- **Mood:** Joyful, inviting, gentle, safe, and legible for a 7-year-old reader. Friendly rounded shapes and expressive faces.
- **Zero Text / Artifacts:** Strictly **no** text, letters, numbers, labels, signatures, watermarks, frames, or borders anywhere in any image.

### Technical Requirements (KTX2 ASTC 4×4 / BC7 Pipeline)
- **Format:** 8-bit **RGBA PNG** (straight, non-premultiplied alpha — the Fairy Wings build pipeline premultiplies alpha automatically before mipmapping and UASTC KTX2 encoding).
- **Exact Pixel Dimensions:** Every file MUST match its exact pixel dimensions listed below. **All widths and heights MUST be multiples of 4 pixels** (mandatory for WebGPU ASTC 4×4 and BC7 block compression; horizontally wrapping scene layers will fail the build if their width is not divisible by 4).
- **Clean Transparency:** For every non-opaque asset, the background MUST be 100% pure alpha transparency (`RGBA 0,0,0,0`) — **never** draw a white backdrop, gray checkerboard pattern, drop shadow fading into a white box, or bright/dark fringe halo around edges.
- **Color Continuity:** Keep saturation, line weight, shading softness, and daylight warmth completely consistent from image #1 through image #42.

---

## 2. Section A — Castle Gardens Parallax Layers (`incoming/level5-assets/scenes/`)

Generate **5** seamlessly horizontally tileable parallax layers.

### Global Parallax Rules
- **Exact Dimensions:** Every layer MUST be **2172 × 724 px** (matching `scenes/meadow/*`, divisible by 4: `543×4` by `181×4`).
- **Seamless Horizontal Tiling (`wrapU` ready):** The left edge (`x = 0`) and right edge (`x = 2171`) of **every** layer MUST wrap seamlessly with zero visible seam, abrupt cutoff, lighting shift, or color jump when tiled side-by-side (`[..., tile, tile, ...]`).
- **Depth & Aerial Perspective:** Farthest layers use softer contrast and atmospheric pastel haze; nearer layers have richer saturation and sharper botanical/stone detail so Crystal, Pip, Twinkle, Rhonoa, and floating carrots pop clearly in the foreground.

| # | Exact Save Path | Dimensions | Alpha | Detailed Art Direction |
|---|---|---|---|---|
| 1 | `incoming/level5-assets/scenes/garden-sky.png` | **2172 × 724** | **Opaque** (no transparency) | Sunlit fairytale morning/golden sky gradient transitioning from soft robin's-egg azure at the top to warm peach-gold and pastel buttercream near the horizon. Soft, fluffy sunlit clouds drifting smoothly across the upper half and subtle magical golden sunbeams/shimmer. Seamless left-to-right wrap. |
| 2 | `incoming/level5-assets/scenes/garden-spires.png` | **2172 × 724** | **Transparent sky** | Distant fairytale castle skyline resting across the lower 60% of the canvas (transparent sky above). Tall whimsical spiral turrets, iconic **pink conical rooftops**, tiny arched castle windows, delicate bridges between towers, and fluttering colorful festive pennants/banners in soft atmospheric pastel lavender-and-rose distance haze. Seamless left-to-right wrap. |
| 3 | `incoming/level5-assets/scenes/garden-castle.png` | **2172 × 724** | **Transparent top** | Mid-ground grand storybook royal castle facade spanning the lower ~75% of the canvas (transparent sky above the roofline). Features ornate **castle arched windows** (some with warm sunlit glass and tiny flower sills), spiral stone towers and staircases, whimsical **pink conical turrets**, joyful colorful festival banners and triangular bunting strung between towers, ivy-draped balconies, and grand sunlit courtyard arches. Warm cream-ivory stone. Seamless left-to-right wrap. |
| 4 | `incoming/level5-assets/scenes/garden-hedges.png` | **2172 × 724** | **Transparent top** | Near-ground royal castle gardens filling the lower ~60% of the canvas (transparent above). Lush manicured emerald hedges, whimsical swirled topiaries, carved cream-stone garden arches draped in climbing vines, sparkling tiered fairytale water fountains, and abundant colorful flowerbeds (pink roses, sunny tulips, soft lavender). Seamless left-to-right wrap. |
| 5 | `incoming/level5-assets/scenes/garden-ground.png` | **2172 × 724** | **Transparent top** | Foreground walkable royal castle garden ground. **CRITICAL ALIGNMENT:** The horizontal grass/cobblestone **walking surface line MUST sit consistently at row `y = 366 px` from the top edge** (matching `scenes/meadow/ground.png`). Above `y = 366`: transparent (only tiny occasional blades of grass or dainty petal tips peeking ~10–18 px above the walking line). From `y = 366` down to `y = 724`: lush manicured castle garden lawn, a charming sunlit cobblestone garden path along the walking line, low flowering garden borders (daisies, clover, small pink/gold blossoms), and a rich soft grassy foreground edge toward the bottom. Seamless left-to-right wrap. |

---

## 3. Section B — Garden Props, Platforms, Carrots & Finale Art (`incoming/level5-assets/garden-things/`)

Generate **15** individual sprites on **100% transparent RGBA backgrounds**, centered horizontally with generous transparent padding around all outer pixels (no clipped edges, sparkles, or petals).

### B1. Floating Garden Platforms (3 files)
- **CRITICAL ALIGNMENT:** Each floating platform MUST have a **level, clearly readable walkable flat top surface aligned at ~25% from the top edge of the image (`y ≈ 64 px` in a 256 px tall canvas)**. Keep the horizontal span wide (~80–85% of canvas width) with clean floating underside detail so platforms look naturally enchanted in mid-air.

| # | Exact Save Path | Dimensions | Detailed Art Direction |
|---|---|---|---|
| 6 | `incoming/level5-assets/garden-things/platform-stone.png` | **512 × 256** | Mossy carved fairytale garden stone ledge with a flat walkable mossy-stone top at `y ≈ 64 px`. Carved cream-stone underside tapered like an enchanted floating garden terrace, draped with trailing emerald ivy vines and tiny pink blossoms. |
| 7 | `incoming/level5-assets/garden-things/platform-flowerbox.png` | **512 × 256** | Ornate floating castle window flowerbox with decorative white-and-gold scrollwork trim. Flat lush soil-and-moss top ledge aligned at `y ≈ 64 px` (walkable across the top), overflowing along the front rim and sides with cheerful blooming pastel pink, yellow, and lavender flowers. |
| 8 | `incoming/level5-assets/garden-things/platform-banner-ledge.png` | **512 × 256** | Floating enchanted castle turret balcony ledge in warm cream stone with a small ornamental stone railing detail along the back edge and a flat walkable surface at `y ≈ 64 px`. Hanging gracefully underneath the center of the stone corbel is a small fluttering pink-and-gold royal pennant banner with gold tassel trim. |

### B2. Carrots & Harvest Props (6 files)

| # | Exact Save Path | Dimensions | Detailed Art Direction |
|---|---|---|---|
| 9 | `incoming/level5-assets/garden-things/carrot-sprout.png` | **256 × 256** | Unharvested magic carrot patch: lush, feathery bright-green carrot leaves peeking cheerfully out of a cozy rounded mound of rich garden soil (anchored near bottom-center, ~15% bottom margin) with soft magical golden sparkle motes drifting upward around the leaves. |
| 10 | `incoming/level5-assets/garden-things/carrot-sprout-golden.png` | **256 × 256** | High-value Golden Carrot patch indicator: radiant glowing emerald-and-gold feathery carrot leaves peeking out of an ornate starry ceramic/stone fairytale flower planter (anchored near bottom-center) with luminous warm-gold starlight aura and twinkling sparkles. Clearly more magical and special than `carrot-sprout.png`. |
| 11 | `incoming/level5-assets/garden-things/carrot-single.png` | **192 × 256** | Single plump, crisp, bright-orange storybook carrot angled slightly or standing upright, centered with generous padding, topped with a vibrant tuft of feathery green leaves and a fresh sunlit sheen. |
| 12 | `incoming/level5-assets/garden-things/carrot-bunch.png` | **256 × 256** | Tied bundle of 3 fresh, plump, crunchy bright-orange carrots nestled together with lush leafy green tops, tied neatly around the middle with a cute pastel-pink satin ribbon bow. |
| 13 | `incoming/level5-assets/garden-things/carrot-golden.png` | **256 × 256** | Big, magical, sparkling golden-orange giant storybook carrot with luminous metallic-gold highlights, shimmering emerald-gold leaves, and crisp starlight glints radiating gently around it. Looks legendary and delicious! |
| 14 | `incoming/level5-assets/garden-things/picnic-basket.png` | **320 × 256** | Charming woven fairytale willow picnic basket with an arched handle, lined with a cheerful pink-and-white checkered cloth draped over the rim, angled in gentle 3/4 side view (open top ready to overflow with harvested carrots), resting cleanly near bottom-center. |

### B3. Finale Spectacle Art — Unicorn Rainbow Thank-You Show (6 files)

| # | Exact Save Path | Dimensions | Detailed Art Direction |
|---|---|---|---|
| 15 | `incoming/level5-assets/garden-things/rainbow-arch.png` | **1024 × 512** | Luminous, softly translucent 7-band fairytale rainbow arch (rose-red, peach-orange, sunlit yellow, mint-green, sky-blue, periwinkle, soft violet) arching gracefully from bottom-left to bottom-right with gentle feathered ends and twinkling golden-white starry sparkles along its curve. |
| 16 | `incoming/level5-assets/garden-things/garden-flower-pink.png` | **192 × 256** | Cheerful blooming cluster of pink garden roses and tulips with vibrant emerald leaves, stems cleanly gathered and **anchored at bottom center** (bottom of stem/foliage cluster near `y = 248 px`) so it can pop up cleanly from the garden lawn. |
| 17 | `incoming/level5-assets/garden-things/garden-flower-gold.png` | **192 × 256** | Radiant blooming cluster of golden marigolds and mini-sunflowers with lush green leaves, cleanly gathered and **anchored at bottom center** (`y ≈ 248 px`), matching scale and style of `garden-flower-pink.png`. |
| 18 | `incoming/level5-assets/garden-things/garden-flower-purple.png` | **192 × 256** | Whimsical blooming cluster of lavender and purple fairytale bellflowers with graceful arching stems and leaves, cleanly gathered and **anchored at bottom center** (`y ≈ 248 px`), matching scale and style of the other two flower clusters. |
| 19 | `incoming/level5-assets/garden-things/butterfly-1.png` | **192 × 192** | Magical pastel-iridescent garden butterfly (periwinkle, blush pink, and soft gold wing markings with delicate sparkle dust) in side/3-quarter flight view facing **RIGHT** with **wings spread open**. Centered in the 192×192 canvas. |
| 20 | `incoming/level5-assets/garden-things/butterfly-2.png` | **192 × 192** | **Exact same butterfly character** as `butterfly-1.png` (matching size, body position, colors, and right-facing orientation) captured mid-flap with **wings folded upward** cleanly above its back so alternating `butterfly-1` and `butterfly-2` creates a smooth fluttering animation. |

---

## 4. Section C — Optional Rhonoa Eating Frames (`incoming/level5-assets/rhonoa-extra/`)

Generate **2** character animation cells matching the exact specifications of `sprites/rhonoa/rhonoa.png` and `rhonoa.json`:

### Strict Character & Registration Specs
- **Exact Cell Size:** **640 × 640 px**, transparent RGBA PNG.
- **Pivot & Ground Line:** Canvas pivot is at `(320, 320)`. In Rhonoa's ground frames (`stand`, `walk-1..4`), the `ground` socket is `[0, +157]` from pivot — therefore **all four hooves MUST rest cleanly on horizontal row `y = 477 px` from the top edge** (`320 + 157 = 477`), horizontally centered around `x = 320 px`.
- **Facing Direction:** Facing **RIGHT** (head on the right half of the canvas, tail flowing to the left).
- **Character Design Consistency:** Adorable white child-sized unicorn, long dark-indigo/black flowing mane and tail, soft folded/relaxed **lilac wings** on her back, spiraling **rainbow horn** on her forehead, expressive friendly eyes, compact charming storybook proportions matching Levels 4's Rhonoa.
- **Scale & Alignment:** Keep body height, shoulder position, and leg length identical between `rhonoa-eat-1.png` and `rhonoa-eat-2.png` so they loop smoothly without jitter.

| # | Exact Save Path | Dimensions | Detailed Art Direction |
|---|---|---|---|
| 21 | `incoming/level5-assets/rhonoa-extra/rhonoa-eat-1.png` | **640 × 640** | Rhonoa standing happily on all four hooves along `y = 477 px`, facing RIGHT, lilac wings gently perked, bending her neck and head slightly forward/down as she takes a joyful crunchy bite out of a bright orange leafy carrot. |
| 22 | `incoming/level5-assets/rhonoa-extra/rhonoa-eat-2.png` | **640 × 640** | Rhonoa standing in the exact same hoof placement along `y = 477 px`, facing RIGHT, head slightly lifted while happily chewing with joyful closed curved smiling eyes, cute rosy cheeks, happy puffed cheeks, and her rainbow horn glowing softly with tiny pastel sparkles. |

---

## 5. Section D — 10 New 2nd-Grade Reading Phrase Pictures (`incoming/level5-assets/phrase-pictures/`)

Generate **20** individual transparent RGBA PNG sprites for the game's reading-phrase picture composer (matching the storybook charm, bold silhouette readability, and visual style of `sprites/sky-sights/sky-sights.png`).

### Global Phrase-Picture Technical Rules
- **Bounding Box / Canvas Size:** **512 × 512 px** max bounding box (use **512 × 512 px** canvases, or clean tight crops whose width and height are both multiples of 4 and ≤ 512 px). Leave ~6–12 px transparent breathing room on edges so anti-aliased strokes are never clipped.
- **Bottom-Center Grounding Anchor:** Place every standing subject so its feet/base rests cleanly centered near the bottom edge of the subject's silhouette (matching `sky-sights.json`'s bottom-center anchor convention).
- **Facing Direction:** **ALL animals and living characters MUST face RIGHT** (`penguin`, `dolphin`, `squirrel`, `zebra`, `butterfly`).
- **Flat-Top Support Surfaces:** `mushroom`, `iceberg`, `pillow`, and `bridge` are used as surfaces that other characters or objects sit/stand/run on top of — give each a **clear, gently flat upper resting area** near the top center so another sprite placed on top looks naturally seated.
- **Tintable `-paint` Overlay Pairs (`butterfly` + `butterfly-paint` and `pillow` + `pillow-paint`):**
  - The base PNG and its `-paint` PNG **MUST have identical pixel dimensions and exact 1:1 pixel registration** so they stack seamlessly in-engine.
  - The **base PNG** (`butterfly.png`, `pillow.png`) draws the complete silhouette with neutral/white or light-cream fill in the tintable area, plus all non-tinted details (butterfly body, face, antennae, dark/warm wing outlines & vein linework; pillow stitching, warm outlines, gold corner tassels).
  - The **`-paint` PNG** (`butterfly-paint.png`, `pillow-paint.png`) contains **ONLY the tintable surface mask** (butterfly wing interiors; pillow fabric body) painted in **clean shaded white / light neutral grayscale** (bright white highlights to soft neutral gray shading — zero hue!) on a transparent background. At runtime, the engine multiplies the `-paint` layer by a color (e.g., purple, blue, or red) right over the base sprite!

| # | Exact Save Path | Dimensions | Orientation / Role | Detailed Art Direction |
|---|---|---|---|---|
| 23 | `incoming/level5-assets/phrase-pictures/rainbow.png` | **512 × 512** (or ≤ 512 mult. of 4) | Centered, bottom-anchored | Cheerful, vibrant 7-color storybook rainbow arch with two cute puffy white clouds nestled at each end. |
| 24 | `incoming/level5-assets/phrase-pictures/castle.png` | **512 × 512** (or ≤ 512 mult. of 4) | Centered, bottom-anchored | Charming fairytale castle with warm stone walls, arched wooden gate, tall turrets, whimsical **pink rooftops**, and tiny colorful fluttering flags. |
| 25 | `incoming/level5-assets/phrase-pictures/carrot.png` | **512 × 512** (or ≤ 512 mult. of 4) | Centered, bottom-anchored | Bright, crisp, crunchy orange storybook carrot with a lush tuft of feathery green leaves. |
| 26 | `incoming/level5-assets/phrase-pictures/butterfly.png` | **512 × 512** (exact match w/ `#27`) | **Facing RIGHT**, tintable base | Cute storybook butterfly in gentle 3/4 side view facing right with friendly face, slender body, curled antennae, and crisp wing outlines/markings (wing fill kept neutral light/transparent where `butterfly-paint.png` sits). |
| 27 | `incoming/level5-assets/phrase-pictures/butterfly-paint.png` | **Exact same W×H as `#26`** | **1:1 pixel-aligned overlay** | Shaded pure-white/light-grayscale wing fill ONLY for `butterfly.png` (transparent everywhere outside the wings, no outlines or body) so the game can cleanly tint the butterfly purple, blue, pink, etc. |
| 28 | `incoming/level5-assets/phrase-pictures/mushroom.png` | **512 × 512** (or ≤ 512 mult. of 4) | Flat-ish cap top (support surface) | Classic storybook spotted red-and-cream toadstool mushroom with a sturdy cream stalk and a broad, gently flattened red cap with white spots so small creatures can sit comfortably on top. |
| 29 | `incoming/level5-assets/phrase-pictures/penguin.png` | **512 × 512** (or ≤ 512 mult. of 4) | **Facing RIGHT**, bottom-anchored | Adorable happy plump storybook penguin standing on orange webbed feet facing right, rosy cheeks, bright eyes, little flippers raised cheerfully. |
| 30 | `incoming/level5-assets/phrase-pictures/iceberg.png` | **512 × 512** (or ≤ 512 mult. of 4) | Flat top surface (support surface) | Sparkling glacial blue-and-white floating iceberg with faceted icy edges and a wide, level snow-dusted flat top surface so a penguin or duck can stand cleanly on top. |
| 31 | `incoming/level5-assets/phrase-pictures/crown.png` | **512 × 512** (or ≤ 512 mult. of 4) | Centered, bottom-anchored | Gleaming golden royal storybook crown with rounded regal points studded with vibrant ruby, sapphire, and emerald jewels. |
| 32 | `incoming/level5-assets/phrase-pictures/pillow.png` | **512 × 512** (exact match w/ `#33`) | Flat-ish top (support surface), tintable base | Plump royal square/bolster fairytale cushion with a gently flat resting top (for a crown or book to sit on), featuring stitched seams and golden corner tassels (fabric area neutral/light for `pillow-paint.png`). |
| 33 | `incoming/level5-assets/phrase-pictures/pillow-paint.png` | **Exact same W×H as `#32`** | **1:1 pixel-aligned overlay** | Shaded pure-white/light-grayscale pillow fabric body ONLY for `pillow.png` (excluding the gold tassels and dark outlines, transparent outside the fabric) so the game can cleanly tint the pillow red, blue, purple, etc. |
| 34 | `incoming/level5-assets/phrase-pictures/dolphin.png` | **512 × 512** (or ≤ 512 mult. of 4) | **Facing RIGHT** | Playful, smiling sky-blue storybook dolphin arching gracefully mid-leap facing right, with cute glossy eye and light belly. |
| 35 | `incoming/level5-assets/phrase-pictures/wave.png` | **512 × 512** (or ≤ 512 mult. of 4) | Centered, bottom-anchored | Dynamic curling turquoise storybook ocean wave crest topped with frothy white seafoam curls and tiny water droplets. |
| 36 | `incoming/level5-assets/phrase-pictures/squirrel.png` | **512 × 512** (or ≤ 512 mult. of 4) | **Facing RIGHT**, bottom-anchored | Fluffy cinnamon-brown storybook squirrel with a big curled bushy tail sitting up happily on its hind paws facing right, bright curious eyes and little paws held up. |
| 37 | `incoming/level5-assets/phrase-pictures/acorn.png` | **512 × 512** (or ≤ 512 mult. of 4) | Centered, bottom-anchored | Glossy warm-brown woodland acorn with a charming crosshatched textured cap and tiny stem. |
| 38 | `incoming/level5-assets/phrase-pictures/zebra.png` | **512 × 512** (or ≤ 512 mult. of 4) | **Facing RIGHT**, bottom-anchored | Cheerful friendly striped storybook zebra trotting happily facing right, crisp black-and-cream stripes, perky tufted mane, and smiling expression. |
| 39 | `incoming/level5-assets/phrase-pictures/bridge.png` | **512 × 512** (or ≤ 512 mult. of 4) | Gently flat deck top (support surface) | Charming arched wooden-and-stone garden footbridge in side profile with low decorative wooden railings and a clear, wide, gently arched/flat deck top so animals can run across it. |
| 40 | `incoming/level5-assets/phrase-pictures/campfire.png` | **512 × 512** (or ≤ 512 mult. of 4) | Centered, bottom-anchored | Cozy stone-ringed storybook campfire with crossed wooden logs and warm dancing golden-orange flames and tiny glowing embers. |
| 41 | `incoming/level5-assets/phrase-pictures/tent.png` | **512 × 512** (or ≤ 512 mult. of 4) | Centered, bottom-anchored | Colorful peaked storybook A-frame/pyramid camping tent with rolled-back entry flaps, cheerful stripes, and tiny wooden stakes. |
| 42 | `incoming/level5-assets/phrase-pictures/lantern.png` | **512 × 512** (or ≤ 512 mult. of 4) | Centered, bottom-anchored | Warm glowing golden fairytale hanging lantern with ornate bronze/gold frame, ring handle on top, and cozy golden light radiating softly from its glass panes. |

---

## 6. Final Verification Checklist (Run Before Delivering)

Before confirming completion, please verify every item below:

- [ ] **Exact Count & Paths:** All **42 PNG files** are saved inside `incoming/level5-assets/` in the exact four subfolders (`scenes/` = 5, `garden-things/` = 15, `rhonoa-extra/` = 2, `phrase-pictures/` = 20) with exact lowercase hyphenated filenames.
- [ ] **Format & Clean Alpha:** Every file is a genuine 8-bit PNG (RGBA for all transparent assets; opaque for `garden-sky.png`). **Zero** checkerboard backgrounds, **zero** solid white/gray boxes, **zero** edge halos.
- [ ] **Block Alignment (Multiple of 4):** Every single image's width AND height are exact multiples of 4 pixels (`width % 4 == 0 && height % 4 == 0`).
- [ ] **Scene Layer Precision:** All 5 `scenes/*.png` files are exact **2172 × 724 px**, seamlessly horizontally tileable left-to-right (`wrapU` ready), and `garden-ground.png` has its grass/cobblestone walking line cleanly at **`y = 366 px` from the top**.
- [ ] **Platform Surface Alignment:** All 3 `platform-*.png` files are exact **512 × 256 px** with their flat walkable top surface aligned near **`y ≈ 64 px`** (~25% from top).
- [ ] **Rhonoa Registration:** Both `rhonoa-eat-1.png` and `rhonoa-eat-2.png` are exact **640 × 640 px**, facing **RIGHT**, with hooves resting at **`y = 477 px`** from top (`320 + 157`).
- [ ] **Phrase-Picture Rules:** All 20 files in `phrase-pictures/` are ≤ 512×512 (multiples of 4), all animals face **RIGHT**, `mushroom` / `iceberg` / `pillow` / `bridge` have flat-ish tops, and both `-paint` pairs (`butterfly` + `butterfly-paint`, `pillow` + `pillow-paint`) have **identical dimensions** and 1:1 pixel alignment with neutral white-shaded `-paint` layers.
- [ ] **Zero Text:** No text, labels, watermarks, or captions appear inside any image.
