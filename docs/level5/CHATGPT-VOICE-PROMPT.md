# Fairy Wings — Level 5 ("The Castle Gardens") Voice-Over Generation Prompt

> **How to use this file:** Copy everything below the horizontal rule (`---`) and paste it directly into ChatGPT (with audio/voice synthesis and file export enabled). When ChatGPT finishes generating the MP3s, place them in `incoming/level5-voice/` in this repository so they can be auditioned, measured for duration, and promoted into `assets-src/voice/`.

---

You are the voice director and audio producer for **Fairy Wings**, a joyful children's fantasy reading adventure game. Please generate all **21 voice-over audio files** for **Level 5: "The Castle Gardens"** and save every file into the temporary holding folder:

`incoming/level5-voice/`

Deliver **21 individual MP3 files** using the exact lowercase hyphenated filenames listed in the script table below. Do **not** combine lines into a single file, add numeric prefixes, or alter filenames.

---

## 1. Technical Audio Specification (Required — Matches Fairy Wings Pipeline)

Every single MP3 file MUST meet these exact technical requirements (matching `assets-src/voice/README.md` and `docs/ASSETS.md`):

- **Codec & Container:** MP3 (`.mp3`), **128 kbps CBR** (constant bitrate).
- **Sample Rate:** **44.1 kHz (`44100 Hz`)** — **mandatory across all 21 files**.
- **Channels:** **Mono (1 channel)** — **mandatory across all 21 files**.
  - *Why this is critical:* The Fairy Wings audio engine routes every voice line through a single voice node initialized to the first line's audio format, and voice MP3s ship unchanged (no re-encode). All 21 files must match **mono, 44.1 kHz, 128 kbps CBR** identically.
- **Audio Cleanliness:** Pure, crisp studio voice recording only. **Zero** background music, **zero** room echo/reverb, **zero** sound effects (no fairy chimes, footsteps, or crunch noises — the game triggers SFX separately).
- **Loudness & Dynamics:** Consistent conversational loudness normalized to approximately **−16 LUFS** (integrated, true peak ≤ **−1.5 dBTP**) so all four characters sit evenly in the mix without clipping or sudden jumps.
- **Trimming:** Tightly trim leading and trailing silence, leaving a clean **~0.08 s (80 ms)** of silent padding before the first consonant and after the final decay so no onset or word tail is ever clipped.
- **Metadata:** Strip unnecessary ID3/comment metadata (`-map_metadata -1`) if post-processing with `ffmpeg`.
- **Naming Convention:** Exact lowercase hyphenated `<speaker>-<slug>.mp3` filenames as listed below.

*(If you synthesize raw WAV audio first and convert with `ffmpeg`, this exact command guarantees pipeline compliance for every file:)*
```bash
ffmpeg -y -i input.wav -ac 1 -ar 44100 -c:a libmp3lame -b:a 128k -map_metadata -1 output.mp3
```

---

## 2. Character Voice Casting Guide (Consistent with Levels 1–4)

Maintain distinct, immediately recognizable character voices across all 21 lines, staying 100% consistent with each character's personality from Levels 1–4:

| Speaker | Character Role & Age Feel | Vocal Character & Delivery Style |
|---|---|---|
| **Crystal** | Young hero fairy (~7–8 yrs, girl) | Warm, bright, courageous, enthusiastic, friendly, and clear. Earnest childlike wonder with confident, kindhearted energy. |
| **Twinkle** | Royal castle fairy friend (~9–10 yrs, girl) | Gentle, airy, gracious, warm, melodic, and welcoming. Slightly older-sister poise with a sparkling fairytale lilt. |
| **Pip** | Loyal elf friend (~8 yrs, boy) | Energetic, playful, upbeat, encouraging, with lively comedic timing and cheerful bounce. |
| **Rhonoa** | Child unicorn (~8–9 yrs, girl) | Spirited, bubbly, slightly cheeky, super expressive — and *hilariously* excited about crunchy carrots! |
| **Everyone** | Full party group cheer (4 voices) | Crystal, Twinkle, Pip, and Rhonoa all cheering `"Hooray!"` joyfully in tight unison (bright celebratory group shout, not messy or delayed). |

### Pronunciation Guide (Critical!)
- **Rhonoa** — Pronounce **"roh-NOH-uh"** (three syllables, stress on the middle syllable *NOH*, rhyming with *"oh-NO-uh"*). Must stay consistent with Level 4's existing recordings (`twinkle-boss-my-friend-rhonoa.mp3`, `twinkle-boss-knew-rhonoa-would-come.mp3`).
- **Crystal** — **"KRIS-tul"**
- **Twinkle** — **"TWING-kul"**
- **Pip** — **"pip"**
- **Fairyland** — **"FAIR-ee-land"**
- Read every script line **word-for-word** (no ad-libbing, no dropped contractions, no extra filler words). Keep pacing clear and friendly for a 7-year-old player.

---

## 3. Complete Script & Acting Direction (All 21 Voice Lines)

### Act 1 — Opening Cutscene (Returning to the Castle Gardens)

| # | Exact Save Path | Speaker | Exact Script (Verbatim) | Acting Direction |
|---|---|---|---|---|
| 1 | `incoming/level5-voice/twinkle-garden-peaceful.mp3` | **Twinkle** | `"Whew! We made it back to the castle gardens. Look how peaceful it is now!"` | Soft relieved exhale on *"Whew!"*, then warm, melodic wonder as she looks out over the sunlit royal garden. |
| 2 | `incoming/level5-voice/pip-garden-dragon-moon.mp3` | **Pip** | `"That dragon is probably still flying all the way to the moon!"` | Playful, cheeky grin in the voice; upbeat comedic punch on *"all the way to the moon!"* |
| 3 | `incoming/level5-voice/rhonoa-garden-hungry-carrots.mp3` | **Rhonoa** | `"That battle with the boss dragon sure made me really hungry for carrots!"` | Spirited and dramatic on *"battle with the boss dragon"*, pivoting into adorable eager craving on *"really hungry for carrots!"* |
| 4 | `incoming/level5-voice/crystal-garden-got-you.mp3` | **Crystal** | `"I got you, Rhonoa! Let's go find them for you!"` | Warm, confident, loyal best-friend enthusiasm; clear *"roh-NOH-uh"* pronunciation; bright eager smile on *"Let's go find them for you!"* |
| 5 | `incoming/level5-voice/twinkle-garden-magic-carrots.mp3` | **Twinkle** | `"My royal garden is full of magic carrots! Some hide in the flowerbeds, and some even float up by the castle windows!"` | Gracious, sparkling fairytale excitement; gentle delighted lift on *"even float up by the castle windows!"* |
| 6 | `incoming/level5-voice/pip-garden-read-words.mp3` | **Pip** | `"Walk, hop, or fly up to a glowing carrot patch and read the magic words to make them pop right out!"` | Crisp, encouraging tutorial energy; lively rhythm on *"Walk, hop, or fly"* and fun bouncy emphasis on *"pop right out!"* |
| 7 | `incoming/level5-voice/rhonoa-garden-crunchier.mp3` | **Rhonoa** | `"The crunchier the better! Find as many as you can—I'll wait right here and save room!"` | Cheeky, delighted eagerness; playful smile and tiny happy chuckle feel on *"I'll wait right here and save room!"* |

### Act 2 — Mid-Garden Exploration & Harvest Banter

| # | Exact Save Path | Speaker | Exact Script (Verbatim) | Acting Direction |
|---|---|---|---|---|
| 8 | `incoming/level5-voice/pip-garden-first-carrot.mp3` | **Pip** | `"Whoa, look at those carrots sparkle! Keep going, Crystal!"` | Bright amazed *"Whoa!"*, energized cheerleader encouragement for Crystal. |
| 9 | `incoming/level5-voice/rhonoa-garden-smell-them.mp3` | **Rhonoa** | `"Ooh, I can smell them from here!"` | Excited, bubbly anticipation calling cheerfully from the garden lawn; expressive *"Ooh!"* |
| 10 | `incoming/level5-voice/twinkle-garden-pink-rooftops.mp3` | **Twinkle** | `"Look up by the pink rooftops! The magic garden beds float right in the air!"` | Airy, amazed guiding tone pointing skyward; gentle wonder on *"float right in the air!"* |
| 11 | `incoming/level5-voice/crystal-garden-flying-fun.mp3` | **Crystal** | `"Flying up here is so much fun! Let's see what else is hiding!"` | Pure joyful exhilaration soaring through the sunlit air; curious upbeat bounce on the second sentence. |
| 12 | `incoming/level5-voice/pip-garden-basket-heavy.mp3` | **Pip** | `"Whoa, that basket is getting heavy! Rhonoa is going to love this!"` | Impressed, playful comedic awe; clear *"roh-NOH-uh"* pronunciation; warm excitement on *"going to love this!"* |
| 13 | `incoming/level5-voice/twinkle-garden-bring-back.mp3` | **Twinkle** | `"You can bring them back to Rhonoa anytime—or see if there are any more hidden up high!"` | Warm, reassuring, unhurried guidance; clear *"roh-NOH-uh"*; inviting curious lilt on *"hidden up high!"* |
| 14 | `incoming/level5-voice/crystal-garden-golden-carrot.mp3` | **Crystal** | `"Ooh, a giant golden carrot! Rhonoa is going to flip!"` | Delighted gasp-smile on *"Ooh!"*, starry-eyed awe on *"giant golden carrot!"*, playful giggle-energy on *"Rhonoa (roh-NOH-uh) is going to flip!"* |
| 15 | `incoming/level5-voice/pip-garden-found-all.mp3` | **Pip** | `"You found every single one! You're the best carrot hunter in Fairyland!"` | Triumphant, bursting-with-pride celebration; fun enthusiastic punch on *"best carrot hunter in Fairyland!"* |

### Act 3 — Finale Celebration (The Unicorn Rainbow Thank-You Show)

| # | Exact Save Path | Speaker | Exact Script (Verbatim) | Acting Direction |
|---|---|---|---|---|
| 16 | `incoming/level5-voice/crystal-garden-brought-basket.mp3` | **Crystal** | `"Look, Rhonoa! I brought you a whole basket of crunchy carrots!"` | Proud, beaming generosity presenting the overflowing picnic basket; clear *"roh-NOH-uh"*. |
| 17 | `incoming/level5-voice/rhonoa-garden-so-delicious.mp3` | **Rhonoa** | `"Whoa! They look so delicious! Thank you, Crystal!"` | Overjoyed, sparkling excitement on *"Whoa! They look so delicious!"*, then heartfelt sweet gratitude on *"Thank you, Crystal!"* |
| 18 | `incoming/level5-voice/rhonoa-garden-magic-full.mp3` | **Rhonoa** | `"Mmm! My tummy is full and my magic is back to a hundred percent! You're the best friend a unicorn could ask for!"` | Cozy contented *"Mmm!"*, energized joyful sparkle on *"magic is back to a hundred percent!"*, then warm, genuine best-friend affection on the final sentence. |
| 19 | `incoming/level5-voice/twinkle-garden-best-team.mp3` | **Twinkle** | `"We make the very best team."` | Gentle, heartfelt, smiling warmth — a tender storybook wrap-up line. |
| 20 | `incoming/level5-voice/pip-garden-what-a-day.mp3` | **Pip** | `"Dragons defeated, tummy full… what a day!"` | Cheerful, satisfied grin; slight happy beat on the ellipsis before a bright, breezy *"what a day!"* |
| 21 | `incoming/level5-voice/everyone-garden-hooray.mp3` | **Everyone** | `"Hooray!"` | All four young voices (Crystal, Twinkle, Pip, Rhonoa) cheering `"Hooray!"` together in tight, joyous, celebratory unison (~0.8–1.2 s total). |

---

## 4. Final Manifest & Verification Checklist

Before confirming completion, verify that all **21 MP3 files** exist inside `incoming/level5-voice/`, match **Mono, 44.1 kHz, 128 kbps CBR**, are loudness-normalized (~−16 LUFS) with ~0.08 s trimmed silence, contain zero music/SFX, and use **"roh-NOH-uh"** for every occurrence of *Rhonoa*:

- [ ] `incoming/level5-voice/twinkle-garden-peaceful.mp3`
- [ ] `incoming/level5-voice/pip-garden-dragon-moon.mp3`
- [ ] `incoming/level5-voice/rhonoa-garden-hungry-carrots.mp3`
- [ ] `incoming/level5-voice/crystal-garden-got-you.mp3`
- [ ] `incoming/level5-voice/twinkle-garden-magic-carrots.mp3`
- [ ] `incoming/level5-voice/pip-garden-read-words.mp3`
- [ ] `incoming/level5-voice/rhonoa-garden-crunchier.mp3`
- [ ] `incoming/level5-voice/pip-garden-first-carrot.mp3`
- [ ] `incoming/level5-voice/rhonoa-garden-smell-them.mp3`
- [ ] `incoming/level5-voice/twinkle-garden-pink-rooftops.mp3`
- [ ] `incoming/level5-voice/crystal-garden-flying-fun.mp3`
- [ ] `incoming/level5-voice/pip-garden-basket-heavy.mp3`
- [ ] `incoming/level5-voice/twinkle-garden-bring-back.mp3`
- [ ] `incoming/level5-voice/crystal-garden-golden-carrot.mp3`
- [ ] `incoming/level5-voice/pip-garden-found-all.mp3`
- [ ] `incoming/level5-voice/crystal-garden-brought-basket.mp3`
- [ ] `incoming/level5-voice/rhonoa-garden-so-delicious.mp3`
- [ ] `incoming/level5-voice/rhonoa-garden-magic-full.mp3`
- [ ] `incoming/level5-voice/twinkle-garden-best-team.mp3`
- [ ] `incoming/level5-voice/pip-garden-what-a-day.mp3`
- [ ] `incoming/level5-voice/everyone-garden-hooray.mp3`
