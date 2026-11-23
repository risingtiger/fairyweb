// A recording stand-in for Web Audio, HTMLMediaElement, the document, fetch and localStorage, so
// the audio modules run under `bun test` with no browser. It records node creation, connections,
// gain values, automation events and start/stop calls; time moves only when a test moves it.
// Elements can be made as unkind as real ones: late `playing`, `play()` promises that settle
// late or reject with AbortError, events delivered asynchronously.

import * as Bundle from '../../../src/engine/core/bundle'
import type * as AudioMixer from '../../../src/engine/audio/audioMixer'

export type FakeParam = AudioMixer.Param & {
  /** Every value it was set to, in order (assignments, setValueAtTime and setTargetAtTime). */
  history: number[]
  /** Automation events scheduled (setValueAtTime and setTargetAtTime calls). */
  events: number
  /** The time constants of the setTargetAtTime calls. */
  timeConstants: number[]
  cancels: number
}

export type FakeNode = AudioMixer.Node & { kind: string; outputs: FakeNode[]; disconnects: number }
export type FakeGain = FakeNode & { gain: FakeParam }
export type FakeBuffer = { duration: number }
export type FakeSource = FakeNode & {
  buffer: FakeBuffer | null
  playbackRate: FakeParam
  startedAt: number | null
  stoppedAt: number | null
  start(when?: number): void
  stop(when?: number): void
  addEventListener(type: 'ended', listener: () => void): void
  /** The audio thread reports the source finished. */
  end(): void
}

export function makeParam(initial: number): FakeParam {
  let value = initial
  const param: FakeParam = {
    history: [],
    events: 0,
    timeConstants: [],
    cancels: 0,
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
      param.events += 1
    },
    // Idealised: reaches the target at once (the real curve lags by the time constant).
    setTargetAtTime(v: number, _start: number, timeConstant: number) {
      value = v
      param.history.push(v)
      param.events += 1
      param.timeConstants.push(timeConstant)
    },
    cancelScheduledValues() {
      param.cancels += 1
    },
  }
  return param
}

function makeNode(kind: string): FakeNode {
  const node: FakeNode = {
    kind,
    outputs: [],
    disconnects: 0,
    connect(destination: AudioMixer.Node) {
      node.outputs.push(destination as FakeNode)
    },
    disconnect() {
      node.outputs.length = 0
      node.disconnects += 1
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
  /** resume() stays pending until `releaseResume()`. */
  holdResume: boolean
  releaseResume(): void
  resumeCalls: number
  suspendCalls: number
  setState(state: string): void
}

/** Decoded buffers carry the duration the fake fetch encoded in the file's bytes. */
export function makeContext(): FakeContext {
  const listeners: (() => void)[] = []
  const held: (() => void)[] = []
  const context: FakeContext = {
    currentTime: 0,
    state: 'suspended',
    destination: makeNode('destination'),
    gains: [],
    sources: [],
    mediaSources: [],
    allowResume: true,
    holdResume: false,
    resumeCalls: 0,
    suspendCalls: 0,
    setState(state: string) {
      context.state = state
      for (const listener of listeners) listener()
    },
    releaseResume() {
      for (const done of held.splice(0)) done()
    },
    createGain() {
      const gain = makeNode('gain') as FakeGain
      gain.gain = makeParam(1)
      context.gains.push(gain)
      return gain
    },
    createBufferSource() {
      const source = makeNode('source') as FakeSource
      const ended: (() => void)[] = []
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
      source.addEventListener = (_type: 'ended', listener: () => void) => void ended.push(listener)
      source.end = () => {
        for (const listener of ended) listener()
      }
      context.sources.push(source)
      return source
    },
    createMediaElementSource(element: AudioMixer.MediaElement) {
      if (context.mediaSources.some((m) => m.element === element)) {
        const error = new Error('already connected')
        error.name = 'InvalidStateError'
        throw error
      }
      const node = makeNode('media')
      context.mediaSources.push({ node, element })
      return node
    },
    async decodeAudioData(data: ArrayBuffer) {
      return { duration: new DataView(data).getFloat64(0, true) } as FakeBuffer
    },
    resume() {
      context.resumeCalls += 1
      if (!context.allowResume) {
        const error = new Error('not allowed')
        error.name = 'NotAllowedError'
        return Promise.reject(error)
      }
      if (context.holdResume) {
        return new Promise<void>((resolve) =>
          held.push(() => {
            context.setState('running')
            resolve()
          }),
        )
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

export type FakePage = AudioMixer.Page & {
  hidden: boolean
  /** Delivers an event to the mixer's listeners ('visibilitychange', 'pointerup', …). */
  dispatch(type: string): void
}

export function makePage(): FakePage {
  const listeners = new Map<string, (() => void)[]>()
  return {
    hidden: false,
    addEventListener(type: string, listener: () => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener])
    },
    dispatch(type: string) {
      for (const listener of listeners.get(type) ?? []) listener()
    },
  }
}

export type FakeElement = AudioMixer.MediaElement & {
  src: string
  paused: boolean
  duration: number
  error: { code: number } | null
  playCalls: number
  pauseCalls: number
  /** Sources it was given, in order. */
  sources: string[]
  /** Fires an element event (queued when the element is asynchronous). */
  emit(type: string): void
  /** Fails loading with a `MediaError` code and fires 'error'. */
  fail(code: number): void
}

export type ElementOptions = {
  /** play() succeeds (a gesture, or the element was blessed); otherwise it rejects NotAllowedError. */
  allowPlay: boolean
  /** play() reports 'playing' (data arrived); otherwise the test emits it. */
  autoPlaying: boolean
  /**
   * Like a browser: events and play() promises settle in later microtasks; setting `src` drops
   * the events still queued and rejects a pending play() with AbortError, as pause() does.
   * Otherwise everything happens at once.
   */
  async?: boolean
}

export function makeElement(options: ElementOptions): FakeElement {
  const listeners = new Map<string, (() => void)[]>()
  let src = ''
  let generation = 0
  let pendingPlay: ((error: Error | null) => void) | null = null
  const abort = () => {
    if (pendingPlay === null) return
    const error = new Error('aborted')
    error.name = 'AbortError'
    pendingPlay(error)
    pendingPlay = null
  }
  const dispatch = (type: string) => {
    for (const listener of listeners.get(type) ?? []) listener()
  }
  const element: FakeElement = {
    get src() {
      return src
    },
    set src(value: string) {
      src = value
      generation += 1 // the load algorithm drops queued events
      abort()
      element.sources.push(value)
      element.paused = true
      element.currentTime = 0
      element.duration = NaN
      element.error = null
    },
    currentTime: 0,
    duration: NaN,
    paused: true,
    error: null,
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
      if (!options.async) return Promise.resolve()
      abort()
      return new Promise<void>((resolve, reject) => {
        pendingPlay = (error) => (error === null ? resolve() : reject(error))
        const g = generation
        queueMicrotask(() => {
          if (g !== generation || pendingPlay === null) return
          pendingPlay(null)
          pendingPlay = null
        })
      })
    },
    pause() {
      element.pauseCalls += 1
      abort()
      if (element.paused) return
      element.paused = true
      element.emit('pause')
    },
    addEventListener(type: string, listener: () => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener])
    },
    emit(type: string) {
      if (type === 'ended') element.paused = true // a browser fires no 'pause' before 'ended'
      if (!options.async) return dispatch(type)
      const g = generation
      queueMicrotask(() => {
        if (g === generation) dispatch(type)
      })
    },
    fail(code: number) {
      element.error = { code }
      element.paused = true
      element.emit('error')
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

/** Lets pending promise callbacks and queued element events run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}
