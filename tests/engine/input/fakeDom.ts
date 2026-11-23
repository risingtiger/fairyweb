// The few DOM pieces `surface.ts` touches, faked on top of Bun's `EventTarget` and `Event`, so the
// canvas binding can be driven without a browser. `install()` puts them on `globalThis`;
// `uninstall()` takes them away again (Bun runs every test file in one process).

/** An EventTarget that knows which listeners are attached, to prove `detach` removes them all. */
export class CountingTarget extends EventTarget {
  readonly live = new Map<string, Set<EventListenerOrEventListenerObject>>()

  override addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: AddEventListenerOptions | boolean): void {
    super.addEventListener(type, listener, options)
    if (listener === null) return
    const set = this.live.get(type) ?? new Set()
    set.add(listener)
    this.live.set(type, set)
  }

  override removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: EventListenerOptions | boolean): void {
    super.removeEventListener(type, listener, options)
    if (listener !== null) this.live.get(type)?.delete(listener)
  }

  listenerCount(): number {
    let n = 0
    for (const set of this.live.values()) n += set.size
    return n
  }
}

export class FakeElement extends CountingTarget {
  style: Record<string, string> = { touchAction: '', cssText: '' }
  isContentEditable = false
  removed = false
  captured: number[] = []
  rect = { left: 0, top: 0, width: 1366, height: 1024 }
  /** What `getComputedStyle` reports (the probe's padding is the safe-area insets). */
  computed = { paddingTop: '0px', paddingLeft: '0px', paddingBottom: '0px', paddingRight: '0px' }

  blur(): void {
    if (fakeDocument.activeElement === this) fakeDocument.activeElement = fakeDocument.body
  }

  remove(): void {
    this.removed = true
  }

  append(...children: FakeElement[]): void {
    for (const child of children) child.removed = false
  }

  getBoundingClientRect(): { left: number; top: number; width: number; height: number } {
    return this.rect
  }

  setPointerCapture(id: number): void {
    this.captured.push(id)
  }
}

export class FakeInput extends FakeElement {
  constructor(public type = 'text') {
    super()
  }
}

export class FakeTextArea extends FakeElement {}

export class FakeResizeObserver {
  static all: FakeResizeObserver[] = []
  observed: { target: FakeElement; box: string }[] = []

  constructor(readonly callback: () => void) {
    FakeResizeObserver.all.push(this)
  }

  observe(target: FakeElement, options?: { box?: string }): void {
    this.observed.push({ target, box: options?.box ?? 'content-box' })
  }

  disconnect(): void {
    this.observed = []
  }

  /** The browser noticed a size change of something observed. */
  fire(): void {
    if (this.observed.length > 0) this.callback()
  }
}

type FakeDocument = CountingTarget & {
  body: FakeElement
  activeElement: FakeElement
  visibilityState: 'visible' | 'hidden'
  createdProbes: FakeElement[]
  createElement(tag: string): FakeElement
}

function makeDocument(): FakeDocument {
  const body = new FakeElement()
  const doc = Object.assign(new CountingTarget(), {
    body,
    activeElement: body,
    visibilityState: 'visible' as 'visible' | 'hidden',
    createdProbes: [] as FakeElement[],
    createElement(_tag: string): FakeElement {
      const el = new FakeElement()
      doc.createdProbes.push(el)
      return el
    },
  })
  return doc
}

export let fakeDocument = makeDocument()
export let fakeWindow = new CountingTarget()

const NAMES = ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'ResizeObserver', 'getComputedStyle']

/** Fresh fakes on `globalThis`. */
export function install(): void {
  fakeDocument = makeDocument()
  fakeWindow = new CountingTarget()
  FakeResizeObserver.all = []
  Object.assign(globalThis, {
    window: fakeWindow,
    document: fakeDocument,
    HTMLElement: FakeElement,
    HTMLInputElement: FakeInput,
    HTMLTextAreaElement: FakeTextArea,
    ResizeObserver: FakeResizeObserver,
    getComputedStyle: (el: FakeElement) => el.computed,
  })
}

export function uninstall(): void {
  const g = globalThis as Record<string, unknown>
  for (const name of NAMES) delete g[name]
}

/** An Event carrying the given fields (Bun has no PointerEvent or KeyboardEvent). */
export function event(type: string, fields: Record<string, unknown>): Event {
  const e = new Event(type, { cancelable: true, bubbles: true })
  for (const [name, value] of Object.entries(fields)) Object.defineProperty(e, name, { value })
  return e
}

export function pointer(type: string, pointerId: number, clientX: number, clientY: number, timeMs: number, extra: Record<string, unknown> = {}): Event {
  return event(type, { pointerId, clientX, clientY, pointerType: 'touch', button: 0, timeStamp: timeMs, ...extra })
}

export function keyEvent(type: 'keydown' | 'keyup', code: string, timeMs: number, extra: Record<string, unknown> = {}): Event {
  return event(type, { code, repeat: false, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, timeStamp: timeMs, ...extra })
}
