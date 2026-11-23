# Audio (`src/engine/audio/`)

Web Audio ports of `FairyWings/Engine/Audio/`: one `AudioContext`, three gain buses, sound
effects decoded once, streamed music, a voice queue. Same behaviour and numbers as iOS (the Swift
is the spec); what differs and why is at the end.

```ts
import * as AudioMixer from '../../engine/audio/audioMixer'
import * as SoundBank from '../../engine/audio/soundBank'
import * as MusicPlayer from '../../engine/audio/musicPlayer'
import * as VoiceQueue from '../../engine/audio/voiceQueue'
```

Everything is fire-and-forget and silent when audio is unavailable or not yet unlocked: no
function throws, no promise rejects.

## Boot, the unlock rule, and the frame

Browsers start audio only inside a user gesture, and **iPadOS lets an `<audio>` element play
without a gesture only if that same element was played once inside one**. So:

1. At load (before any tap): `Bundle.init()`, then
   ```ts
   const mixer = AudioMixer.create()                       // the context starts suspended
   const music = MusicPlayer.create(mixer)                 // routes its two <audio> elements now
   const voice = VoiceQueue.create(mixer, music)
   const bank = SoundBank.create(mixer, specs)             // specs: Map<SoundName, SoundSpec>
   await Promise.all([SoundBank.load(bank), MusicPlayer.load(music), VoiceQueue.preload(voice, lines)])
   ```
   Decoding works on a suspended context, so all of this can run before the tap.
2. **Inside the first tap's handler, synchronously** (no `await` before these):
   ```ts
   AudioMixer.start(mixer)   // resumes the context, blesses both music elements
   MusicPlayer.start(music)  // starts the first track inside the gesture
   ```
   The `MusicPlayer` must exist before this call, or its elements miss the blessing.
3. Every displayed frame (PlayScene's `frameEnded`, in this order, as on iOS):
   ```ts
   MusicPlayer.play(music, story.musicSet ?? level.musicSet)   // cheap when unchanged
   MusicPlayer.setHushed(music, story.musicHushed)
   MusicPlayer.update(music, frameDt)                          // frameDt capped at 0.25 s
   VoiceQueue.update(voice, frameDt, stepNow)                  // the sim clock say() was given
   ```
   None of these allocate.

After the first tap the mixer looks after itself: it listens for `visibilitychange` and for taps
(`pointerup`, `touchend`, `click`, `keydown`) on its own.

## `audioMixer.ts` — `AudioMixer`

| Export | What it does |
|---|---|
| `create(context = makeContext())` | Makes the sfx (1), music (0.35) and voice (1) buses into the destination, reads the two remembered switches, starts listening to the page. `null` context: silent. |
| `makeContext()` | The browser's `AudioContext` (`latencyHint: 'interactive'`), or null without Web Audio. |
| `start(mixer)` | Call inside a gesture. Asks for the `ambient` audio session, blesses every idle routed element with a silent clip, replays wanted elements, resumes the context. Safe to repeat. |
| `pause(mixer)` | Pauses the routed elements where they are and suspends the context (the page hid). |
| `setHidden(mixer, hidden)` | What the `visibilitychange` listener calls: hiding pauses if audio was on; showing resumes. |
| `gesture(mixer)` | What the tap listeners call: if audio is wanted, `start` again (recovers a refused or suspended context, retries refused elements). |
| `setMuted(mixer, on)` | "Sound off": sfx bus to 0 (music fades itself, voice never muted). Remembered as `fairywings.muted`. |
| `setMusicOff(mixer, on)` | "Music off". Remembered as `fairywings.musicOff`. |
| `musicAudible(mixer)` | `!isMuted && !isMusicOff`. |
| `routeElement(mixer, element, destination)` | Routes an `<audio>` element through a `MediaElementAudioSourceNode` into a gain node; the mixer then owns its play policy. |
| `playElement(mixer, element)` | Plays a routed element; a refused `play()` is retried on the next tap or resume, never thrown. |
| `pauseElement(mixer, element)` | Pauses a routed element and stops wanting it played. |
| `isBlessing(element)` | True while an element holds the silent blessing clip (its events mean nothing). |
| `rampTo(mixer, param, value)` | Sets a per-frame level, smoothed with `setTargetAtTime(value, now, Tuning.smoothing)`. |
| `jumpTo(mixer, param, value)` | Sets a level at once, cancelling smoothing (a deck about to start). |
| `decode(mixer, url)` | Downloads and decodes a whole file to an `AudioBuffer`; null on any failure. |
| `Tuning` | `sfxLevel 1`, `musicLevel 0.35`, `voiceLevel 1`, the two Prefs keys, `smoothing 0.01` s. |
| Fields | `context`, `sfx`, `music`, `voice`, `isMuted`, `isMusicOff`, `isRunning`, `onStart`. |
| Types | `Context`, `Gain`, `Param`, `Node`, `Buffer`, `BufferSource`, `MediaElement`: the slice of Web Audio and `HTMLMediaElement` used (the browser's objects satisfy them; tests pass fakes). |

`isRunning` follows the context's state; `onStart` runs on every transition into `running` (first
tap, after a suspension or an interruption).

Recovery: hidden → paused; shown → resumed. Safari's `interrupted` state (a call, Siri) makes
`isRunning` false; when the context comes back `suspended` the mixer resumes it, and failing
that the next tap does. On every return to `running` it replays the music elements it wants
playing (iPadOS pauses media in an interruption and doesn't always resume it).

## `soundBank.ts` — `SoundBank<Name extends string>`

Sound names are **strings, the manifest keys** (the Swift `SoundName` raw values: `'jump'`,
`'landStep'`, `'throw'`), so the game's `SoundName` is a string-literal union.

| Export | What it does |
|---|---|
| `soundSpec(takes, volume = 1, pitchJitter = 0, volumeJitter = 0, maxVoices = 2)` | One spec 12.2 row (`takes` are file names, `'land-1.wav'`). |
| `create(mixer, sounds: Map<Name, SoundSpec>, subdirectory = 'sounds', seed = 99)` | The bank; silent until loaded. |
| `load(bank)` | Downloads and decodes every take once, in parallel; missing takes skipped with a log line. |
| `manifest(file = 'sounds', subdirectory = 'sounds')` | Reads `sounds/sounds.json` → `Map<name, takes>`; empty when missing. |
| `play(bank, name, volume = 1, rate = 1)` | Random take, never the same twice running; gain = base × volume × (1 − U × volumeJitter); rate = max(0.25, rate × (1 + U(±1) × pitchJitter)); dropped when `maxVoices` of it play or audio isn't running. A one-shot `AudioBufferSourceNode` → gain → sfx bus. |
| `Tuning` | `voices 16` (sounds at once; a 17th takes the oldest one's place), `minRate 0.25`. |

The RNG calls are in the Swift's order, so a seed picks the same takes and jitter as on iOS.

## `musicPlayer.ts` — `MusicPlayer`

| Export | What it does |
|---|---|
| `create(mixer, manifest = 'tracks', subdirectory = 'music', seed = 0x5eed, element = makeElement)` | Two decks, each an `<audio>` element → its own gain → music bus. Make it before the first tap. |
| `makeElement()` | The browser's `<audio>` element with `preload = 'auto'`. |
| `load(player)` | Reads `music/tracks.json` (`{ tracks: [{ file, title, author, seconds, set? }] }`). |
| `start(player)` | Starts the music if it's on. Call in the first tap. Safe to repeat. |
| `play(player, set)` | Plays `set`'s tracks from now on (null: the everyday playlist), crossfading at once when it changes; a set with no playable tracks plays the everyday ones. Call every frame. |
| `setDucked(player, on)` | Duck to 40 % (0.3 s down, 0.8 s up). `VoiceQueue` does it. |
| `setHushed(player, on)` | Hush to 10 % (1.5 s down, 1.5 s up). Call every frame. |
| `update(player, dt)` | Every frame: mute fade, ducking, hush, 2 s linear crossfades, next track 2 s before the end. |
| `currentTrack(player)` | The playing track's index in `tracks`, or null. |
| `isOn(player)` / `setOn(player, on)` | = `!mixer.isMusicOff` (remembered). |
| `Tuning` | `crossfade 2`, `muteFade 0.25`, `duckLevel 0.4`, `duckDown 0.3`, `duckUp 0.8`, `hushLevel 0.1`, `hushDown 1.5`, `hushUp 1.5`. |
| Fields | `tracks`, `set`, plus the deck state the Swift keeps private. |

Streaming: a track is never decoded whole (minutes of 32-bit stereo would cost tens of MB). The
two elements are made once and reused for every track by changing `src`; levels go through gain
nodes only (`HTMLMediaElement.volume` is read-only on iOS). A deck's length is the manifest's
`seconds` until the element reports its `duration`; `ended` ends a deck; `error` drops the track
from the bag for good; a track not in the asset index is dropped when drawn. Sound off / music
off fades over 0.25 s, then pauses the element; turning it back on resumes the same element where
it was (or starts the new set's track if the set changed meanwhile).

## `voiceQueue.ts` — `VoiceQueue`

| Export | What it does |
|---|---|
| `create(mixer, music = null, subdirectory = 'voice')` | The queue; ducks `music` while talking. |
| `preload(voice, names)` | Downloads and decodes lines (file names without extension), in parallel, once each. |
| `release(voice, names)` | Forgets decoded lines (call when a level ends; a line playing finishes). |
| `say(voice, name, now)` | Queues a line after those waiting; dropped if it waits > 30 s or the queue holds 16. A line not preloaded starts loading and plays once decoded. |
| `skip(voice)` | Fades the current line over 0.06 s and drops the queue. |
| `update(voice, dt, now)` | Every frame: starts, ends and fades lines. |
| `Tuning` | `staleAfter 30`, `cutFade 0.06`, `queueCapacity 16`, `stopDelay` (5 × smoothing). |
| Fields | `isTalking`, `currentLine`, `music`. |

**Preload per level.** iOS decodes every line at launch; a decoded line is the whole clip as
32-bit samples at the context rate (≈ 0.2 MB a second mono at 48 kHz; the game's ~45 lines are
≈ 35 MB). Preload a level's lines with the level and `release` them after.

## Formats

Files are found by stem through `Bundle.audioUrl` (`sounds/land-1`, `music/dragon-fight`,
`voice/elf-hello-crystal`), whichever container the asset pipeline made (`.m4a` preferred, then
`.ogg`, `.opus`, `.mp3`, `.flac`, `.wav`). Safari decodes and streams AAC (`.m4a`), MP3 and WAV;
the pipeline must not emit only Ogg/Opus. MP3 adds ≈ 25 ms of encoder delay at the start of a
decoded clip.

## What differs from iOS, and why

- **No worker queue, no warm-up.** `AudioMixer.worker`/`perform`/`AudioRef`, `SoundBank.warmUp`,
  `VoiceQueue.warmUp`: they exist because AVAudioEngine node calls take the engine's lock and block
  for milliseconds. Web Audio calls only post to the audio thread and never block. `onStart` stays.
- **Async loading.** The Swift inits decode synchronously; here `create` is synchronous and
  `SoundBank.load`, `MusicPlayer.load`, `VoiceQueue.preload` are async. Until loaded, plays are
  silent (the Swift's "a sound with no takes stays silent").
- **Setters for the switches.** Swift `didSet` properties become `setMuted` / `setMusicOff` /
  `MusicPlayer.setOn`; read the fields (`mixer.isMuted`) directly.
- **One-shot sources.** Each sound is a fresh `AudioBufferSourceNode` + `GainNode` (the Swift
  reuses 16 player nodes). The 16-voice limit and the oldest-voice stealing are kept with a
  16-slot table. `playbackRate` = varispeed (pitch and speed together, as on iOS). No same-format
  check: `decodeAudioData` resamples every take to the context's rate.
- **The sound bank's clock is `context.currentTime`**, not wall time: it stands still while the
  context is suspended, as the sounds do (on iOS a sound paused by backgrounding counts as ended).
- **Music time counts only while the element plays.** The Swift adds `dt` from the moment a track
  is scheduled; a streamed element can wait on the network (start-up, buffering, a refused
  `play()`), which a file read from the iPad's disk never does. Counting through a stall would
  start the crossfade early and cut the track's end off.
- **`ended` ends a deck** (the Swift relies on its count alone); it is the same path as the
  Swift's `trackFailed`.
- **Smoothed levels.** The per-frame fades (deck levels, the voice cut-off) keep the Swift's
  per-frame structure and numbers, but are applied with `setTargetAtTime(value, now, 0.01)`, not
  `gain.value =`: Web Audio applies a value as a step at the next 128-sample block, so a 0.06 s
  fade at 60 fps is four 25 % steps (clicks); AVAudioEngine's mixer de-zippers volume changes.
  `setTargetAtTime` starts from the param's current value (unlike `linearRampToValueAtTime`,
  which ramps from the previous event's time and can jump). The audible level lags the logical
  one by ~10–25 ms; a cut voice line's source is stopped `stopDelay` (0.05 s) after its fade
  reaches zero, when the smoothed gain is ≈ 0.
- **Media-element policy lives in the mixer** (`routeElement`, `playElement`, blessing): iPadOS
  rules with no iOS counterpart. `pause` must pause the elements itself: suspending a context
  does not stop an element, which would play on unheard (and show on the lock screen).
- **Audio session.** `start` sets `navigator.audioSession.type = 'ambient'` where Safari has it
  (iPadOS 17+): the Swift's `.ambient` category (mixes with other apps' audio, obeys the silent
  switch).
- **Voice lines not preloaded** load on `say` and the queue waits for them (the Swift decodes
  synchronously inside `say`). `release` is new (per-level memory).
