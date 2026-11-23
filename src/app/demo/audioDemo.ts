// The audio engine's test bench: every sound effect, the music with its sets,
// ducking and hush, the two switches, the voice queue, and a live readout of what each bus is
// doing. No Swift counterpart. A plain DOM page; it also exposes its objects as
// `window.audioDemo` so the levels can be read from the console. Nothing routes to it yet: the
// coordinator wires it to `?demo=audio` after the merge (it exports `run(root)`).

import * as AudioMixer from '../../engine/audio/audioMixer'
import * as MusicPlayer from '../../engine/audio/musicPlayer'
import * as SoundBank from '../../engine/audio/soundBank'
import * as VoiceQueue from '../../engine/audio/voiceQueue'
import * as Bundle from '../../engine/core/bundle'

/**
 * Spec 12.2's levels (volume, pitch jitter, volume jitter, max voices), copied from the game's
 * `AudioMix.levels` so the bench sounds like the game; a sound not listed gets the Swift's
 * fallback row.
 */
const LEVELS: Record<string, [number, number, number, number]> = {
  jump: [0.2, 0.06, 0.1, 2],
  land: [0.9, 0.05, 0, 2],
  landStep: [0.32, 0.1, 0.3, 3],
  step: [0.25, 0.08, 0.25, 3],
  run: [0.3, 0.08, 0.25, 3],
  attack: [0.4, 0.06, 0.1, 3],
  star: [0.6, 0, 0, 1],
  wings: [0.8, 0, 0, 1],
  hurt: [0.5, 0.05, 0, 1],
  stomp: [0.55, 0.08, 0.1, 2],
  toss: [0.45, 0.05, 0, 2],
  collect: [0.35, 0.03, 0, 2],
  zap: [0.55, 0.05, 0.05, 2],
  fizzle: [0.4, 0.08, 0.1, 2],
  boom: [0.55, 0.05, 0, 2],
  roar: [0.5, 0.04, 0, 1],
  inhale: [0.5, 0.03, 0, 1],
  fire: [0.5, 0.04, 0, 1],
  flap: [0.4, 0.08, 0.15, 2],
  dragonHurt: [0.5, 0.06, 0, 1],
  fall: [0.4, 0.06, 0, 2],
  victory: [0.6, 0, 0, 1],
  gem: [0.45, 0.03, 0.05, 3],
  potion: [0.35, 0.08, 0.1, 2],
  whoosh: [0.5, 0.05, 0, 2],
  wind: [0.5, 0.04, 0, 1],
  magic: [0.5, 0, 0, 2],
  throw: [0.45, 0.08, 0.1, 2],
  suspense: [0.55, 0, 0, 1],
}
const FALLBACK: [number, number, number, number] = [0.5, 0, 0, 1]

const VOICE_LINES = [
  'elf-hello-crystal',
  'elf-wings-stuck',
  'elf-words-clue',
  'elf-lets-go',
  'elf-all-words',
  'crystal-intro-accept',
  'crystal-kingdom',
]
const SETS: [string, string | null][] = [
  ['everyday', null],
  ['dragons', 'dragons'],
  ['boss', 'boss'],
]
const READOUT_EVERY = 0.125 // seconds between readout refreshes
const MAX_FRAME = 0.25 // the frame driver's cap on dt, seconds

type Meter = { name: string; analyser: AnalyserNode; samples: Float32Array<ArrayBuffer> }

const STYLE = `
.audio-demo { position: fixed; inset: 0; overflow: auto; padding: 16px; box-sizing: border-box;
  font: 14px/1.4 system-ui, sans-serif; color: #eee; background: #15121f; touch-action: auto;
  pointer-events: auto; user-select: text; -webkit-user-select: text; }
.audio-demo h2 { font-size: 15px; margin: 18px 0 6px; color: #c9b6ff; }
.audio-demo button { font: inherit; margin: 2px; padding: 6px 10px; border-radius: 6px; border: 1px solid #554a77;
  background: #2a2340; color: #eee; }
.audio-demo button.on { background: #6b4fd8; }
.audio-demo label { margin-right: 14px; white-space: nowrap; }
.audio-demo pre { background: #0c0a12; padding: 10px; border-radius: 6px; white-space: pre-wrap; min-height: 18em; }
.audio-demo .unlock { font-size: 18px; padding: 10px 18px; background: #6b4fd8; }
`

/** Builds the bench in `root` and runs it. */
export function run(root: HTMLElement): void {
  void build(root)
}

async function build(root: HTMLElement): Promise<void> {
  const page = element('div', 'audio-demo')
  const style = document.createElement('style')
  style.textContent = STYLE
  page.append(style, element('h2', '', 'Fairy Wings · audio bench'))
  const status = element('div', '', 'Loading the asset index…')
  page.append(status)
  root.append(page)

  await Bundle.init()
  const context = AudioMixer.makeContext()
  const mixer = AudioMixer.create(context)
  const music = MusicPlayer.create(mixer)
  const voice = VoiceQueue.create(mixer, music)
  const manifest = await SoundBank.manifest()
  const specs = new Map<string, SoundBank.SoundSpec>()
  for (const [name, takes] of manifest) {
    const [volume, pitchJitter, volumeJitter, maxVoices] = LEVELS[name] ?? FALLBACK
    specs.set(name, SoundBank.soundSpec(takes, volume, pitchJitter, volumeJitter, maxVoices))
  }
  const bank = SoundBank.create(mixer, specs)
  status.textContent = 'Decoding the sounds and voice lines…'
  await Promise.all([SoundBank.load(bank), MusicPlayer.load(music), VoiceQueue.preload(voice, VOICE_LINES)])
  status.textContent = 'Ready. Tap “Unlock audio” first (browsers only start audio inside a tap).'

  const meters = makeMeters(mixer)
  const controls = { volume: 1, rate: 1, ducked: false, hushed: false }
  ;(window as unknown as { audioDemo: unknown }).audioDemo = { mixer, bank, music, voice, meters, levels: () => levels(meters) }

  const unlock = button('Unlock audio', () => {
    AudioMixer.start(mixer)
    MusicPlayer.start(music)
  })
  unlock.className = 'unlock'
  page.append(unlock)

  page.append(element('h2', '', 'Sound effects'))
  page.append(slider('volume', 0, 1, 0.01, 1, (v) => (controls.volume = v)))
  page.append(slider('rate', 0.5, 2, 0.01, 1, (v) => (controls.rate = v)))
  const sounds = element('div')
  for (const name of manifest.keys()) sounds.append(button(name, () => SoundBank.play(bank, name, controls.volume, controls.rate)))
  page.append(sounds)

  page.append(element('h2', '', 'Music'))
  page.append(button('Start', () => MusicPlayer.start(music)))
  page.append(button('Next (crossfade now)', () => crossfadeNow(music)))
  for (const [label, set] of SETS) page.append(button(`Set: ${label}`, () => MusicPlayer.play(music, set)))
  page.append(toggle('Duck', () => MusicPlayer.setDucked(music, (controls.ducked = !controls.ducked))))
  page.append(toggle('Hush', () => (controls.hushed = !controls.hushed)))

  page.append(element('h2', '', 'Switches'))
  page.append(checkbox('Sound off', mixer.isMuted, (on) => AudioMixer.setMuted(mixer, on)))
  page.append(checkbox('Music off', mixer.isMusicOff, (on) => AudioMixer.setMusicOff(mixer, on)))

  page.append(element('h2', '', 'Voice'))
  for (const line of VOICE_LINES) page.append(button(line, () => VoiceQueue.say(voice, line, performance.now() / 1000)))
  page.append(button('Skip', () => VoiceQueue.skip(voice)))

  page.append(element('h2', '', 'Readout'))
  const readout = element('pre')
  page.append(readout)

  let last = performance.now() / 1000
  let sinceReadout = 0
  const frame = () => {
    const now = performance.now() / 1000
    const dt = Math.min(now - last, MAX_FRAME)
    last = now
    // As PlayScene does every frame (the voice ducks the music itself while it talks).
    MusicPlayer.setHushed(music, controls.hushed)
    MusicPlayer.update(music, dt)
    VoiceQueue.update(voice, dt, now)
    sinceReadout += dt
    if (sinceReadout >= READOUT_EVERY) {
      sinceReadout = 0
      readout.textContent = describe(mixer, bank, music, voice, meters)
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

/** Ends the current track's count 2 s from now, so the regular crossfade starts at once. */
function crossfadeNow(music: MusicPlayer.MusicPlayer): void {
  const deck = music.decks[music.current]
  if (!deck.active) return
  deck.duration = deck.elapsed + MusicPlayer.Tuning.crossfade
}

/** An analyser tapping each bus (the buses still feed the destination directly). */
function makeMeters(mixer: AudioMixer.AudioMixer): Meter[] {
  const context = mixer.context
  if (!(context instanceof AudioContext) || mixer.sfx === null || mixer.music === null || mixer.voice === null) return []
  const buses: [string, AudioMixer.Gain][] = [
    ['sfx', mixer.sfx],
    ['music', mixer.music],
    ['voice', mixer.voice],
  ]
  return buses.map(([name, bus]) => {
    const analyser = context.createAnalyser()
    analyser.fftSize = 2048
    bus.connect(analyser)
    return { name, analyser, samples: new Float32Array(analyser.fftSize) }
  })
}

/** Each bus's RMS and peak over the last 2048 samples. */
function levels(meters: Meter[]): Record<string, { rms: number; peak: number }> {
  const out: Record<string, { rms: number; peak: number }> = {}
  for (const meter of meters) {
    meter.analyser.getFloatTimeDomainData(meter.samples)
    let sum = 0
    let peak = 0
    for (const s of meter.samples) {
      sum += s * s
      peak = Math.max(peak, Math.abs(s))
    }
    out[meter.name] = { rms: Math.sqrt(sum / meter.samples.length), peak }
  }
  return out
}

function describe(
  mixer: AudioMixer.AudioMixer,
  bank: SoundBank.SoundBank<string>,
  music: MusicPlayer.MusicPlayer,
  voice: VoiceQueue.VoiceQueue,
  meters: Meter[],
): string {
  const context = mixer.context
  const now = context === null ? 0 : context.currentTime
  const lines: string[] = []
  lines.push(`context: ${context === null ? 'none' : context.state}  running: ${mixer.isRunning}  t=${now.toFixed(2)}`)
  lines.push(`switches: muted ${mixer.isMuted}  musicOff ${mixer.isMusicOff}`)
  lines.push(
    `bus gains: sfx ${mixer.sfx?.gain.value.toFixed(2)}  music ${mixer.music?.gain.value.toFixed(2)}  voice ${mixer.voice?.gain.value.toFixed(2)}`,
  )
  for (const [name, level] of Object.entries(levels(meters))) {
    lines.push(`  ${name.padEnd(5)} rms ${level.rms.toFixed(4)}  peak ${level.peak.toFixed(4)}`)
  }
  const playing = bank.voices.filter((v) => v.endsAt > now)
  const names = [...bank.index.keys()]
  lines.push(`sfx voices playing: ${playing.length}  ${playing.map((v) => names[v.sound]).join(' ')}`)
  const track = MusicPlayer.currentTrack(music)
  lines.push(`music: set ${music.set ?? 'everyday'}  track ${track === null ? '-' : music.tracks[track].title}  paused ${music.paused}`)
  lines.push(`  muteGain ${music.muteGain.toFixed(2)}  duck ${music.duck.toFixed(2)}  hush ${music.hush.toFixed(2)}`)
  music.decks.forEach((d, i) => {
    const title = d.track < 0 ? '-' : music.tracks[d.track].file
    lines.push(
      `  deck ${i}${i === music.current ? '*' : ' '} ${d.active ? 'active' : 'idle  '} ${title.padEnd(22)} ` +
        `elapsed ${d.elapsed.toFixed(1)}/${d.duration.toFixed(1)}  element ${d.element.currentTime.toFixed(1)}  ` +
        `gain ${d.gain.toFixed(2)}  level ${(d.level?.last ?? 0).toFixed(3)}  ${d.element.paused ? 'paused' : 'playing'}`,
    )
  })
  const queued: string[] = []
  for (let i = 0; i < voice.queueCount; i++) queued.push(voice.queueNames[(voice.queueHead + i) % VoiceQueue.Tuning.queueCapacity])
  lines.push(`voice: ${voice.currentLine ?? '-'}  talking ${voice.isTalking}  remaining ${voice.remaining.toFixed(2)}`)
  lines.push(`  queue (${voice.queueCount}): ${queued.join(', ')}`)
  return lines.join('\n')
}

function element(tag: string, className = '', text = ''): HTMLElement {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

function button(label: string, action: () => void): HTMLButtonElement {
  const node = document.createElement('button')
  node.textContent = label
  node.addEventListener('click', action)
  return node
}

function toggle(label: string, action: () => void): HTMLButtonElement {
  const node = button(label, action)
  node.addEventListener('click', () => node.classList.toggle('on'))
  return node
}

function checkbox(label: string, checked: boolean, change: (on: boolean) => void): HTMLLabelElement {
  const node = document.createElement('label')
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.checked = checked
  input.addEventListener('change', () => change(input.checked))
  node.append(input, ` ${label}`)
  return node
}

function slider(label: string, min: number, max: number, step: number, value: number, change: (v: number) => void): HTMLLabelElement {
  const node = document.createElement('label')
  const input = document.createElement('input')
  const shown = document.createElement('span')
  input.type = 'range'
  input.min = String(min)
  input.max = String(max)
  input.step = String(step)
  input.value = String(value)
  shown.textContent = ` ${value.toFixed(2)}`
  input.addEventListener('input', () => {
    change(Number(input.value))
    shown.textContent = ` ${Number(input.value).toFixed(2)}`
  })
  node.append(`${label} `, input, shown)
  return node
}
