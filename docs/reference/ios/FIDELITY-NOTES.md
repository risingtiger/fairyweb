# Fidelity notes — things a port can easily get wrong

Measured on the iPad Pro 12.9" simulator (1366 × 1024 pt, 2× pixels) and read from the iOS code
(`/Users/dave/Code/fairywings`, `docs/ARCHITECTURE.md`, the `Tuning` enums). Points (pt) are
screen points at 1366 × 1024, which is exactly the size of the reference JPEGs.

## Colour, blending and glow

1. **Blend in gamma space, premultiplied.** The Metal view is `bgra8Unorm` (not sRGB) and
   textures load with `SRGB: false`; every blend happens on the stored (gamma) values. A WebGPU
   port with an `-srgb` canvas or linear-space blending will make every glow, tint and soft edge
   look thinner and the art more saturated. Use a non-sRGB swap chain format and premultiplied
   alpha: `src·1 + dst·(1 − srcα)`.
2. **Additive = premultiplied colour with α = 0**, in the same pipeline, drawn in submission order.
   So additive glows can sit *between* normal sprites in the draw order (an orb halo over a sprite
   that is itself under a later sprite). Don't move all additive things to a final pass.
3. **Big soft glows are half resolution.** Tints, blooms, god rays, aurora, beams, spotlights and
   pulses are drawn into a 0.5-scale offscreen layer and composited with one quad *at their place
   in the draw order*. Their edges are visibly soft; full-resolution versions look crisper and
   harsher than the reference.
4. **Orb letters** are flocks of round orbs along a single-stroke rounded font (`StrokeFont`), one
   quad per orb: a halo (diameter 0.5 × letter height, α 0.56, soft falloff) with a bright core
   (0.2 × letter height), additive, ~60 % of the old game's density so neighbouring halos merge
   into one glowing string. Eight pastel lights (pink `#FF6ED2`, violet `#B06EFF`, blue
   `#64AAFF`, cyan `#5AE4FF`, mint `#6EF8BE`, gold `#FFD660`, peach `#FF9876`, white `#FFF0FF`),
   each letter favouring one. A **lit** letter keeps 75 % of its colours mixed toward gold
   `#FFD250` (halos) / pale gold `#FFF8DC` (cores) and its orbs grow 12 %. Rare sparkles twinkle.
   Words are **Title Case**. Max letter height 130 world units (~123 pt), up to 3 lines, the top
   line 150 units below the screen top. See `hud/detail-orb-letters-lit-letter-fullres.png`.
5. **The sentence shade** is a vertical gradient `rgba(30,10,64,0.74)`: solid from the top of the
   screen to 170 units above centre (~30 % down), fading to clear 110 units below centre (~60 %
   down). It fades in (rate 2/s) and out (2.5/s). The sky behind it reads as navy/violet.
6. **The ceremony / party violet tint** washes the whole scene pink-violet (meadow 24–26, tree
   22–23); it is a glow-layer tint over the world, under the HUD.
7. **Dragon colours are a hue rotation** of one red sprite sheet in the shader
   (`hues = [0, 0.34, 0.6, 0.76, 0.1, 0.5]` turns): red, green, blue, purple, orange-gold, teal.
   Everything rotates, including the yellow belly (the orange dragon has a **green** belly). A
   multiply tint will not match. The final dragon is its own purple art.

## Transitions

8. **Two different level endings.** Meadow and finale (treeFoot): the *whole screen including the
   SwiftUI HUD* blurs (up to 0.8 × 30 pt = 24 pt radius) and darkens under a violet dusk
   `#140A2E` at up to 35 % over 2.5 s. Clouds and castle: the *game* blurs under a **white**
   veil over 2.2 s while the **HUD stays sharp**, then holds white. The tree uses the orb door →
   flash → between-worlds space → hard cut. The next level after a blur opens blurred and clears
   (tree), sharp (clouds), or from white (castle, dragons).
9. **The meadow's sentence stays up** (in the shaded sky) after it is read, for the whole
   traversal, clue field and ceremony. It's easy to assume it disappears after the party.

## Draw order surprises

10. Fixed back-to-front order (`Game.render`): sky → hills → forest → (sky and far clouds seen down
    the ground gaps) → ground → islands → exit island + door → party-behind → clue things → elf →
    ceremony-behind → shadows → star orbs (back) → sidekick → wings → player → near clouds → star
    orbs (front) → left wall → effects → ceremony-front → party-front → exit flash → *screen
    space:* sentence shade → wand stream → sentence → touch pad. The **ground gaps are cut out in
    the ground layer's shader**, and blue sky with clouds shows *through* them (meadow 16–19), not
    black.
11. Clouds level: rows are drawn far → near; rows deeper than her in the backdrop, her own row in
    the world pass, nearer rows in front. Her feet sink into the cloud top and the **front of her
    cloud is drawn again over her feet**. Pip is drawn at his own depth (smaller when a row ahead).
12. Dragons / castle: a near cloud layer (parallax 1.35) and a cloud wisp (135 %) pass **in front
    of** the characters. The boss passes *behind* the bank of cloud when far.
13. The touch pad is drawn by the Metal renderer (screen space, after everything), not the HUD
    layer, so HUD panels (grown-ups) draw **over** the pad.

## Camera, parallax, depth

14. World units: the view is **1080 units tall** (1 unit = 0.948 pt), width follows the aspect
    (1440 at 4:3); y down; ground y = 0; the meadow camera rests with the grass line **81 %** down
    the screen. Tree: feet ~72 % down while climbing, ~82 % while reading, `lookUp` raises the view
    to show candidates; never below the ground. Finale: fixed view, grass ~93 % down.
15. Meadow parallax layers scroll at their own factors (sky barely moves; hills, forest, ground
    faster) and repeat horizontally (≤ 3 copies). Castle layers: sky 2 %, countryside 12 %, cloud
    bank 30 %, other towers 70 %, near wisp 135 %. Dragons: sky 0.02, peaks 0.07, hills 0.16, lands
    0.3, cloud bank 0.5, near clouds 1.35; the scene pans at 300 u/s between fights.
16. Clouds fake depth: `s = (1 + 0.6) / (Δrows + 0.6)`, `screen y = −170 + (y − (−420)) × s`; far
    rows shrink toward the horizon at screen y −170; castles grow very slowly (to 1.9×).

## Timing

17. The simulation is a **fixed 120 Hz step** with interpolated rendering (max 6 steps a frame).
    Every timing in the walkthrough is game time; a port on `requestAnimationFrame` at 60 Hz must
    step twice per frame to keep the feel (jump arcs, flight limits).
18. Key timings: letters toss with 0.07 s stagger, 1.15 s flight, 0.25 s settle; next word 0.2 s
    after a word; party 1.85 s; ceremony awaken 2.4 s, lift 4.6 s; door opening 1.4 s, walk-in
    ≤ 4 s, flash 0.5 s in / 1.4 s out, ≥ 3.5 s between worlds; meadow/finale blur 2.5 s; clouds/
    castle white 2.2 s (+0.5 s hold), castle fade-in 1.8 s, dragons fade-in 2 s; dragon breath-in
    2.8 s (her) / 2.4 s (friend), fire 1.6 s, cooldown 0.9 s, her turn ≤ 10 s; boss charge 2.8 s,
    storm 3.6 s, blast 3.4 s, breather 1.5 s; finale count beat 1.15 s, strike window −0.45/+0.6 s.
19. With `-beatPause` the whole game freezes 1.4 s at each beat (stats keep running). Mirror that
    exactly in the web autopilot so reference and port line up shot for shot.

## HUD layout (SwiftUI, points at 1366 × 1024)

20. Font: **SF Pro Rounded** (`.system(design: .rounded)`) everywhere in the HUD; pills 18 pt
    semibold; badge name 17 bold / "· worn" 16 medium; caption 22 semibold, speaker 15 bold in the
    accent pink-gold; stats 13 pt monospaced. Use a rounded sans (e.g. Nunito / SF Rounded
    fallback) — a geometric or default sans changes the whole feel.
21. Colours: panel `rgba(44,22,84,0.72)`, deep panel `rgba(36,16,72,0.82)`, 1-pt border
    `rgba(255,200,250,0.35)`, text `#FFF8FD`, muted `rgba(255,236,252,0.72)`, accent `#FFB3EF`,
    shadow `rgba(40,10,80,0.45)` radius 10–12 y 3–4. Gold stars gradient `#FFF6C2 → #FFC23F →
    #F39A1D`; empty stars white 22 %. Flight meter gradient `#B47CFF → #FFB3EF`, low `#FF8FB8`.
    Prominent pill (Skip talking): gradient `rgba(196,92,220,0.9) → rgba(120,52,200,0.9)`.
22. Layout: 16 pt edge padding inside the safe area (measured: pills' top edge ≈ 27 pt, right
    edge ≈ 17 pt from the screen edge; badge at left 16 pt). Top-right: Controls + Grown-ups pills
    (min height 48, horizontal padding 18, 10 pt apart), Skip talking 12 pt below them, stats
    under that. Star row / orb counter capsule centred at the top (padding 14 × 8, star spacing 6),
    the ✓ is a 36 pt circle (white 12 %, 1 pt white-20 % ring) in a 48 pt target 10 pt to its
    right. Caption: bottom centre, max 620 wide, padding 22 × 12, radius 18. Panels: 360 pt wide
    cards, radius 18, replacing the pill they open from.
23. Touch pad (Metal, points from the bottom-right / bottom-left **plus the bottom safe-area inset
    of ≈ 20 pt**, measured): Jump Ø112 at right 30 / bottom 30 (centre ≈ 85 pt from the right,
    105 from the bottom), Catch Ø84 at right 194 / bottom 70, Magic Ø76 at right 158 / bottom 176,
    Wand Ø84 at right 58 / bottom 198, Wings Ø64 at right 78 / bottom 330 (only once she owns
    wings). Each is a translucent violet disc with a thin coloured ring (Jump `#FF9FE6`, Catch
    `#FFD36E`, Magic `#9FD8FF`, Wand `#C9A2FF`, Wings `#E8B8FF`) and a painted icon. Stick: rests
    at (140, 140 + inset) from the bottom-left, base Ø136 (a faint thin ring), knob Ø66 (a soft
    glowing violet ball), reach 64, dead zone 12, run beyond 55 %; floating (appears where the
    thumb lands on the left half), glides back to rest in 0.25 s. In the clouds the base shows six
    direction ticks. The whole pad fades out while she is held still (reading, cut-scenes).
24. The HUD never shows world-space art: the wing trophy in the clouds is drawn by the game but
    positioned from the HUD's reported badge frame (just right of the badge, about its height).

## Look of specific things

25. Crystal is drawn side-on in Levels 1, 2, 4 and **from behind** in Level 3 (with banked
    diagonal flight frames); in the meadow she has only small translucent pink wings (no flight)
    until the ceremony gives her the purple butterfly wings (tree, finale, clouds), and the
    rainbow wings from the end of the clouds on.
26. The orb door: pink lattice double doors in a gold arch with a heart at the top, on a big green
    leaf; a little hand hint pulses over it when she's near; opening shows a violet starry swirl.
27. Between worlds: deep magenta-to-violet radial space, big soft white/pink light orbs drifting,
    thin concentric rings, faint streaks — not a plain colour.
28. Pick-the-word chips are **plain text** (dark violet rounded rects, white rounded type), not orb
    letters; the chosen word turns into orb letters when it lands. Fill-the-gaps tray pieces are
    small orb letters over a crisp white stroke; a confirmed flying piece becomes a big crisp white
    stroke letter before it whooshes off.
29. Loading card: centred dark-violet rounded card with a violet spinner and "Loading…" on a flat
    bright blue (≈ `#1E92FA`) — shown only at launch.
