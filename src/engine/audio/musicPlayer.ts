// Port of FairyWings/Engine/Audio/MusicPlayer.swift

import * as Bundle from '../core/bundle'
import { approach } from '../core/math'
import * as Rng from '../core/rng'
import * as AudioMixer from './audioMixer'

/**
 * Background music (spec 12.3): a playlist from a manifest (`music/tracks.json`), played for ever
 * in shuffled order (a shuffle bag, never the same track twice running), streamed (never decoded
 * whole: a track is minutes long and would cost tens of MB decoded), with tracks marked for a
 * `set` (a level's own music, e.g. the dragon fights') kept out of it and played instead while
 * that set is chosen (`play`), with two decks taking turns so each track crossfades into the next.
 * Follows the mixer's "sound off" / "music off" switches (fading out over 0.25 s, then pausing;
 * resuming where it left off) and ducks under the voice.
 *
 * Each deck is an `<audio>` element routed through its own gain node into the music bus; the two
 * elements are made once and reused for every track by changing `src` (iPadOS lets an element
 * play without a gesture only if that same element was played inside one: `AudioMixer.start`
 * blesses both on the first tap).
 *
 * Call `start` once audio is up and `update` every frame (it does the fades; no timers).
 */
export type MusicPlayer = {
  mixer: AudioMixer.AudioMixer
  /** The playlist (empty until `load`). */
  tracks: Track[]
  subdirectory: string
  manifest: string
  decks: Deck[]
  current: number
  /** The shuffle bag: `bag[0..<bagCount]`, drawn from the end. */
  bag: number[]
  bagCount: number
  /** Scratch for `nextTrack`: the tracks it may draw from. */
  playable: number[]
  last: number
  rng: Rng.Rng
  muteGain: number
  duck: number
  ducked: boolean
  hush: number
  hushed: boolean
  started: boolean
  paused: boolean
  /** Per track: it failed to load, so it is never drawn again (the Swift's `dropped` set). */
  dropped: boolean[]
  /** The set playing (null: the everyday playlist). */
  set: string | null
}

/** One playlist entry. */
export type Track = {
  file: string
  title: string
  author: string
  seconds: number
  /** The set it belongs to (null: the everyday playlist). */
  set: string | null
}

/** A track as `tracks.json` spells it (`set` absent for the everyday playlist). */
type TrackJson = Omit<Track, 'set'> & { set?: string | null }

type Deck = {
  element: AudioMixer.MediaElement
  /** The deck's gain node into the music bus (null without Web Audio). */
  level: AudioMixer.Smoothed | null
  track: number
  elapsed: number
  duration: number
  gain: number
  target: number
  active: boolean
  /** The element reports it is playing (not still loading, buffering, paused or refused). */
  playing: boolean
}

/** `MediaError` codes (`MEDIA_ERR_*`): which load failures are permanent. */
const MEDIA_ERR_NETWORK = 2
const MEDIA_ERR_DECODE = 3
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4

/** Tunables (spec 12.3). */
export const Tuning = {
  /** The next track starts this long before the current one ends, and they crossfade linearly over it, seconds. */
  crossfade: 2,
  /** Fade on mute / unmute, seconds. */
  muteFade: 0.25,
  /** While someone speaks the music sinks to this level... */
  duckLevel: 0.4,
  /** ...over this long, and comes back up over this long, seconds. */
  duckDown: 0.3,
  duckUp: 0.8,
  /**
   * Hushed (a pause hanging in the air) it falls to this level, over this long, and comes
   * back over this long, seconds.
   */
  hushLevel: 0.1,
  hushDown: 1.5,
  hushUp: 1.5,
} as const

/** The browser's `<audio>` element, set up for a music deck. */
export function makeElement(): AudioMixer.MediaElement {
  const element = document.createElement('audio')
  element.preload = 'auto'
  return element
}

/**
 * Wires two decks into the music bus. The Swift init also reads the manifest; on the web that is
 * asynchronous, so it is `load`. Make it before the first tap (so `AudioMixer.start` can bless
 * both elements). `element` makes the decks' `<audio>` elements (tests pass a fake).
 */
export function create(
  mixer: AudioMixer.AudioMixer,
  manifest = 'tracks',
  subdirectory = 'music',
  seed = 0x5eed,
  element: () => AudioMixer.MediaElement = makeElement,
): MusicPlayer {
  const player: MusicPlayer = {
    mixer,
    tracks: [],
    subdirectory,
    manifest,
    decks: [],
    current: 0,
    bag: [],
    bagCount: 0,
    playable: [],
    last: -1,
    rng: Rng.create(seed),
    muteGain: 0,
    duck: 1,
    ducked: false,
    hush: 1,
    hushed: false,
    started: false,
    paused: false,
    dropped: [],
    set: null,
  }
  for (let i = 0; i < 2; i++) player.decks.push(makeDeck(player, i, element()))
  return player
}

function makeDeck(player: MusicPlayer, index: number, element: AudioMixer.MediaElement): Deck {
  const mixer = player.mixer
  const deck: Deck = { element, level: null, track: -1, elapsed: 0, duration: 0, gain: 0, target: 0, active: false, playing: false }
  if (mixer.context !== null && mixer.music !== null) {
    const node = mixer.context.createGain()
    deck.level = AudioMixer.smoothed(node.gain, 0)
    node.connect(mixer.music)
    AudioMixer.routeElement(mixer, element, node)
  }
  element.addEventListener('playing', () => deckPlaying(player, index, true))
  element.addEventListener('waiting', () => deckPlaying(player, index, false))
  element.addEventListener('pause', () => deckPlaying(player, index, false))
  element.addEventListener('durationchange', () => trackOpened(player, index))
  element.addEventListener('ended', () => trackEnded(player, index))
  element.addEventListener('error', () => trackFailed(player, index))
  return deck
}

/** Reads the playlist from `<subdirectory>/<manifest>.json`. Never rejects. */
export async function load(player: MusicPlayer): Promise<void> {
  const path = `${player.subdirectory}/${player.manifest}.json`
  try {
    const m = await Bundle.fetchJson<{ tracks: TrackJson[] }>(path)
    player.tracks = m.tracks.map((t) => ({ ...t, set: t.set ?? null }))
  } catch {
    player.tracks = []
    console.log(`MusicPlayer: no ${path}`)
  }
  const n = player.tracks.length
  player.dropped = new Array<boolean>(n).fill(false)
  player.bag = new Array<number>(n).fill(0)
  player.playable = new Array<number>(n).fill(0)
  player.bagCount = 0
}

/** The track playing now (index into `tracks`), or null. */
export function currentTrack(player: MusicPlayer): number | null {
  const d = player.decks[player.current]
  return d.active ? d.track : null
}

/** Music on/off, remembered (the same switch as `AudioMixer.isMusicOff`). */
export function isOn(player: MusicPlayer): boolean {
  return !player.mixer.isMusicOff
}

export function setOn(player: MusicPlayer, on: boolean): void {
  AudioMixer.setMusicOff(player.mixer, !on)
}

/** Starts the music (if it's on). Safe to call more than once. Call it in the first tap. */
export function start(player: MusicPlayer): void {
  if (player.started) return
  player.started = true
  if (AudioMixer.musicAudible(player.mixer)) startNext(player)
}

/**
 * Plays the tracks of `set` from now on (null: the everyday playlist), crossfading into one at
 * once if that changes what's playing. A set with no tracks plays the everyday ones. Cheap
 * when nothing changes (call it every frame).
 */
export function play(player: MusicPlayer, set: string | null): void {
  if (set === player.set) return
  player.set = set
  player.bagCount = 0
  if (player.started && AudioMixer.musicAudible(player.mixer) && !player.paused) startNext(player)
}

/** Duck under speech (`true` while anyone speaks). */
export function setDucked(player: MusicPlayer, on: boolean): void {
  player.ducked = on
}

/** Falls almost silent while `on` (cheap: call it every frame). */
export function setHushed(player: MusicPlayer, on: boolean): void {
  player.hushed = on
}

/** Fades, crossfades and starts the next track when it's time. Call every frame. */
export function update(player: MusicPlayer, dt: number): void {
  const mixer = player.mixer
  if (!player.started || !mixer.isRunning) return
  const audible = AudioMixer.musicAudible(mixer)
  // NOTE: unlike the Swift, the mute fade rises only while the current track is heard (see
  // `isFlowing`); it falls at any time.
  if (!audible || isFlowing(player)) player.muteGain = approach(player.muteGain, audible ? 1 : 0, dt / Tuning.muteFade)
  const duckTime = player.ducked ? Tuning.duckDown : Tuning.duckUp
  player.duck = approach(player.duck, player.ducked ? Tuning.duckLevel : 1, (dt * (1 - Tuning.duckLevel)) / duckTime)
  const hushTime = player.hushed ? Tuning.hushDown : Tuning.hushUp
  player.hush = approach(player.hush, player.hushed ? Tuning.hushLevel : 1, (dt * (1 - Tuning.hushLevel)) / hushTime)

  if (!audible && player.muteGain <= 0) {
    if (!player.paused) pauseDecks(player)
    return
  }
  if (player.paused) resume(player)
  if (!player.decks[player.current].active && audible) startNext(player)

  stepDecks(player, dt)
  const d = player.decks[player.current]
  if (d.active && d.duration - d.elapsed <= Tuning.crossfade) startNext(player)
}

/** Faded out: pause where it is. A track still fading out is dropped. */
function pauseDecks(player: MusicPlayer): void {
  for (const d of player.decks) {
    if (d.active) AudioMixer.pauseElement(player.mixer, d.element)
  }
  const other = 1 - player.current
  if (player.decks[other].active) stop(player, other)
  player.paused = true
}

/** Audible again: the paused track goes on where it was, unless the set changed meanwhile. */
function resume(player: MusicPlayer): void {
  player.paused = false
  const d = player.decks[player.current]
  if (d.active && trackSet(player, d.track) === player.set) {
    AudioMixer.playElement(player.mixer, d.element)
    return
  }
  startNext(player)
}

/**
 * True while the current deck's element is actually playing. A streamed track starts only once
 * enough of it has downloaded (on the iPad every track starts downloading at `play()`), which a
 * file read from the iPad's disk never waits for; until then no fade moves, so a track never
 * enters part-way through its fade-in.
 */
function isFlowing(player: MusicPlayer): boolean {
  const d = player.decks[player.current]
  return d.active && d.playing
}

function stepDecks(player: MusicPlayer, dt: number): void {
  // NOTE: unlike the Swift, a deck's time counts only while its element plays, and the
  // crossfade moves only while the incoming (current) track plays: the outgoing one holds its
  // level meanwhile, still counting towards its end.
  const fadeStep = isFlowing(player) ? dt / Tuning.crossfade : 0
  const level = player.muteGain * player.duck * player.hush
  for (let i = 0; i < player.decks.length; i++) {
    const d = player.decks[i]
    if (!d.active) continue
    if (d.playing) d.elapsed += dt
    d.gain = approach(d.gain, d.target, fadeStep)
    if (d.level !== null) AudioMixer.rampTo(player.mixer, d.level, d.gain * level)
    if (d.elapsed >= d.duration) stop(player, i)
  }
}

function stop(player: MusicPlayer, i: number): void {
  const d = player.decks[i]
  AudioMixer.pauseElement(player.mixer, d.element)
  d.active = false
  d.gain = 0
  d.playing = false
}

function trackSet(player: MusicPlayer, t: number): string | null {
  return player.tracks[t].set
}

/** The next track from the shuffle bag, never the last one played. Allocates nothing. */
function nextTrack(player: MusicPlayer): number | null {
  let count = collectPlayable(player, player.set)
  if (count === 0 && player.set !== null) count = collectPlayable(player, null)
  if (count === 0) return null
  if (player.bagCount === 0) refillBag(player, count)
  player.bagCount -= 1
  return player.bag[player.bagCount]
}

/** Fills `playable` with the tracks of `set` not dropped; returns how many. */
function collectPlayable(player: MusicPlayer, set: string | null): number {
  let count = 0
  for (let t = 0; t < player.tracks.length; t++) {
    if (!player.dropped[t] && trackSet(player, t) === set) player.playable[count++] = t
  }
  return count
}

/** The bag becomes the playable tracks, shuffled, with the last one played not drawn first. */
function refillBag(player: MusicPlayer, count: number): void {
  const bag = player.bag
  for (let i = 0; i < count; i++) bag[i] = player.playable[i]
  for (let i = count - 1; i > 0; i--) swap(bag, i, Rng.int(player.rng, i + 1))
  if (count > 1 && bag[count - 1] === player.last) swap(bag, count - 1, 0)
  player.bagCount = count
}

function swap(list: number[], a: number, b: number): void {
  const kept = list[a]
  list[a] = list[b]
  list[b] = kept
}

function startNext(player: MusicPlayer): void {
  let attempts = player.tracks.length
  while (attempts > 0) {
    const t = nextTrack(player)
    if (t === null) return
    attempts -= 1
    const stem = `${player.subdirectory}/${withoutExtension(player.tracks[t].file)}`
    if (!Bundle.hasAudio(stem)) {
      player.dropped[t] = true // a track that isn't on the site is skipped and dropped from the bag
      continue
    }
    startTrack(player, t, Bundle.audioUrl(stem))
    return
  }
}

/** Puts track `t` on the free deck (the current one if nothing plays) and fades it in. */
function startTrack(player: MusicPlayer, t: number, url: string): void {
  const decks = player.decks
  const next = decks[player.current].active ? 1 - player.current : player.current
  if (decks[next].active) stop(player, next)
  const d = decks[next]
  d.track = t
  d.elapsed = 0
  // The manifest's rounded seconds stand in until the element reports the exact length.
  d.duration = player.tracks[t].seconds
  const firstTrack = player.last < 0
  d.gain = firstTrack ? 1 : 0
  d.target = 1
  d.active = true
  d.playing = false
  if (next !== player.current) decks[player.current].target = 0
  player.current = next
  player.last = t
  // The deck may have stopped at any level (a track that ended early): start from silence.
  if (d.level !== null) AudioMixer.jumpTo(player.mixer, d.level, 0)
  d.element.src = url
  AudioMixer.playElement(player.mixer, d.element)
}

function withoutExtension(file: string): string {
  const dot = file.lastIndexOf('.')
  return dot < 0 ? file : file.slice(0, dot)
}

// Element events. Only an active deck's track events count: setting `src` discards the events
// still queued for the old one (the HTML media load algorithm), and the mixer only blesses idle
// decks. (Whether an idle deck plays doesn't matter: `startTrack` resets it.)

function deckPlaying(player: MusicPlayer, i: number, playing: boolean): void {
  player.decks[i].playing = playing
}

/** The element knows the track's length: its exact length replaces the manifest's. */
function trackOpened(player: MusicPlayer, i: number): void {
  const d = player.decks[i]
  const seconds = d.element.duration
  if (!d.active || !Number.isFinite(seconds) || seconds <= 0) return
  d.duration = seconds
}

/**
 * The track played to its end (before its count did, if it stalled or its length was wrong):
 * end its deck (the next update starts another if it was the current one).
 */
function trackEnded(player: MusicPlayer, i: number): void {
  const d = player.decks[i]
  if (!d.active) return
  d.duration = 0
}

/**
 * The element couldn't load the track: end its deck (the next update starts another). A file
 * that can't be decoded or isn't a format the browser plays is dropped from the bag for good
 * (the Swift's "couldn't open it"); a network failure is not: a later draw tries it again.
 */
function trackFailed(player: MusicPlayer, i: number): void {
  const d = player.decks[i]
  if (!d.active) return
  const code = d.element.error === null ? MEDIA_ERR_NETWORK : d.element.error.code
  if (code === MEDIA_ERR_DECODE || code === MEDIA_ERR_SRC_NOT_SUPPORTED) player.dropped[d.track] = true
  d.duration = 0
}
