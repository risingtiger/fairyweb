# Fairy Wings (iOS) — visual and behavioural reference

Ground truth for the three.js/WebGPU port: screenshots of every level of the native iPad game
(Swift + Metal) in play order, a beat-by-beat walkthrough of each level, and the launch options
that reach each moment. Read `FIDELITY-NOTES.md` next to this file for the things a port most
easily gets wrong.

- **Source:** `/Users/dave/Code/fairywings` working tree as of 2026-11-23 (HEAD `11dc59e
  lev4_finishup` plus uncommitted work), built from a scratch copy with the `FairyWings/App/`
  folder restored from HEAD (see "Build notes" at the end).
- **Device:** iPad Pro 12.9" (6th gen) simulator, iOS 27, landscape. The simulator renders at
  60 fps (the device runs 120 Hz; the sim steps at a fixed 120 Hz and shows every other frame).
- **Images:** `<level>/NN-description.jpg` are 1366 × 1024 (the screen in **points**: 1 px = 1 pt,
  downscaled from the 2732 × 2048 capture), JPEG q≈90. `hud/detail-*-fullres.png` are
  full-resolution (2 px per pt) crops for fine detail. NN is play order within the level;
  `clouds/30-44` are the alternative reading modes (see below).
- **Randomness:** the sentence in every reading challenge is drawn from the reading pool
  (`docs/READING-POOL.md` in the iOS repo) each run, so the words in the shots differ between
  levels and runs ("Jump To The Red Leaf That Is Big", "A Hat With A Blue Dot", …). The things
  to choose from follow the sentence.
- **Device settings that affect the look:** the simulator's saved grown-up settings were
  `phonics.mode = wholeSentence`, `phonics.groupSounds = true` ("Sounds together"),
  `phonics.outlineGaps = true`, custom sounds on. That is why the clouds level reads whole
  sentences in the main run although its own default is fill-the-gaps. The `fillGaps` and
  `pickWord` shots were taken by switching the saved mode (restored afterwards).

## Shot counts

| Folder | Level | Shots |
|---|---|---|
| `meadow/` | 1 — the meadow | 31 |
| `tree/` | 2 — the tall tree (incl. the door, flash, between worlds) | 34 |
| `treeFoot/` | 2b — back at the foot of the tree (finale) | 14 |
| `clouds/` | 3 — across the clouds (22 main + 14 reading-mode shots) | 36 |
| `castle/` | 4a — Twinkle's castle | 16 |
| `dragons/` | 4b — the six dragon fights | 25 |
| `dragonBoss/` | 4c — the final dragon and its finale | 30 |
| `hud/` | HUD panels, captions, loading card, touch pad + 12 full-res detail crops | 13 + 12 |

## Reproducing a moment (launch options → URL query parameters)

All shots used `xcrun simctl launch <udid> com.risingtiger.fairywings <options…>`. The web port
should mirror these as query parameters (`?level=clouds&autopilot&beatPause&touchPad`).

| Option | Effect |
|---|---|
| `-level <id>` | Start in `meadow`, `tree`, `treeFoot`, `clouds`, `castle`, `dragons`, or the shortcut `dragonBoss`. |
| `-autopilot` | A script plays the level with synthetic input through the real controls and prints `[beat] <name>` at each story beat. Every level has one. With it the app also moves on to the next level by itself. |
| `-beatPause` | (with `-autopilot`) the game freezes 1.4 s at each beat so a screenshot catches it. The `[beat]` lines are what the shots were keyed on. |
| `-touchPad` | Keep the on-screen touch pad even though the simulator forwards a Mac game controller. **Used for every shot.** |
| `-skipTalk` | Every talking phase is cut ~1 s in. |
| `-ending` | `clouds`: skip to the wings being given. `dragons`: the first dragon is knocked out at once. `dragonBoss`: straight to the finale (needed a build-copy fix, see below). |
| `-showGrownUps`, `-showHelp`, `-showStats`, `-showPhrases`, `-showSounds` | Open that HUD panel at launch. |
| `-pictures`, `-picturesPage n` | Draw every phrase's picture over the game (one page, 1-based). |
| `-logStats` | Renderer numbers once a second + per-phase peaks (on with `-autopilot`). |

Per level, the exact runs behind the shots:

| Shots | Launch options |
|---|---|
| `meadow/*` | `-level meadow -autopilot -beatPause -touchPad` |
| `tree/01–25` | `-level tree -autopilot -beatPause -touchPad` |
| `tree/26–34` | `-level tree -autopilot -beatPause -touchPad -skipTalk` (autopilot door fix, see Build notes) |
| `treeFoot/*` | `-level treeFoot -autopilot -beatPause -touchPad` |
| `clouds/01–22` | `-level clouds -autopilot -beatPause -touchPad` (saved mode `wholeSentence`) |
| `clouds/30–38` | `-level clouds -autopilot -beatPause -touchPad -skipTalk` with saved `phonics.mode = fillGaps` |
| `clouds/40–44` | same with saved `phonics.mode = pickWord` |
| `castle/*` | `-level castle -autopilot -beatPause -touchPad` |
| `dragons/*` | `-level dragons -autopilot -beatPause -touchPad` |
| `dragonBoss/01–15` | `-level dragonBoss -autopilot -beatPause -touchPad` |
| `dragonBoss/16–30` | `-level dragonBoss -ending -autopilot -beatPause -touchPad` (finale fixes, see Build notes) |
| `hud/01` | first second of any launch (`-level castle …`) |
| `hud/02–05` | `-level meadow -showGrownUps -touchPad`, then scrolled / the level picker tapped by hand |
| `hud/06` `07` `08` `09` | `-showHelp`, `-showStats`, `-showPhrases`, `-showSounds` (each with `-level meadow -touchPad`) |
| `hud/10`, `11` | `-level meadow -picturesPage 1` / `-picturesPage 2` |
| `hud/12` | `-level dragonBoss -touchPad`, ~3 s in, with `elf-boss-knocking-them-out.mp3` removed from the app bundle so its caption shows |
| `hud/13` | `-level meadow -touchPad`, a finger held on the left half and slid right (stick held, she runs) |

The beat names printed by each autopilot (handy as test hooks for the port):

- meadow: `start elfHello wingsFlyOff crystalReply sentenceTossed letterLit wordSwiped starEarned party elfLeading gapJump islandRide decoys wrongCatch rightCatch wingsEmerge ceremonyAwaken ceremonyLift wingsWorn crystalWingsReply walkingOff blurring done`
- tree: `start pipTalks setOff midClimb sentenceTossed sentenceUp letterLit wordSwiped candidatesIn wrongPick fallBack rightPick colorOrb stop2…stop5 readingSkipped wingsPerch onWingsPerch wingsCaught ceremonyAwaken keepsake ceremonyLift doorSeen onDoorLeaf doorOpening walkingIn flash betweenWorlds done`
- treeFoot: `floatingDown landed wingsGlide wingsOn pipThanks answers noLit yes flyingOff fading done`
- clouds: `arrive intro play row1 rescued ready read letterLit wordSwiped (fill-gaps: firstSound picked collected sound fill sentenceUp wrongPiece gapFilled sentenceFilled sentenceRead sentenceWhole) choose cloudsDown wrongCloud deliver gift wings celebrate away whiteout over done`
- castle: `castle castleClear meet talk land landed dragon dragonHovers roar charge fading end done`
- dragons: `firstBreath herTurn knockedOutN gemsN readingN choosingN newWandN nextDragonN boss`
- dragonBoss: `boss-relief boss-hush boss-spotted boss-dread boss-plea boss-arrival boss-taunt boss-spellN boss-gather boss-charge boss-storm boss-blastN boss-ouch boss-breather boss-finale` + (build-copy patch) `finale-rising finale-swoop finale-rally finale-onThree finale-count finale-push finale-miss finale-triumph finale-kick finale-flung finale-huddle finale-celebrate finale-fade done`

## HUD legend used in the index tables

- **SR** — star row: a dark capsule of empty grey stars (one per word, 8 in the meadow) at the top
  centre, filling with gold stars, and the round **✓** (grown-up's "ok") right of it.
- **OC** — orb counter (clouds and later): the same capsule with a rainbow orb and a number, + ✓.
- **SW** — spell word (final dragon): the orb counter, the small word with its current letter
  underlined, ✓ and ✗.
- **WB** — wing badge, top-left capsule ("Purple Wings · worn" / "Rainbow Wings · worn", a flight
  meter bar under the name in the tree).
- **WT** — wing trophy: two faint wings right of the badge (clouds), filling bottom-up.
- **CG** — "Controls" and "Grown-ups" pills, top-right (always present).
- **SK** — "Skip talking ⏩" pill under CG while anyone talks.
- **TP** — touch pad: stick at rest bottom-left (faint ring + glowing violet knob), buttons
  bottom-right (Jump ↑ 112 pt, Catch ✋, Magic ✦✦, Wand; the Wings 🦋 button appears once she owns
  wings). Hidden while she is held still (reading, cut-scenes).
- **SH** — the navy sentence shade over the top of the screen (while a sentence is up).
- **CAP** — speech caption (bottom centre).

# Level walkthroughs
## 1. Meadow (`-level meadow`, story `ReadingQuest`)

Captured with `-level meadow -autopilot -beatPause -touchPad` (game time `t` below is the game's own
clock from the log; beat pauses freeze it). Music: the everyday shuffled playlist
(`music/tracks.json`, tracks without a `"set"`), starts at launch and plays under everything.

| t (s) | Phase | What happens |
|---|---|---|
| 0 | `greet` | Side-on meadow, camera at rest (grass line ~81 % down the screen). Crystal stands at x=0 on the left third, the elf (Pip, no wings yet) at x=650 on the right, Twinkle the star sidekick floats by Crystal's shoulder. Two butterfly **wing charms** hover high in the sky (top middle). HUD: empty 8-star row, ✓, Controls, Grown-ups; touch pad (stick at rest bottom-left, four buttons bottom-right). |
| 1.2–3.3 | `greet` | She walks right toward him (walk cycle); he waves once she's within 420. 1.6 s after she first moves, the two wing charms flutter off up and to the right, one 0.35 s after the other (`wingsFlyOff`). |
| 3.3 | `hello` | Within 230 of him: he talks (mouth chatter, "Skip talking ⏩" pill appears under the top-right buttons). Three lines at 0, 11.35 and 19.7 s into the phase: `elf-hello-crystal` (10.74 s), `elf-wings-stuck` (7.76 s), `elf-words-clue` (2.85 s). The phase lasts 23.15 s. No on-screen captions (all lines are recorded). |
| 26.0 | `reply` | Crystal answers: `crystal-intro-accept` (2.77 s) + 0.35 s pause. |
| 29.5 | `toss` | **The sky darkens** (a navy shade comes down over the top ~45 % of the screen, the sentence backdrop) and Twinkle tosses the sentence: a stream of sparkles arcs up and every letter's orbs fly up into place, letter by letter (stagger 0.07 s, flight 1.15 s, settle 0.25 s). The touch pad fades out (every touch is now a reading touch). |
| 32.3 | `read` | **Whole-sentence read-along.** The sentence (rainbow orb letters, up to 3 lines, max letter height 130 world units, top edge 150 below the screen top) has its first letter's sound underlined. Tap a letter → it lights pale gold with a soft gold ring round it, Crystal raises her wand and a stream of light flows from the wand tip to the letter; grown-up ✓ (or typed "ok") confirms the sound (rising chime per sound). When every sound of a word is done, swipe the word (finger slides along it) → ✓ → the word hops, a star orb pops out below it and flies to the star row (one star per word; 8 words = 8 stars here). The next word begins 0.2 s later; the elf waves 2.4 s per word. |
| 66.6 | `party` | Last word read: the **party** (1.85 s light show: confetti, twinkles, soft beams), the elf hops for joy (every 0.75 s from 0.3 s while < 1.1 s) and says `elf-all-words` 1 s in. The sentence **stays up** in the sky for the rest of the level. |
| 68.6 | `lead` | `elf-lets-go` (1.41 s); he runs ahead (640 u/s), waits (2.5 s) and beckons (1.2 s) if she lags. The obstacle course: **gaps** in the ground (sky and far clouds show through the cut-outs; jump them, run+jump for wide ones) and **floating islands** that ferry her across the widest gaps (a one-way platform sliding from one edge to the other). The camera follows with look-ahead; parallax layers scroll (sky, hills, forest, ground). |
| 103.8 | `seek` | Past the course, the **clue field**: things on the grass, each one part different from what the sentence describes ("decoys"). Catch (hand button) a wrong one → it knocks her back (hurt, dizzy stars ~2 s). |
| 111.7 | `opening` | Catch the right one (here a big red leaf) → it bursts open (gold ring, burst). |
| 112.9 | `wings` | **Wing ceremony**: the butterfly wings rise out of the burst thing to y −520 (`wingsEmerge`), `awaken` 2.4 s (they glow; violet tint washes the scene), descend spiralling to her, contact, `lift` 4.6 s (she floats up to −430 in a storm of fireworks, comets, lanterns, god rays, aurora; a pink ring bursts), `settle`, `landing`. The HUD wing badge ("Purple Wings · worn") scales in at top-left. |
| 123.0 | `wingsTalk` | `elf-found-wings` (4.52 s); he walks over (≤ 2 s) and waves 2 s. Skip-talking pill shows. |
| 127.4 | `wingsReply` | `crystal-wings-accept` (6.35 s) + 0.35 s. |
| 134.5 | `walkOff` | They walk off the right of the screen together; the camera holds; ~1 s in, the whole screen (game **and HUD**) blurs and dims (`EndingVeil`: blur up to 0.8 × 30 pt, violet dusk `#140A2E` up to 35 %) over ~2.5 s. |
| 138.7 | done | Fully blurred. The app loads the tree **under the blur** and swaps it in; the tree opens still blurred and un-blurs. (The meadow's floating-door exit, `ReadingQuest.Tuning.usesDoor`, is off.) |

## 2. The tall tree (`-level tree`, story `ClimbStory`)

Captured with `-level tree -autopilot -beatPause -touchPad` (and a second run adding `-skipTalk` for
the door). Vertical climb; the camera (`ClimbCamera`) keeps her feet ~72 % down the view while
climbing and ~82 % while reading, pans sideways within the two-screen-wide playfield, and eases up
(`lookUp`) to reveal the candidate perches. Purple wings worn from the start (badge top-left with
the flight meter). Music: everyday playlist.

| t (s) | Phase | What happens |
|---|---|---|
| 0 | `intro` | Opens blurred (the meadow's blur) and clears. She walks in from off the left to a third of the way across, at the foot of the giant trunk (flowers, ferns, bunnies, a bluebird); Pip by the trunk. |
| ~4.5 | `intro` | Pip: `elf-wings-up-tree` (6.03 s). Skip-talking pill. |
| 12.4 | `climb` | She sets off: jump, then (in the air) press-and-hold jump = fly, limited to **2.4 s and 600 units above the perch she last stood on** (the badge's flight meter drains). Perches: giant floating leaves (green/yellow/red), dandelion puffs, giant flowers (red/pink/yellow/blue/purple) and branches reaching in from the screen edges; they bob gently. Parallax backdrop: the painted tree in sections (base, middle 1–3, top), sky with clouds, distant mountains/waterfalls. |
| 21.9 | `stop` | First **reading stop**: she lands on a sturdy perch in the lower part of the screen; Twinkle tosses the sentence (same orb letters and read-along as the meadow). The first stop is read by hand; the autopilot lets the grown-up skip (Grown-ups → "Skip the reading") at stops 2–5. |
| 48.8 | `pick` | After the last word: the words dissolve (orbs swirl apart) and **2–3 candidate perches** arrive (floaters drift down from above, branches grow in from the edge), each carrying a thing the sentence might describe (here: purple top hats with dots on yellow flowers, a leaf with a blue dot). Nothing marks the right one. |
| 50.2 | | **Wrong pick**: it crumbles (shakes, breaks) and she falls; a **dandelion puff** catches her and she floats down onto the perch two hops back (`fallBack`). |
| 57.2 | `confirm` | **Right pick**: confirmation pulse (rings + glow wash over the perch, sparkle fountain, chime, Twinkle cheers); only then the big **colour orb** appears over it and sinks into the perch; the wrong ones fade away. The climb carries on above. |
| 68.8 / 89.9 / 110.2 | `stop` 2–4 | Same loop higher up (sentences from the reading pool; candidates e.g. pink shapes, owls). |
| 128.0 | `stop` 5 | The last sentence (e.g. "Fly Up And Get The Wings"): no colour orb after it. |
| 134.8 | `wings` | A big **golden flower** drifts down carrying **Pip's (green leaf) wings**; the camera shows the crown of the tree. |
| 141.7 | `ceremony` | She stands under them and catches → the same ceremony as the meadow (violet tint, god rays, fireworks); the wings shrink into a glowing **keepsake** that follows Twinkle (she doesn't wear them). |
| 152.6 | `door` | A big floating leaf drifts in carrying the standard **orb door** (pink lattice doors in a gold arch, heart at the top). She flies onto the leaf and presses Catch near the door → it opens (burst, `toss`+`star` sounds), she walks in (4 s), a **flash** swallows her (0.5 s in, 1.4 s out) and she floats in **the space between worlds** (deep violet) for ≥ 3.5 s while the next level loads. |
| | `through` | Swap to `treeFoot`. |

## 3. Back at the foot of the tree — the finale (`-level treeFoot`, story `FinaleStory`)

Captured with `-level treeFoot -autopilot -beatPause -touchPad`. The view holds still (centre x 70,
y −470, grass ~93 % down). Touch pad hidden (she's held still) except the HUD.

| t (s) | Phase | What happens |
|---|---|---|
| 0 | `arrive` | She floats down from above the top of the view (start y −1400) over 3.2 s, slowing, and is let go 24 above the grass to land beside Pip. |
| 3.7 | `gift` | 0.5 s after landing Pip's wings glide from beside Twinkle to his back. |
| 6.2 | `party` | They fasten on (ring burst round Pip, he hops); party (beams, confetti). |
| 8.2 | `thanks` | 1 s into the party Pip: `elf-you-did-it` (6.92 s; he asks her to help find Twinkle). Skip-talking pill. |
| 15.6 | `choose` | 0.3 s after his line he throws **"Yes" and "No"** up into the sky out of his hand (orb letters, sky shaded as for any sentence). Tap a word → it lights gold. "No" only lights (a curious star, a soft `attack` sound). |
| 18.2 | `yes` | "Yes" → collect + star chimes, Twinkle spins and cheers, Crystal: `crystal-little-scary` (5.64 s). |
| 22.8 | `flyOff` | 0.8 s before her line ends they lift off toward the upper right (her 560 u/s, Pip 600 u/s, a little behind/below). 1 s later the scene fades and blurs over 2.5 s (`Story.ending`). |
| 25.5 | `end` | Fully blurred; the clouds level is swapped in. **The clouds open sharp** (no un-blur): they fly in out of the foreground. |

## 4. Across the clouds (`-level clouds`, story `CloudsStory`)

Captured with `-level clouds -autopilot -beatPause -touchPad` (whole-sentence reading, the device's
saved mode), plus two short runs of the first challenge with the saved mode switched to
`fillGaps` and `pickWord` (see "Reading modes" below). Fake-depth 3D: rows of stepping clouds
recede to a horizon at screen y −170 (scale `s = (1 + 0.6) / (Δrows + 0.6)`); Crystal and Pip are
seen **from behind**. Twinkle's castles float on the horizon and grow very slowly (up to 1.9×).
The HUD shows an **orb counter** pill (count of orbs caught) in place of the star row, and the
two new wings (rainbow + emerald) float faint just right of the wing badge (the "wing trophy",
filling from the bottom). The stick shows six direction ticks (up, up-left, up-right, left,
right, down). Music: everyday playlist.

| t (s) | Phase | What happens |
|---|---|---|
| 0 | `arrive` | They fly in out of the foreground (huge, from behind, then shrinking) and land on the first clouds. |
| 3.1 | `intro` | Crystal: `crystal-kingdom` (6.92 s), Pip: `elf-better-hurry` (1.88 s). Skip-talking pill. |
| 12.8 | `play` | Hop cloud to cloud: push the stick **the way the next cloud lies** (up = straight ahead, up-left / up-right = diagonal) and jump; she flies (from behind, shrinking, banking with `fly-left/right` frames) and drops onto it. Pip always waits one cloud ahead (on its lean side), looking back and waving every 3.5–6 s. The next cloud glows. Critters (birds, butterflies, moths, ladybugs) sweep across in long arcs. |
| 19.2 | | The autopilot pushes the wrong way once: she misses, drops a little, and a big **dandelion seed** swoops in, she grabs its stalk (`crystal-hang` frames) and it carries her back. |
| 25.0 | `ready` | Challenge cloud (clouds 3, 9, 15, 21, 27): a **ring of light swells from the horizon**, Pip stands beside her (her left), the camera lowers everything 165. 2.6 s. |
| 27.6 | `read` | The top half shades navy; the sentence rises up out of the horizon (whole-sentence mode) and is read exactly as in the meadow. Critters fade away while a sentence is up; the corner wings fade right down. |
| 53.0 | `choose` | **Three clouds drop in** ahead (up-left, ahead, up-right), one after another, each with a painted thing (here: a blue flower and a ladybug; decoys a red flower, a bug alone). |
| 57.2 | | Wrong cloud: it dissipates under her (puffs spreading and fading), she falls, the dandelion brings her back; that way is empty sky from then on. |
| 63.5 | `deliver` | Right cloud: the other two fade, the sentence swirls away, an orb pops out of the thing, flies to her and bursts into eight lights that fly up to fill the corner wings by a fifth. On she hops. Four more challenges follow the same pattern (sentences change per run, drawn from the reading pool). |
| 259.9 | `gift` | Wings full: they glow; Pip flies over beside her; the camera glides in and rises; the wings drift down onto their backs. |
| 262.5 | `wings` | She earns the **rainbow wings** (badge changes to "Rainbow Wings"), Pip the emerald pair. |
| 265.9 | `celebrate` | Burst of light, the party, both cheer; from 1.5 s on the stick up or jump sends them off; after 4 s a bouncing arrow over her head shows the way. |
| 270.9 | `away` | They take off from behind and fly 7 rows into the distance toward the castles, faster over 5 s, shrinking; camera holds. From 2.2 s in the scene **blurs and fades to white** over 2.2 s (HUD stays sharp), holds white 0.5 s. |
| 275.8 | `over` | All white; the castle level is swapped in under the white. |

## 5. Twinkle's castle (`-level castle`, `CloudsStory` from its castle scene, `CastleVisit`)

Captured with `-level castle -autopilot -beatPause -touchPad`. A fixed side-on stage (1.55 screens
tall, so the fairies are a fifth of the screen) panned by the camera; layers at 2 % (sky), 12 %
(countryside), clouds, 30 % (cloud bank), 70 % (other towers), the near tower + balcony on the
left, a wisp of cloud in front at 135 %. Crystal is drawn side-on with the rainbow wings.

| t (s) | Beat | What happens |
|---|---|---|
| 0 | `arrive` (`castle`) | Opens in white and fades in over 1.8 s while the camera drifts in; Crystal appears at the very right edge, free to fly anywhere (stick, 2-D flight); Pip glides in from the right and hovers beside the balcony; Twinkle (all in yellow, dotted dragonfly wings) stands on it. |
| 4.0 | `meet` | Pip calls out to Twinkle and she flies up to meet them (1.8 s). |
| 5.8 | `talk` | The meeting in the air (~17 s): `elf-castle-came-fast` (9.64 s), `twinkle-castle-thank-you` (4.44 s), `crystal-castle-friends` (2.27 s), then 2 s of hovering. Twinkle turns to face Crystal; Twinkle and Pip play their hover loops. Skip-talking pill. |
| 23.4 | `land` | The game takes her over; all three fly down onto the balcony (Twinkle by the doorway, Crystal middle, Pip at the end; 2.4 s), then `twinkle-castle-dragons-attacking` (7.81 s). |
| 35.0 | `dragon` | 0.8 s later the red dragon flies in from just off the right, far and small, to hover big over the countryside (6 s; flapping `fly-1/2/3/2` with a low whoosh each stroke, additive glows at throat and eye); the camera pans right a little; they face it; Twinkle points. From 1.6 s: `crystal-castle-dragon-coming` (3.0 s), `elf-castle-use-your-wand` (3.55 s). It roars once there (throat flares). |
| 43.9 | `charge` | All three fly up off the balcony at it, speeding up, the camera panning on; from 0.9 s it blurs and fades out to white (2.2 s). |
| 47.0 | `end` | All white → the dragon fights open from white. |
## 6. The dragon fights (`-level dragons`, story `DragonStory`)

Captured with `-level dragons -autopilot -beatPause -touchPad` (all six dragons, ~10.5 min of game
time; the autopilot skips the talking and, after a short look, the reading). Side-on open sky over
fairyland (`FairylandSky` parallax: sky + sun 0.02, snowy peaks 0.07, hills 0.16, lands 0.3, a cloud
bank 0.5, near clouds 1.35 in front of everyone). Crystal flies freely with the stick (950 u/s,
2-D, never past the dragon's head); Twinkle hovers upper-left, Pip lower-left on a dandypuff. The
HUD keeps the orb counter and the rainbow-wings badge. Music: the level's own set (`"set":
"dragons"`: "Fairy Battles", "Slime Hero"). The scene pans right at 300 u/s between fights.

| t (s) | Phase | What happens |
|---|---|---|
| 0 | `fadeIn` | Opens from the castle's white (2 s fade). The red dragon hovers on the right (0.85 size), roars (`standoff`, 2.2 s). |
| 4.2 | `windup` → `breath` | **The dragon's attack**: breath-in frames (2.8 s at her, 2.4 s at a friend), throat glow, a pulsing aim line toward the target (follows for the first 60 %, then holds), then the **fire** (a long flame sprite from its mouth, 2.05 × its width) for 1.6 s, then `cooldown` 0.9 s. Every other round it breathes at Crystal; the others at Twinkle/Pip, who dodge only 15 % of the time. Caught → tumble, a dandypuff swoops in and carries them back (`SkyFall`), and they miss their next turn. |
| | `friendTurn` | Twinkle (magic star) or Pip (seed) flies in, throws, flies back (3.3 s); the dragon flinches (hurt frames), hearts — doesn't count. |
| 12.8 | `herTurn` | Up to 10 s: chime, glow + ring round her in her wand's colour, sparkles circling and rising, wand out and glowing, a big gold **star bouncing over her head**; sparkles circle the dragon's head to show the reach (0.6 × its width from its chest). Wand button in reach → purple lightning from wand tip to chest + a dazzling rainbow burst inside the dragon; out of reach → fizzle. |
| 35.5 | `defeat` | Third zap: knocked out — it reels about dazed (knock-out frames held 1.3–1.6 s, shaking, bursts, sparks), curls up and falls away. |
| | `victory` | Everyone cheers; 2 s later Twinkle: `twinkle-fight-dragons`. |
| 50.4 | `shower` → `gems` | ~70 gems (hearts, faceted gems, stars) float through; the **potion** bottle appears at the top under the HUD. The first time, Pip's `elf-collect-gems` is due — its mp3 is missing; in the build it holds 8 s with the skip-talking pill but **no caption** appeared (checked without the autopilot). Then gems wait ahead every 340–470 units; in reach one glows gold with a little hand over it; Catch takes it (a light flies into the potion; 10 fill it). |
| 66.0 | `potion` → `read`/`fill` | Full: the potion sinks to the bottom middle, glows, its cork pops and the reading's missing letters fly out of its neck (gaps way by default; top half shaded navy). The autopilot skips the reading after a moment, which fills the gaps at once. |
| 71.6 | `choose` | Three things float in on dandypuffs (top, middle, bottom, right of the screen). A wrong one's wind blows her back (she drops; a dandypuff carries her up). |
| 80.9 | `wand` | The right one brings a **new wand** on a puff (hearts, a little ceremony). Wands: her plain wand, then `wand-1` … `wand-6`, each a new colour. |
| ~85 | `onward` → `approach` | They fly on; a suspense sting; the next dragon passes in the distance (small L→R, bigger R→L — Pip `elf-theres-another-one`, Crystal `crystal-stronger-than-dragon` — bigger L→R) then flies in from the right. |
| … | × 6 | Same loop for six dragons, each the red art hue-rotated on the GPU (`hues = [0, 0.34, 0.6, 0.76, 0.1, 0.5]`): **red, green, blue, purple, orange-gold, teal**. |
| 587 | `boss` | After the sixth wand, with no fade: the final dragon (next section). |
## 7. The final dragon + finale (`-level dragonBoss`, `DragonStory` phase `.boss`, `BossScene` / `BossFinale`)

Captured with `-level dragonBoss -autopilot -beatPause -touchPad` (build-up and all seven spells)
and `-level dragonBoss -ending -autopilot -beatPause -touchPad` (the finale; see "Build notes" —
`-ending` needed a one-line wiring fix in the build copy). In the real game this follows the sixth
wand with no fade. The boss is its own **purple dragon art** (not a hue-rotated red), 1.08 × size.
Music: falls almost silent (`musicHushed`) for the hush, then the `boss` set
(`boss-suspense.mp3`, looped). Every line is recorded; a line whose mp3 is missing shows as a
**speech caption** (bottom centre) for its `seconds` (see `hud/12-speech-caption-boss-line.jpg`).

| t (s) | Beat | What happens |
|---|---|---|
| 0 | `relief` | Fireworks and cheering — Pip `elf-boss-knocking-them-out` (5.25 s), Twinkle `twinkle-boss-cant-believe-it` (4.91 s). |
| 10.9 | `hush` | Music falls almost silent for 5 s; the sky starts to **darken** (`gloom`, rate 0.16/s) to a dusk violet-blue. |
| 15.9 | `spotted` | Crystal `crystal-boss-really-big` (7.31 s); it passes tiny, far off. |
| 23.5 | `dread` | Suspense music starts; 3 s pause. |
| 26.5 | `plea` | Twinkle asks for help, Crystal is scared, Pip explains the wands; it passes again, nearer, **behind the bank of cloud**. |
| 45.6 | `arrival` | It flies into full view on the right (3.6 s) and roars. |
| 49.2 | `taunt` | `dragon-boss-too-powerful` (its talk frames). |
| 53.7 | `spell` | The pad goes away (`player.still`): a finger anywhere draws. HUD star-row area shows the small **word** ("zap") with the current letter underlined, plus **✓ and ✗**. Finger down → Crystal's casting frame, wand turned toward the finger, crackling magic from wand tip to fingertip; glitter stays along the path (`SpellTrail`). A faint thread of light ties her wand to the **orb** (middle of the sky). ✗ → it falls away and fizzles; ✓ → the drawing flies into the orb, which grows; Twinkle `twinkle-boss-runes-growing`. Friends attack every 9 s (doesn't count). Words: zap, boom, pop, bam, pow, bop, bang. |
| 65.7 | `gather` → `charge` | Last letter reaches the orb; `charge` 2.8 s (the orb pulses with lightning, lightning from her wand to it). |
| 69.5 | `storm` | 3.6 s: the screen washes with light, rays turning, three rings of runes counter-rotating, lightning across the screen, shake building. |
| 73.1 | explosion → `blast` | One instant of **white flash** (whole screen), the great bolt from wand to chest; then `blast` 3.4 s: bursts all over the dragon (drawn as a white silhouette), rings of runes, lightning; it recoils. |
| 76.5 | `ouch` | It holds its `beaten` frame through `dragon-boss-owie`, then Pip `elf-boss-spells-working`, +2 s. |
| 82.6 | `breather` | 1.5 s, then the next word (× 7 in all; ~30 s per spell with the autopilot). |
| 255 (finale run t=0) | `finale` → `rising` | 3.4 s: **Rhonoa** (a white winged unicorn with a purple mane, rainbow trail off her horn) rises tiny from behind the cloud bank; Twinkle `twinkle-boss-knew-rhonoa-would-come`. |
| 3.7 | `swoop` | 2.6 s: she swoops in beside them and turns to face the dragon. |
| 6.7 | `rally` | Rhonoa `rhonoa-boss-kick-dragon`, Crystal `crystal-boss-all-at-once`. |
| 13.2 | `onThree` | Pip `elf-boss-on-three`; **three grey stars** appear at the top. |
| 16.9 | `count` | "One… Two… Three!" on a 1.15 s beat (`elf-boss-one/two/three`); each star lights (gold, pink, mint); a ring of runes closes in on the dragon; magic gathers at each friend's hand, Rhonoa's horn and her wand. Her strike = wand button or a tap anywhere, window −0.45 s … +0.6 s around their strike (0.1 s after "Three!" starts). |
| 19.3 | `push` → `miss` | Beams from all three (Rhonoa's is a rainbow ray) onto a **shield** round the dragon. The autopilot misses the first time: the shield flashes white, throws a ring, the screen dims, a big **pink ✗** over the dragon, grey puffs, friends knocked back, the dragon laughs. 2.8 s, then Pip's whole count again (the grown-up's ✓ during the count makes the strike count). |
| 28.7 | `triumph` | 5.5 s: white flash, the shield in pieces, four beams to its chest, rays and three rings of runes, fireworks, confetti; it holds its beaten frame; the sky clears (gloom → 0.15) back to day blue. |
| 34.2 | `kick` | It turns tail (mirrored); Rhonoa flies up behind it, bucks (`kick-1/2/3`), a comic **gold starburst** at her hooves. |
| 35.2 | `flung` | 2.8 s: it tumbles away up to the far top right, behind the cloud bank, gone with a twinkle; Rhonoa flies back cheering. |
| 39.1 | `huddle` | 2.2 s: all four glide to a ring round the middle (Crystal lower-left, Twinkle upper-left, Rhonoa upper-right, Pip lower-right), swaying. |
| 41.3 | `celebrate` | 9 s: a light grows in the middle with rays and the **victory sigil** (a jewelled rainbow ring of runes) turning; 0.8 s in all four: `everyone-boss-we-did-it`; flash, fireworks, confetti all the time, rainbow rings pulsing out. |
| 50.3 | `fade` | 2.5 s to **white** (music hushed). |
| 52.8 | `end` / done | All white. Last level: the app stays here ("it's the last level, so she stays"). |

## How one level hands over to the next

| From → to | Transition |
|---|---|
| meadow → tree | Walk off right while the **whole screen including the HUD blurs and dims** (violet dusk); the tree is loaded and swapped in under the blur, then opens blurred and clears. (No door in the meadow: `usesDoor = false`.) |
| tree → treeFoot | The **orb door**: catch by the door → it opens (1.4 s) → she walks in → pink-white **flash** (0.5 s in, 1.4 s out) → **between worlds** (deep magenta-violet space, big soft light orbs, rings) for ≥ 3.5 s while the next level loads → **hard cut** to the finale. |
| treeFoot → clouds | Fly off up-right; fade + blur (the same `EndingVeil` as the meadow, 2.5 s) → the clouds start **sharp** with no fade-in, as they fly in out of the foreground. |
| clouds → castle | Fly away into the distance; the scene blurs under a **white** veil (2.2 s; the HUD stays sharp), holds white 0.5 s → the castle opens in white and fades in (1.8 s). |
| castle → dragons | Charge at the dragon; blur + white (2.2 s) → the fights fade in from white (2 s). |
| dragons → boss | No transition: same scene, the boss phase starts after the sixth wand. |
| boss → end | Fade to white (2.5 s); the app stays there (the real ending is to come). |

The loading card (`hud/01`) is only shown at app launch; between levels the next level loads
while the current one is still on screen (blurred, white, or between worlds).

## What could not be captured (and why)

- **Grown-ups panel detail per level**: captured in the meadow only (the panel is the same in
  every level; only "Reading now" and the selected level change).
- **Touch pad pressed states** (button lit on press) and **the stick pulled down to crouch**: not
  captured — synthetic taps can't be held while screenshotting a button reliably; the held-stick
  state is in `hud/13`.
- **Speech captions in normal play**: every line in the build is recorded, so no caption ever
  shows; the one line without an mp3 (`elf-collect-gems`, the first gem shower) showed **no** caption
  in a run without the autopilot (`-level dragons -ending`), only the skip-talking pill for its 8 s. `hud/12` was made by removing one boss mp3 from a copy of the app
  bundle (the boss shows a caption for any line whose mp3 is missing).
- **The tree's 2nd–5th reading stops being read** (the autopilot reads stop 1 by hand and has the
  grown-up skip the rest), and **the meadow / tree in fill-the-gaps or pick-the-word mode**: the
  modes look the same in every level (one `ReadingTurn`), so they were captured once in the clouds
  (`clouds/30–44`). Levels 1–2 pick their gaps with phonics rules (`GapRules`, 2–4 pieces a
  sentence).
- **The tree's wobbly-perch trap**: turned off in the code (`ClimbLayout.Tuning.pathTraps = false`).
- **Fast animation bursts** (zap lightning frame, fire breath start, ceremony comets): screenshots
  were taken every 1–2 s plus at every beat; simulator video recording was unreliable in this
  session (a stuck recorder blocked the later runs), so no frame-by-frame video was used. The design docs' timings (quoted in the
  walkthroughs) are the reference for those.
- **Audio** cannot be screenshotted: the voice lines, music sets and sound cues listed in the
  walkthroughs come from the code (`AudioMix`, `VoiceCues`, `BattleTalk`, `CastleTalk`,
  `music/tracks.json`) and the `[stats] … voice=<line>` log lines of the runs.

## Build notes (scratch copy only; the iOS repo was not touched)

- Copied the working tree to a scratch folder and restored `FairyWings/App/` (14 files) from HEAD
  with `git archive HEAD FairyWings/App`. The HEAD App files **compiled unchanged** against the
  newer working-tree sources (zero warnings).
- To reach moments the HEAD autopilots couldn't, three small patches were made **in the copy**
  (all marked `[reference-capture patch]`):
  1. `App/ClimbAutopilot.swift` `toDoor`: tap Catch whenever she is within 200 × 130 units of the
     door (in the air or not). Unpatched, the autopilot hovers round the door for ever and never
     opens it (the same happens at HEAD).
  2. `App/DragonsAutopilot.swift` `driveBoss`: during the boss finale print each finale stage as a
     beat and, after one miss, have the grown-up press ✓ during the count (the documented
     assist). Unpatched, the strike on three is never made and the count/miss loop repeats for
     ever.
  3. `App/GameHostView.swift` `makeGame`: `-level dragonBoss -ending` calls
     `boss.skipToTheFinale()` (as `docs/level4/DESIGN.md` §9.4 documents); the HEAD App only knew
     `skipToTheKnockOut()`, so the option knocked out a seventh dragon instead.
- `-touchPad` was used everywhere (the simulator forwards the Mac's game controller, which would
  otherwise hide the pad and show the keyboard corner hint).

# Shot index

### `meadow/`

| File | Moment | On screen | HUD |
|---|---|---|---|
| 01-opening-crystal-elf-wing-charm | t≈0.3, `greet` | Side-on meadow: rainbow mushrooms, floating islands, rainbow, dandelion seeds drifting; Crystal (left third) with Twinkle the star, the elf right; a pink-violet butterfly wing charm hovering top middle | SR (8 empty) CG TP |
| 02-walking-to-elf | she walks right | walk cycle; charm still up | SR CG SK TP |
| 03-elf-hello-skip-talking | `hello` begins | elf talking (no captions) | SR CG SK TP |
| 04-wing-charm-flies-off | 1.6 s after she moved | the charm flutters off up-right | SR CG SK TP |
| 05-crystal-reply | `reply` | Crystal answers | SR CG SK TP |
| 06-sentence-tossed-sky-darkens | `toss` | navy shade comes down; Twinkle's sparkle arc throws the letters up | SR SH (pad gone) |
| 07-sentence-letters-flying-into-place | toss, mid-flight | rainbow orb letters streaming into "…Leaf That Is Big" | SR SH |
| 08-sentence-up-first-letter-underlined | `read` | 2-line sentence, first sound underlined (short white bar) | SR SH |
| 09-letter-tapped-wand-stream | `letterLit` | "J" lit pale gold with a gold ring; wand raised, stream of light from wand to letter | SR SH |
| 10-word-swiped | `wordSwiped` | "Jump" lit gold along its length, ring at the finger | SR SH |
| 11-word-hops-star-earned | `starEarned` | "Jump" hops (letters bounce), first gold star in the row | SR (1 star) SH |
| 12-reading-mid-sentence | later word | sound underlined under "The"; stream from wand | SR (2–3 stars) SH |
| 13-last-word | last word | "Big" being read | SR SH |
| 14-party | `party` | sentence stays up; light beams, confetti, glow; elf hops | SR (8 gold) SH |
| 15-elf-leads-off | `lead` | the camera follows right; sentence stays at the top for the rest of the level | SR SH CG TP |
| 16-gap-jump | `gapJump` | she jumps a gap; through the cut-out in the ground you see blue sky and clouds below | SR SH TP |
| 17-landing-after-gap | after the gap | | SR SH TP |
| 18-island-ride | `islandRide` | she stands on a floating grassy island crossing a wide gap; waterfall background | SR SH TP |
| 19-jumping-onto-island | | | SR SH TP |
| 20-decoys-in-field | `decoys` | clue field: giant red leaf-shaped things on the grass, dandelions | SR SH TP |
| 21-wrong-catch-knocked | `wrongCatch` | she's knocked back (hurt pose) from a decoy | SR SH TP |
| 22-right-catch | `rightCatch` | catch ring (gold) on the right leaf, it starts to burst | SR SH TP |
| 23-wings-emerge | `wingsEmerge` | pink-white burst, the wings rise out | SR SH TP |
| 24-ceremony-awaken | `awaken` | violet tint over the whole scene, glowing wings above | SR TP |
| 25-ceremony-lift | `lift` | she floats up in fireworks, god rays, aurora; wing badge has appeared | SR WB TP |
| 26-ceremony-descends-wings-on | settle/landing | she drifts down wearing the purple wings | SR WB TP |
| 27-wings-worn-wing-badge | `wingsTalk` | elf talks; "Purple Wings · worn" badge | SR WB CG SK TP |
| 28-crystal-wings-reply | `wingsReply` | | SR WB SK TP |
| 29-walking-off-together | `walkOff` | they walk right | SR WB |
| 30-blurring-out | ending ≈0.5 | whole screen incl. HUD blurring, violet dusk | (blurred) |
| 31-fully-blurred-handover | ending = 1 | fully blurred; the tree is swapped in under the blur | (blurred) |

### `tree/`

| File | Moment | On screen | HUD |
|---|---|---|---|
| 01-opening-unblurs-from-meadow | t≈0.3 | still blurred from the meadow, clearing | (blurred) |
| 02-pip-intro-skip-talking | `pipTalks` | foot of the giant trunk, blue flower and yellow leaf perches, bunnies, bluebird; Pip by the trunk | WB SR CG SK TP |
| 03-sets-off-first-jump | `setOff` | she leaves the grass | WB SR CG TP |
| 04-flying-up-from-flower-perch | climbing | flying up past a purple flower perch; distant waterfalls | WB SR TP |
| 05-mid-climb-leaf-perch | `midClimb` | on a yellow leaf, trunk and sky | WB SR TP |
| 06-star-tosses-sentence-letters-flying | stop 1 `toss` | letters flying into "A Hat With A Blue Dot" | WB SR SH |
| 07-sentence-up-reading-framing | `sentenceUp` | camera at reading framing (feet ~82 % down) | WB SR SH |
| 08-letter-tapped | `letterLit` | "A" lit gold | WB SR SH |
| 09-word-swiped-star | `wordSwiped` | "Hat" swiped, first star | WB SR SH |
| 10-three-candidate-perches-camera-looks-up | `candidatesIn` | 3 candidates: purple top hats with dots on yellow flowers, a leaf; camera raised | WB SR TP |
| 11-wrong-perch-crumbles | `wrongPick` | she lands on a wrong hat perch | WB SR TP |
| 12-fall-back-dandelion-floats-her-down | `fallBack` | a dandelion puff carries her down | WB SR TP |
| 13-right-perch-confirm-pulse | `rightPick` | confirmation pulse on the right perch | WB SR TP |
| 14-color-orb-sinks-into-perch | `colorOrb` | colour orb over the perch | WB SR TP |
| 15-climbing-on-trunk-pans-sideways | climb | camera panned to the trunk's side, branch perch | WB SR TP |
| 16-stop2-candidates-pink-shapes | stop 2 pick | pink ball / cube / star things on perches | WB SR TP |
| 17-stop3-sentence-before-skip | stop 3 | "A Hat On An Owl" (grown-up skips) | WB SR SH |
| 18-stop3-candidates-owls | stop 3 pick | owls on perches | WB SR TP |
| 19-stop5-last-sentence-fly-up-get-wings | stop 5 | "Fly Up And Get The Wings" | WB SR SH |
| 20-golden-flower-with-pips-wings-arrives | `wingsPerch` | big golden flower with Pip's green leaf wings; crown of the tree | WB SR TP |
| 21-wings-caught | `wingsCaught` | catch, glow round the wings | WB SR TP |
| 22-ceremony-awaken | `awaken` | violet tint, light | WB SR |
| 23-ceremony-lift-keepsake | `lift` | god rays, fireworks; the wings become a keepsake by Twinkle | WB SR |
| 24-door-leaf-drifts-in | `doorSeen` | big green leaf with the orb door (pink lattice, gold arch, heart) | WB SR TP |
| 25-on-door-leaf | `onDoorLeaf` | she's on the leaf next to the door | WB SR TP |
| 26-catch-opens-door-burst | `doorOpening` | catch → the door glows | WB SR (pad fading) |
| 27-door-glows-opening | opening | bright glow in the doorway | WB SR |
| 28-doors-open-violet-swirl | opened | doors gone, violet starry swirl inside the arch | WB SR |
| 29-walking-in | `walkingIn` | she walks into the doorway | WB SR |
| 30-in-the-doorway-rays-flash-starts | `flash` begins | light rays behind the door | WB SR |
| 31-flash-swallows-her | flash | whole screen pink-white | WB SR (HUD stays) |
| 32-between-worlds | `betweenWorlds` | deep magenta/violet space, big soft glowing orbs, faint rings, streaks; she floats with her wand | WB SR CG |
| 33-floating-between-worlds | | | WB SR CG |
| 34-handover-treefoot-hard-cut | | hard cut to the finale (no fade) | WB CG |

### `treeFoot/`

| File | Moment | On screen | HUD |
|---|---|---|---|
| 01-floating-down-beside-pip | `floatingDown` | she floats down at the top left; tree roots, bluebird, bunnies, Pip | WB CG |
| 02-landed | `landed` | | WB CG |
| 03-pips-wings-glide-to-him | `wingsGlide` | green wings gliding toward Pip | WB CG |
| 04-wings-fasten-ring-burst | `wingsOn` | ring burst round Pip, light rays, confetti | WB CG |
| 05-party-light-rays | party | soft beams across the scene | WB CG |
| 06-party-confetti | party | confetti squares, sparkle burst | WB CG SK |
| 07-pip-thanks-skip-talking | `pipThanks` | | WB CG SK |
| 08-yes-no-answers-fly-up | `answers` | "Yes No" orb words in the shaded sky | WB CG SH ✓ |
| 09-no-tapped-lit | `noLit` | "No" lit gold with a ring | WB CG SH |
| 10-yes-tapped-lit | `yes` | "Yes" lit gold | WB CG SK SH |
| 11-flying-off-together | `flyingOff` | they lift off up-right | WB CG |
| 12-fade-and-blur | `fading` | blur + dusk over everything incl. HUD | (blurred) |
| 13-fully-blurred-end | `done` | | (blurred) |
| 14-handover-clouds-first-frame | clouds t=0 | clouds level, sharp at once | WB OC CG |

### `clouds/`

| File | Moment | On screen | HUD |
|---|---|---|---|
| 01-arrive-fly-in-from-foreground-from-behind | `arrive` | Crystal huge, from behind, flying in; sea of pastel clouds; Pip entering right | WB OC CG |
| 02-intro-lines-castles-on-horizon | `intro` | both on the first cloud seen from behind; castles on the horizon | WB WT OC CG SK |
| 03-play-stick-shows-six-ways | `play` | stick shows six direction ticks | WB WT OC CG TP |
| 04-hop-diagonal-to-next-cloud | `row1` | she flies diagonally (banked frame) to the next cloud | WB WT OC TP |
| 05-landing-pip-waits-on-next-cloud | | Pip waiting on the next cloud | WB WT OC TP |
| 06-missed-cloud-dandelion-rescue | `rescued` | she hangs from a big dandelion seed | WB WT OC TP |
| 07-challenge-ready-ring-from-horizon | `ready` | a ring of light swells from the horizon; Pip beside her | WB OC |
| 08-sentence-rises-from-horizon-sky-darkens | `read` start | sky turns navy, letters rising | WB OC SH |
| 09-whole-sentence-letter-tapped | `letterLit` | "A Blue Flower And A Bug" | WB OC SH |
| 10-whole-sentence-word-swiped | `wordSwiped` | | WB OC SH |
| 11-three-clouds-drop-in-with-things | `cloudsDown` | ladybug + flowers on three clouds, sentence still up | WB OC SH TP |
| 12-wrong-cloud-dissipates | `wrongCloud` | | WB OC SH TP |
| 13-right-cloud-orb-delivers-to-corner-wings | `deliver` | close on the right cloud; Pip's wings in the foreground | WB OC SH |
| 14-hopping-on-castle-nearer | play | | WB WT OC TP |
| 15-challenge3-reading-a-bug-and-a-red-ship | challenge 3 | | WB OC SH |
| 16-castles-large-late-in-level | | castles large on the horizon | WB WT OC |
| 17-wings-full-drift-down | `gift` | full wings drifting down (big, translucent) | WB WT OC |
| 18-wings-given | `wings` | both wear the new wings | WB OC |
| 19-celebrate-rainbow-wings-badge | `celebrate` | badge now "Rainbow Wings" | WB OC TP |
| 20-fly-away-to-castles | `away` | | WB OC |
| 21-blur-and-whiteout | `whiteout` | scene blurred under a white veil; **HUD stays sharp** | WB OC CG |
| 22-all-white-level-over | `over` | white | WB OC CG |
| 30-mode-fillgaps-pieces-rush-in-from-horizon | fill-gaps `read` | "ur", "ir" orb pieces rushing in from the horizon, growing | WB WT OC SH |
| 31-mode-fillgaps-piece-tapped-gold-ring | `picked` | tapped piece turns gold inside a gold ellipse; wand stream | WB OC SH |
| 32-mode-fillgaps-piece-confirmed-turns-white | `collected` | confirmed piece becomes crisp white stroke letters and whooshes off | WB OC SH |
| 33-mode-fillgaps-letter-o-flying | | an "o" piece (a ring of orbs) | WB OC SH |
| 34-mode-fillgaps-sentence-with-gaps-and-tray | `sentenceUp` | "On A Stone A Turtle Twirls" with faint dotted outlines in the gaps; first gap underlined; the tray ("ur ir o") just above the middle | WB OC SH |
| 35-mode-fillgaps-wrong-piece-dragged | `wrongPiece` | "ur" dragged onto the "O" gap | WB OC SH |
| 36-mode-fillgaps-gap-filled | `gapFilled` | | WB OC SH |
| 37-mode-fillgaps-sentence-whole-read-it | `sentenceFilled` | whole, a glint runs along it | WB OC SH |
| 38-mode-fillgaps-sentence-cheers | `sentenceWhole` | gold rings, letters hop | WB OC SH |
| 40-mode-pickword-sentence-missing-word-three-chips | pick-word | "Ice Cream Is ___ Yummy"; three dark word chips (Soooo, Stop, Dogs) in plain rounded type | WB OC SH |
| 41-mode-pickword-wrong-word-dragged | `wrongPiece` | "Stop" dragged into the slot | WB OC SH |
| 42-mode-pickword-right-word-dragged | | "Soooo" dragged | WB OC SH |
| 43-mode-pickword-word-in-place | `sentenceWhole` | the word joins the sentence as orb letters | WB OC SH |
| 44-mode-pickword-cheer-burst | | burst over the word | WB OC SH TP |

### `castle/`

| File | Moment | On screen | HUD |
|---|---|---|---|
| 01-opens-in-white | t=0 | white | WB CG |
| 02-fading-in-crystal-at-right-edge | fade-in | tower + balcony left, countryside, cloud bank; Crystal at the right edge | WB CG TP |
| 03-clear-balcony-twinkle-standing | `castleClear` | Twinkle (yellow) on the balcony | WB CG TP |
| 04-meet-pip-calls-twinkle-flies-up | `meet` | Pip beside Crystal at right | WB CG SK TP |
| 05-talk-in-the-air-skip-talking | `talk` | Twinkle in the air | WB CG SK TP |
| 06-talk-twinkle-hover-loop | talk | | WB CG SK TP |
| 07-land-all-three-fly-down | `land` | | WB CG |
| 08-landed-on-balcony | `landed` | three on the balcony | WB CG SK |
| 09-twinkle-tells-about-dragons | balcony talk | | WB CG SK |
| 10-dragon-flies-in-far-small | `dragon` | red dragon small, top right | WB CG SK |
| 11-dragon-hovers-big | `dragonHovers` | big red dragon over the countryside | WB CG SK |
| 12-dragon-roars-throat-glow | `roar` | | WB CG SK |
| 13-charge-fly-at-dragon | `charge` | | WB CG |
| 14-blur-fade-to-white | `fading` | blur + white veil, HUD sharp | WB CG |
| 15-all-white-end | `end` | | WB CG |
| 16-handover-dragon-fights-first-seconds | dragons t≈3 | | WB OC CG TP |

### `dragons/`

| File | Moment | On screen | HUD |
|---|---|---|---|
| 01-opening-standoff-red-dragon | `standoff` | red dragon right; Twinkle upper-left, Crystal, Pip lower-left on a dandypuff; snowy peaks, patchwork lands, cloud bank | WB OC CG TP |
| 02-dragon-breathes-in-aim-line | `firstBreath` | breathing in at Crystal | WB OC TP |
| 03-dragon-windup-throat-glow | windup | throat glowing, belly lit | WB OC TP |
| 04-friend-turn-twinkle-throws-star | `friendTurn` | Twinkle flying in, star throw | WB OC TP |
| 05-her-turn-begins | `herTurn` | | WB OC TP |
| 06-her-turn-star-over-head-in-reach | her turn | gold star over her head, ring round her, close to the dragon | WB OC TP |
| 07-zap-burst-inside-dragon | zap | huge rainbow starburst over the dragon | WB OC TP |
| 08-third-zap-knocked-out | `knockedOut1` | | WB OC TP |
| 09-dragon-reels-dazed | defeat | knock-out frames, green ring/sparks | WB OC TP |
| 10-gem-shower-potion-top | `gems1` | hearts, faceted gems, stars everywhere; potion at top | WB OC TP |
| 11-flying-on-catching-gems | gems | | WB OC TP |
| 12-potion-full-sinks-bottom-middle | `potion` | purple potion bottom middle | WB OC TP |
| 13-potion-cork-pops-reading-starts | `reading1` | | WB OC |
| 14-reading-letters-fly-from-potion | read | sky shaded, "er" piece flying | WB OC SH |
| 15-sentence-filled-things-float-in | `choosing1` | "A Girl Runs To Her Big Sister"; things arriving | WB OC SH |
| 16-three-things-on-dandypuffs-choose | choose | three things on dandypuffs | WB OC TP |
| 17-right-thing-new-wand-hearts | `newWand1` | hearts | WB OC TP |
| 18-next-dragon-passes-in-distance | `approach` | tiny green dragon crossing | WB OC TP |
| 19-green-dragon-flies-in | | green dragon from the right | WB OC TP |
| 20-fire-breath | breath | long orange flame across the sky | WB OC TP |
| 21-dragon3-blue-her-turn | | blue dragon | WB OC TP |
| 22-dragon4-purple-her-turn | | purple dragon | WB OC TP |
| 23-dragon5-orange-twinkle-throws | | orange-gold dragon (green belly from the hue shift) | WB OC TP |
| 24-dragon6-teal | | teal dragon | WB OC TP |
| 25-after-sixth-wand-relief-boss-begins | `boss-relief` | | WB OC SK TP |

### `dragonBoss/`

| File | Moment | On screen | HUD |
|---|---|---|---|
| 01-relief-friends-cheer | `relief` | bright day sky, everyone cheering | WB OC SK TP |
| 02-hush-sky-starts-to-darken | `hush`/`spotted` | dusk falling over the sky and land | WB OC SK TP |
| 03-dragon-passes-far-behind-cloud-bank | `plea` | small purple dragon far off | WB OC SK TP |
| 04-arrival-final-dragon | `arrival` | sky fully dark; nothing in view yet / arriving | WB OC SK |
| 05-taunt | `taunt` | big purple dragon, white mane, mouth open | WB OC SK TP |
| 06-spell-begins-word-in-hud | `spell1` | orb (pink-violet swirl) in the sky tied to her wand by a thread | WB SW |
| 07-drawing-a-letter-glitter-trail | drawing | glitter loop where the finger went, crackle from wand | WB SW |
| 08-letter-accepted-orb-grows | | the drawing flying into the orb | WB SW SK |
| 09-charge | `charge` | orb pulsing with lightning | WB OC SK |
| 10-storm | `storm` | rings of runes, lightning across | WB OC SK |
| 11-storm-peak-rings-of-runes | storm peak | screen washed with light, huge rune rings | WB OC |
| 12-explosion-white-flash | explosion | white over everything | WB OC CG |
| 13-blast-bursts-over-dragon | `blast` | dragon as a white silhouette under bursts | WB OC |
| 14-ouch-beaten-frame | `ouch` | beaten frame (eyes shut, slumped) | WB OC SK |
| 15-seventh-spell-orb-full-of-runes | spell 7 storm | bigger orb, more runes and arcs | WB OC |
| 16-finale-rhonoa-rises-far-off | `rising` | Rhonoa small, upper middle | WB OC |
| 17-finale-rhonoa-swoops-in | `swoop` | | WB OC SK |
| 18-finale-rally | `rally` | | WB OC SK |
| 19-finale-on-three-three-stars | `onThree` | three grey stars at the top | WB OC SK |
| 20-finale-count-one-runes-close-in | `count` | first star gold, ring of runes closing on the dragon | WB OC SK |
| 21-finale-strike-beams-on-shield | `push` | beams (incl. rainbow) on a ringed shield | WB OC SK |
| 22-finale-miss-pink-x | `miss` | big pink ✗, grey puffs, friends knocked back | WB OC |
| 23-finale-triumph-shield-breaks | `triumph` | shard of shield, white burst, rainbow ray, rune rings | WB OC |
| 24-finale-triumph-beaten | triumph | sky clearing to day | WB OC |
| 25-finale-rhonoa-kicks | `kick` | white beaten dragon, Rhonoa behind | WB OC |
| 26-finale-kick-burst-dragon-flung | `flung` | gold starburst at her hooves, dragon a pale shape | WB OC |
| 27-finale-huddle-ring | `huddle` | four round the middle | WB OC |
| 28-finale-celebrate-light-sigil-confetti | `celebrate` | jewelled rainbow sigil ring, light, confetti, rays | WB OC |
| 29-finale-fade-to-white | `fade` | | WB OC |
| 30-end-all-white | `done` | | WB OC CG |

### `hud/`

| File | What |
|---|---|
| 01-loading-card | Flat bright blue (≈ `#1E92FA`) with a centred dark-violet rounded card: violet spinner + "Loading…" (bold rounded, white) — the first ~1 s after launch while the level loads. The thin bar at the right edge is the system home indicator, not the game. |
| 02-grownups-panel-top | Grown-ups panel open (360 pt wide card, top-right, replaces the pill): Go to a level (picker), "Reading now: …", Reading challenges buttons (Reading Challenge Phrases, Select phonics sounds), Difficulty from/to steppers, reading-mode segmented control (Whole sentence / Fill the gaps / Pick the word), Gap outlines switch. |
| 03-grownups-panel-go-to-a-level-menu | The level picker menu: Level 1: The meadow, Level 2: The tall tree, Level 2: Pip gets his wings, Level 3: Across the clouds, Level 4: Twinkle's castle, Level 4: The dragon fights, Level 4: The final dragon. |
| 04-grownups-panel-scrolled-middle | Your "ok" explanation, Sounding out (Every letter / Sounds together), Skip the reading. |
| 05-grownups-panel-scrolled-bottom | Companion app address field, Off status, Sound / Music / Stats switches. |
| 06-controls-help-panel | "Earn your wings · reading game" help card: each control's icon and meaning, then the meadow's instructions. |
| 07-stats-overlay | Monospaced stats card under the top-right pills (fps, cpu, gpu, quads, draws, parts, scale, size, state, x, h). |
| 08-phrase-pool-panel | "Reading Challenge Phrases" window over a dimmed game: Phrase / Weight / Difficulty / Use columns, Reset all, ✕. |
| 09-phonics-sounds-panel | "Select phonics sounds": Vowels, Consonants, Letter teams chip grids, All / None, ✕. |
| 10-pictures-gallery-page1, 11-…page2 | `-picturesPage` debug gallery: every phrase's painted thing drawn big over the game. |
| 12-speech-caption-boss-line | Speech caption: "Pip" (gold, small) over the line in white, a 620-pt-max dark rounded card at the bottom centre. Also a clean view of the dragons HUD (badge, orb counter, ✓, pills, skip talking) and the five-button pad with the Wings button. |
| 13-touchpad-stick-held-running | Stick held: the base ring follows the thumb, knob deflected right; she runs. |
| detail-*-fullres.png | Full-resolution crops: orb letters with a lit letter, top HUD bar, touch-pad buttons, stick at rest / held / six-way (clouds), fill-gaps outlines + tray, a picked flying piece, pick-word chips, wing badge + orb counter + wing trophy, spell word with ✓ ✗, stats overlay. |
