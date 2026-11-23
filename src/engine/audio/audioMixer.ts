// Port of FairyWings/Engine/Audio/AudioMixer.swift

import * as Prefs from '../core/prefs'

/**
 * The game's sound system root (spec 12.1): one `AudioContext` with three gain buses into the
 * destination — **sfx**, **music** and **voice** — plus the "sound off" and "music off" switches,
 * remembered across launches. The voice bus is never muted: the child follows the game by the
 * elf's voice.
 *
 * Make one at boot and hand it to `SoundBank`, `MusicPlayer` and `VoiceQueue`. If Web Audio isn't
 * available the mixer simply stays silent.
 *
 * Browsers only let audio start inside a user gesture: call `start` from the first tap (it resumes
 * the context and "blesses" the music's `<audio>` elements, see `routeElement`). The mixer then
 * keeps itself running: it suspends while the page is hidden and resumes when it shows again, and
 * when the browser suspends or interrupts it (iPadOS: a phone call, Siri, the screen locking) it
 * resumes as soon as it may, at the latest on the next tap.
 *
 * Not ported: the Swift's worker queue (`worker`, `perform`, `AudioRef`) and the node warm-up it
 * feeds. They exist because AVAudioEngine's node calls take the engine's lock and block the game
 * thread for milliseconds; Web Audio calls only post messages to the audio thread and never block.
 */
export type AudioMixer = {
  /** The context, or null when Web Audio isn't available (everything is then silent). */
  readonly context: Context | null
  readonly sfx: Gain | null
  readonly music: Gain | null
  readonly voice: Gain | null
  /** "Sound off": silences sfx and music (not voice). Remembered. Write with `setMuted`. */
  readonly isMuted: boolean
  /** "Music off": silences music only. Remembered. Write with `setMusicOff`. */
  readonly isMusicOff: boolean
  /** True while the context runs after `start` (it follows the context's own state). */
  isRunning: boolean
  /**
   * Called each time the context (re)starts: on the first tap and after a suspension or an
   * interruption. Nothing needs warming on the web; kept for the game's own use.
   */
  onStart: (() => void) | null
  /** `start` was asked for and `pause` hasn't been since: taps and recoveries resume the context. */
  wanted: boolean
  /** The page hid while audio was wanted: resume when it shows. */
  resumeOnShow: boolean
  /** The `<audio>` elements routed into the graph (`routeElement`), and per element: */
  elements: MediaElement[]
  /** played once inside a user gesture (iPadOS then lets it play without one), */
  blessed: boolean[]
  /** and whether its owner wants it playing (`playElement` / `pauseElement`). */
  wantsPlay: boolean[]
}

/** The mixer as this module writes it (the switches are readonly to everyone else). */
type Writable = { -readonly [K in keyof AudioMixer]: AudioMixer[K] }

/** Tunables. */
export const Tuning = {
  /** Bus levels (spec 12.1). */
  sfxLevel: 1,
  musicLevel: 0.35,
  voiceLevel: 1,
  /** Prefs keys for the two switches (stored as Bool). */
  mutedKey: 'fairywings.muted',
  musicOffKey: 'fairywings.musicOff',
  /**
   * Time constant smoothing the levels the players set once per frame, seconds. Web Audio applies
   * a `gain.value` as a step at the next 128-sample block, so a fade stepped at 60 fps is a
   * staircase (the 0.06 s voice cut-off is four 25 % steps: a click); AVAudioEngine's mixer
   * de-zippers volume changes, Web Audio doesn't. `setTargetAtTime` with this constant turns the
   * staircase into a smooth curve that lags the per-frame value by about 10 ms.
   */
  smoothing: 0.01,
} as const

// ---------------------------------------------------------------------------------------------
// The slice of Web Audio, HTMLMediaElement and Document the audio modules use. The browser's own
// objects satisfy these types (`makeContext`, `MusicPlayer.makeElement` and the `document`
// default of `create` check that at compile time); tests pass fakes
// (tests/engine/audio/fakeAudio.ts).

export type Param = {
  value: number
  setValueAtTime(value: number, time: number): unknown
  setTargetAtTime(target: number, startTime: number, timeConstant: number): unknown
  cancelScheduledValues(time: number): unknown
}

export type Node = {
  connect(destination: Node): unknown
  disconnect(): void
}

export type Gain = Node & { readonly gain: Param }

export type Buffer = { readonly duration: number }

export type BufferSource = Node & {
  buffer: Buffer | null
  readonly playbackRate: Param
  start(when?: number): void
  stop(when?: number): void
  addEventListener(type: 'ended', listener: () => void): void
}

export type MediaElement = {
  src: string
  currentTime: number
  readonly duration: number
  readonly paused: boolean
  /** The last load or decode failure (`MediaError.code`: 2 network, 3 decode, 4 unsupported). */
  readonly error: { readonly code: number } | null
  preload: string
  play(): Promise<void>
  pause(): void
  addEventListener(type: string, listener: () => void): void
}

export type Context = {
  readonly currentTime: number
  /** 'suspended' | 'running' | 'closed', and Safari's 'interrupted'. */
  readonly state: string
  readonly destination: Node
  createGain(): Gain
  createBufferSource(): BufferSource
  createMediaElementSource(element: MediaElement): Node
  decodeAudioData(data: ArrayBuffer): Promise<Buffer>
  resume(): Promise<void>
  suspend(): Promise<void>
  addEventListener(type: 'statechange', listener: () => void): void
}

/** The page the mixer listens to: whether it is hidden, `visibilitychange`, and taps. */
export type Page = {
  readonly hidden: boolean
  addEventListener(type: string, listener: () => void, options: { capture: boolean; passive: boolean }): void
}

/**
 * A level the players change once per frame, with the value last asked for kept beside it so an
 * unchanged level schedules nothing (WebKit may keep every past automation event; a steady frame
 * must add none).
 */
export type Smoothed = { readonly param: Param; last: number }

/** The browser's `AudioContext`, or null where Web Audio isn't available. */
export function makeContext(): Context | null {
  if (typeof AudioContext === 'undefined') return null
  try {
    return new AudioContext({ latencyHint: 'interactive' })
  } catch (error) {
    console.log("AudioMixer: couldn't make an audio context:", error)
    return null
  }
}

/** The browser's document, or null outside a browser. */
function defaultPage(): Page | null {
  return typeof document === 'undefined' ? null : document
}

/** A tiny silent WAV (8 kHz, 8-bit mono, 10 ms) the music elements are blessed with. */
const SILENCE = silentWav(80)

function silentWav(samples: number): string {
  const bytes = new Uint8Array(44 + samples)
  const view = new DataView(bytes.buffer)
  const ascii = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++) bytes[at + i] = text.charCodeAt(i)
  }
  ascii(0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  ascii(8, 'WAVEfmt ')
  view.setUint32(16, 16, true) // fmt chunk size
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, 8000, true) // sample rate
  view.setUint32(28, 8000, true) // byte rate
  view.setUint16(32, 1, true) // block align
  view.setUint16(34, 8, true) // bits per sample
  ascii(36, 'data')
  view.setUint32(40, samples, true)
  bytes.fill(128, 44) // 8-bit PCM silence is the midpoint
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return `data:audio/wav;base64,${btoa(binary)}`
}

/**
 * Makes the three buses, reads the remembered switches and starts listening to `page`
 * (visibility, taps). `context` defaults to the browser's (`makeContext`), `page` to `document`;
 * tests pass fakes. With no context everything stays silent. Throws only if Prefs can't read
 * localStorage.
 */
export function create(context: Context | null = makeContext(), page: Page | null = defaultPage()): AudioMixer {
  const mixer: Writable = {
    context,
    sfx: null,
    music: null,
    voice: null,
    isMuted: Prefs.bool(Tuning.mutedKey),
    isMusicOff: Prefs.bool(Tuning.musicOffKey),
    isRunning: false,
    onStart: null,
    wanted: false,
    resumeOnShow: false,
    elements: [],
    blessed: [],
    wantsPlay: [],
  }
  if (context === null) return mixer
  mixer.sfx = makeBus(context)
  mixer.music = makeBus(context)
  mixer.voice = makeBus(context)
  applyLevels(mixer)
  context.addEventListener('statechange', () => stateChanged(mixer))
  if (page !== null) listenTo(mixer, page)
  return mixer
}

function makeBus(context: Context): Gain {
  const bus = context.createGain()
  bus.connect(context.destination)
  return bus
}

/** The Swift's notification observers: the page hiding and showing, and taps. */
function listenTo(mixer: AudioMixer, page: Page): void {
  const options = { capture: true, passive: true }
  page.addEventListener('visibilitychange', () => visibilityChanged(mixer, page.hidden), options)
  // The events a browser counts as a user gesture for audio (iOS Safari: touchend, not touchstart).
  const tapped = () => gesture(mixer)
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) page.addEventListener(type, tapped, options)
}

/** "Sound off": silences sfx and music (not voice). Remembered. */
export function setMuted(mixer: AudioMixer, on: boolean): void {
  ;(mixer as Writable).isMuted = on
  Prefs.setBool(Tuning.mutedKey, on)
  applyLevels(mixer)
}

/** "Music off": silences music only. Remembered. */
export function setMusicOff(mixer: AudioMixer, on: boolean): void {
  ;(mixer as Writable).isMusicOff = on
  Prefs.setBool(Tuning.musicOffKey, on)
  applyLevels(mixer)
}

/** True if music should be heard (sound on and music on). */
export function musicAudible(mixer: AudioMixer): boolean {
  return !mixer.isMuted && !mixer.isMusicOff
}

/**
 * Starts (or resumes) the context. **Call it inside a user gesture** the first time (the boot
 * card's tap): browsers refuse to start audio otherwise, and iPadOS only lets an `<audio>` element
 * play by itself later if it was played once inside a gesture, which this does for every routed
 * element. Safe to call again; the mixer calls it itself on every later tap until it runs.
 */
export function start(mixer: AudioMixer): void {
  const context = mixer.context
  if (context === null) return
  mixer.wanted = true
  useAmbientSession()
  blessElements(mixer)
  replayWanted(mixer)
  if (context.state === 'running') {
    stateChanged(mixer)
    return
  }
  context.resume().then(
    () => stateChanged(mixer),
    (error: unknown) => console.log(`AudioMixer: couldn't start the audio context: ${String(error)}`),
  )
}

/**
 * Pauses everything exactly where it is (the page hid): suspends the context and pauses the
 * routed elements (a suspended context doesn't stop an element, it would play on unheard).
 * `start` resumes them where they were.
 */
export function pause(mixer: AudioMixer): void {
  const context = mixer.context
  if (context === null) return
  mixer.wanted = false
  for (const element of mixer.elements) {
    if (!element.paused) element.pause()
  }
  mixer.isRunning = false
  context.suspend().catch(() => {})
}

/** Hiding pauses (if audio was on), showing resumes. iPadOS hides the page for the home screen,
 * the app switcher and the screen locking. */
function visibilityChanged(mixer: AudioMixer, hidden: boolean): void {
  if (hidden) {
    if (!mixer.wanted) return
    mixer.resumeOnShow = true
    pause(mixer)
    return
  }
  if (!mixer.resumeOnShow) return
  mixer.resumeOnShow = false
  start(mixer)
}

/**
 * A tap: if audio is wanted, `start` again, which resumes a context the browser suspended or
 * refused to start, blesses any element not yet blessed and replays an element whose `play()` was
 * refused.
 */
function gesture(mixer: AudioMixer): void {
  if (!mixer.wanted) return
  start(mixer)
}

/** The context's state changed (our own resume/suspend, or the browser's). */
function stateChanged(mixer: AudioMixer): void {
  const context = mixer.context
  if (context === null) return
  if (context.state !== 'running') {
    mixer.isRunning = false
    // An interruption that ended leaves the context suspended: resume it if we may (otherwise
    // the next tap does). Still 'interrupted' means it hasn't ended yet.
    if (context.state === 'suspended' && mixer.wanted) context.resume().catch(() => {})
    return
  }
  // Running without being wanted: a resume that landed after `pause` (the page hid meanwhile),
  // or a browser that starts contexts by itself. Stay quiet until `start`.
  if (mixer.isRunning || !mixer.wanted) return
  mixer.isRunning = true
  // iPadOS pauses media elements in an interruption and doesn't always resume them.
  replayWanted(mixer)
  mixer.onStart?.()
}

/** Asks for the `.ambient` session the Swift sets: mixes with other apps, obeys the silent switch. */
function useAmbientSession(): void {
  if (typeof navigator === 'undefined') return
  // Safari's Audio Session API (iPadOS 17+); not in the TypeScript DOM types yet.
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session !== undefined) session.type = 'ambient'
}

// ---------------------------------------------------------------------------------------------
// Streamed music: `<audio>` elements routed through the graph.

/**
 * Routes an `<audio>` element into `destination` (a `MediaElementAudioSourceNode`). Its levels
 * must then go through gain nodes: `HTMLMediaElement.volume` is read-only on iOS. Route every
 * element before the first tap so `start` can bless it. Throws (InvalidStateError) if the element
 * was routed before: an element can be routed only once.
 */
export function routeElement(mixer: AudioMixer, element: MediaElement, destination: Gain): void {
  const context = mixer.context
  if (context === null) return
  context.createMediaElementSource(element).connect(destination)
  const index = mixer.elements.length
  mixer.elements.push(element)
  mixer.blessed.push(false)
  mixer.wantsPlay.push(false)
  const finished = () => {
    mixer.wantsPlay[index] = false
  }
  element.addEventListener('ended', finished)
  element.addEventListener('error', finished)
}

/**
 * Plays a routed element. A refused `play()` (no gesture yet, or iPadOS's per-element rule) is
 * not an error: the element stays wanted and is played again on the next tap or when the context
 * resumes. Nothing plays without a context.
 */
export function playElement(mixer: AudioMixer, element: MediaElement): void {
  const index = mixer.elements.indexOf(element)
  if (mixer.context === null || index < 0) return
  mixer.wantsPlay[index] = true
  element.play().then(
    () => {
      mixer.blessed[index] = true
    },
    () => {},
  )
}

/** Pauses a routed element and stops wanting it played. */
export function pauseElement(mixer: AudioMixer, element: MediaElement): void {
  const index = mixer.elements.indexOf(element)
  if (index < 0) return
  mixer.wantsPlay[index] = false
  element.pause()
}

/** Plays every element that is wanted but paused (refused, or paused by `pause` or the system). */
function replayWanted(mixer: AudioMixer): void {
  for (let i = 0; i < mixer.elements.length; i++) {
    const element = mixer.elements[i]
    if (mixer.wantsPlay[i] && element.paused) playElement(mixer, element)
  }
}

/**
 * Plays every idle, unblessed element once with a silent clip, inside the gesture `start` was
 * called from: iPadOS lets an element play without a gesture only if that same element was
 * played inside one. An element holding a real track is left alone (playing it would resume it).
 */
function blessElements(mixer: AudioMixer): void {
  for (let i = 0; i < mixer.elements.length; i++) {
    const element = mixer.elements[i]
    if (mixer.blessed[i] || (element.src !== '' && element.src !== SILENCE)) continue
    mixer.blessed[i] = true
    element.src = SILENCE
    element.play().then(
      () => {
        if (element.src === SILENCE) element.pause()
      },
      (error: unknown) => {
        // Refused (not inside a gesture): try again on the next tap. Aborted (a track took the
        // element over at once): that track's own play() did the blessing.
        if ((error as { name?: string }).name === 'NotAllowedError') mixer.blessed[i] = false
      },
    )
  }
}

// ---------------------------------------------------------------------------------------------

function applyLevels(mixer: AudioMixer): void {
  if (mixer.sfx === null || mixer.music === null || mixer.voice === null) return
  mixer.sfx.gain.value = mixer.isMuted ? 0 : Tuning.sfxLevel
  // The music bus stays at its level: `MusicPlayer` fades and pauses itself when music
  // isn't audible, so muting never cuts a track off mid-note.
  mixer.music.gain.value = Tuning.musicLevel
  mixer.voice.gain.value = Tuning.voiceLevel
}

/** A per-frame level on `param`, starting at `value` (set at once). */
export function smoothed(param: Param, value: number): Smoothed {
  param.value = value
  return { param, last: value }
}

/**
 * Moves a per-frame level towards `value`, smoothed (see `Tuning.smoothing`); schedules nothing
 * when `value` is the one asked for last. Frame path: allocates nothing.
 */
export function rampTo(mixer: AudioMixer, level: Smoothed, value: number): void {
  if (mixer.context === null || value === level.last) return
  level.last = value
  level.param.setTargetAtTime(value, mixer.context.currentTime, Tuning.smoothing)
}

/** Sets a level at once, dropping any smoothing still under way (a node about to start). */
export function jumpTo(mixer: AudioMixer, level: Smoothed, value: number): void {
  if (mixer.context === null) return
  const now = mixer.context.currentTime
  level.last = value
  level.param.cancelScheduledValues(now)
  level.param.setValueAtTime(value, now)
}

/**
 * Downloads and decodes an audio file completely (sound effects, voice lines). Null when it can't
 * be fetched or decoded, or there is no context. `url` comes from `Bundle.audioUrl`.
 */
export async function decode(mixer: AudioMixer, url: string): Promise<Buffer | null> {
  const context = mixer.context
  if (context === null) return null
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    return await context.decodeAudioData(await response.arrayBuffer())
  } catch {
    return null
  }
}
