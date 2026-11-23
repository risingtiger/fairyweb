// A recording stand-in for Web Audio, HTMLMediaElement, fetch and localStorage, so the audio
// modules run under `bun test` with no browser. It records node creation, connections, gain
// values and start/stop calls; time moves only when a test moves it.

import * as Bundle from '../../../src/engine/core/bundle'
import type * as AudioMixer from '../../../src/engine/audio/audioMixer'

export type FakeParam = AudioMixer.Param & {
  /** Every value it was set to, in order (assignments, setValueAtTime and setTargetAtTime). */
  history: number[]
  /** The time constants of the setTargetAtTime calls. */
  timeConstants: number[]
}

export type FakeNode = AudioMixer.Node & { kind: string; outputs: FakeNode[] }
export type FakeGain = FakeNode & { gain: FakeParam }
export type FakeBuffer = { duration: number; url: string }
export type FakeSource = FakeNode & {
  buffer: FakeBuffer | null
  playbackRate: FakeParam
  startedAt: number | null
  stoppedAt: number | null
  start(when?: number): void
  stop(when?: number): void
}

export function makeParam(initial: number): FakeParam {
  let value = initial
  const param: FakeParam = {
    history: [],
    timeConstants: [],
    get value() {
      return value
    },
    set value(v: number) {
      value = v
      param.history.push(v)
    },
    setValueAtTime(v: number) {
      value = v
      param.history.push(v)
    },
    // Idealised: reaches the target at once (the real curve lags by the time constant).
    setTargetAtTime(v: number, _start: number, timeConstant: number) {
      value = v
      param.history.push(v)
      param.timeConstants.push(timeConstant)
    },
    cancelScheduledValues() {},
  }
  return param
}

function makeNode(kind: string): FakeNode {
  const node: FakeNode = {
    kind,
    outputs: [],
    connect(destination: AudioMixer.Node) {
      node.outputs.push(destination as FakeNode)
    },
    disconnect() {
      node.outputs.length = 0
    },
  }
  return node
}

export type FakeContext = AudioMixer.Context & {
  currentTime: number
  state: string
  destination: FakeNode
  gains: FakeGain[]
  sources: FakeSource[]
  mediaSources: { node: FakeNode; element: AudioMixer.MediaElement }[]
  /** resume() succeeds (a user gesture is under way); otherwise it rejects. */
  allowResume: boolean
  resumeCalls: number
  suspendCalls: number
  setState(state: string): void
}

/** Decoded buffers carry the duration the fake fetch encoded in the file's bytes. */
export function makeContext(): FakeContext {
  const listeners: (() => void)[] = []
  const context: FakeContext = {
    currentTime: 0,
    state: 'suspended',
    destination: makeNode('destination'),
    gains: [],
    sources: [],
    mediaSources: [],
    allowResume: true,
    resumeCalls: 0,
    suspendCalls: 0,
    setState(state: string) {
      context.state = state
      for (const listener of listeners) listener()
    },
    createGain() {
      const gain = makeNode('gain') as FakeGain
      gain.gain = makeParam(1)
      context.gains.push(gain)
      return gain
    },
    createBufferSource() {
      const node = makeNode('source')
      const source = node as FakeSource
      source.buffer = null
      source.playbackRate = makeParam(1)
      source.startedAt = null
      source.stoppedAt = null
      source.start = (when = 0) => {
        source.startedAt = Math.max(when, context.currentTime)
      }
      source.stop = (when = 0) => {
        source.stoppedAt = Math.max(when, context.currentTime)
      }
      context.sources.push(source)
      return source
    },
    createMediaElementSource(element: AudioMixer.MediaElement) {
      const node = makeNode('media')
      context.mediaSources.push({ node, element })
      return node
    },
    async decodeAudioData(data: ArrayBuffer) {
      const view = new DataView(data)
      return { duration: view.getFloat64(0, true), url: '' } as FakeBuffer
    },
    resume() {
      context.resumeCalls += 1
      if (!context.allowResume) {
        const error = new Error('not allowed')
        error.name = 'NotAllowedError'
        return Promise.reject(error)
      }
      context.setState('running')
      return Promise.resolve()
    },
    suspend() {
      context.suspendCalls += 1
      context.setState('suspended')
      return Promise.resolve()
    },
    addEventListener(_type: 'statechange', listener: () => void) {
      listeners.push(listener)
    },
  }
  return context
}

/** True when `node` reaches `target` through its connections. */
export function reaches(node: FakeNode, target: FakeNode): boolean {
  if (node === target) return true
  return node.outputs.some((next) => reaches(next, target))
}

export type FakeElement = AudioMixer.MediaElement & {
  src: string
  paused: boolean
  duration: number
  playCalls: number
  pauseCalls: number
  /** Sources it was given, in order. */
  sources: string[]
  emit(type: string): void
}

export type ElementOptions = {
  /** play() resolves (a gesture, or the element was blessed); otherwise it rejects NotAllowedError. */
  allowPlay: boolean
  /** play() reports 'playing' at once (data arrived); otherwise the test emits it. */
  autoPlaying: boolean
}

export function makeElement(options: ElementOptions): FakeElement {
  const listeners = new Map<string, (() => void)[]>()
  let src = ''
  const element: FakeElement = {
    get src() {
      return src
    },
    set src(value: string) {
      src = value
      element.sources.push(value)
      element.paused = true
      element.currentTime = 0
      element.duration = NaN
    },
    currentTime: 0,
    duration: NaN,
    paused: true,
    preload: '',
    playCalls: 0,
    pauseCalls: 0,
    sources: [],
    play() {
      element.playCalls += 1
      if (!options.allowPlay) {
        const error = new Error('not allowed')
        error.name = 'NotAllowedError'
        return Promise.reject(error)
      }
      element.paused = false
      if (options.autoPlaying) element.emit('playing')
      return Promise.resolve()
    },
    pause() {
      element.pauseCalls += 1
      if (element.paused) return
      element.paused = true
      element.emit('pause')
    },
    addEventListener(type: string, listener: () => void) {
      const list = listeners.get(type) ?? []
      list.push(listener)
      listeners.set(type, list)
    },
    emit(type: string) {
      if (type === 'ended') element.paused = true
      for (const listener of listeners.get(type) ?? []) listener()
    },
  }
  return element
}

/** An in-memory localStorage (Prefs reads and writes it). */
export function installStorage(): Map<string, string> {
  const store = new Map<string, string>()
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  }
  ;(globalThis as { localStorage?: unknown }).localStorage = storage
  return store
}

/**
 * Installs an asset index with these audio files (path → duration in seconds) and a fetch that
 * serves each as eight bytes holding its duration (the fake context decodes that back). Files
 * listed with a negative duration are in the index but answer 404.
 */
export function installAssets(files: Record<string, number>, json: Record<string, unknown> = {}): string[] {
  const fetched: string[] = []
  const index: Record<string, { bytes: number; hash: string }> = {}
  for (const path of Object.keys(files)) index[path] = { bytes: 8, hash: 'h' }
  for (const path of Object.keys(json)) index[path] = { bytes: 8, hash: 'h' }
  Bundle.use('./assets/', index)
  const byUrl = new Map<string, () => Response>()
  for (const [path, seconds] of Object.entries(files)) {
    byUrl.set(Bundle.url(path), () => {
      if (seconds < 0) return new Response('missing', { status: 404 })
      const bytes = new ArrayBuffer(8)
      new DataView(bytes).setFloat64(0, seconds, true)
      return new Response(bytes)
    })
  }
  for (const [path, body] of Object.entries(json)) byUrl.set(Bundle.url(path), () => Response.json(body))
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input)
    fetched.push(url)
    const make = byUrl.get(url)
    return make ? make() : new Response('not found', { status: 404 })
  }) as typeof fetch
  return fetched
}

/** Lets pending promise callbacks run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}
