// A small fake of the DOM the HUD touches, on Bun's own `EventTarget`, that logs every write: a
// property set, a class change, a style change, an attribute, a child added or taken out, an
// animation started. Tests mount the HUD on it and check exactly which elements an update wrote.
// `install()` puts `document`, `ResizeObserver`, `Node` and `location` on `globalThis`; `uninstall()`
// takes them away (Bun runs every test file in one process).

/** One write: the element and what was written. */
export type Write = { el: FakeElement; what: string }

export const log: Write[] = []

/** Takes the writes logged since the last call. */
export function writes(): Write[] {
  return log.splice(0, log.length)
}

let enabled = true

/** Runs `f` without logging (building fixtures). */
export function quietly<T>(f: () => T): T {
  enabled = false
  try {
    return f()
  } finally {
    enabled = true
  }
}

function note(el: FakeElement, what: string): void {
  if (enabled) log.push({ el, what })
}

class FakeClassList {
  readonly names = new Set<string>()
  constructor(readonly el: FakeElement) {}
  add(...names: string[]): void {
    for (const n of names) this.names.add(n)
    note(this.el, `class+${names.join(' ')}`)
  }
  remove(...names: string[]): void {
    for (const n of names) this.names.delete(n)
    note(this.el, `class-${names.join(' ')}`)
  }
  toggle(name: string, force?: boolean): boolean {
    const on = force ?? !this.names.has(name)
    if (on) this.names.add(name)
    else this.names.delete(name)
    note(this.el, `class${on ? '+' : '-'}${name}`)
    return on
  }
  contains(name: string): boolean {
    return this.names.has(name)
  }
  set(value: string): void {
    this.names.clear()
    for (const n of value.split(/\s+/)) if (n !== '') this.names.add(n)
  }
}

function styleOf(el: FakeElement): Record<string, string> & { setProperty: (k: string, v: string) => void } {
  const values: Record<string, string> = {}
  const target = Object.assign(values, {
    setProperty: (k: string, v: string) => {
      values[k] = v
      note(el, `style ${k}=${v}`)
    },
  })
  return new Proxy(target, {
    set(t, k, v) {
      ;(t as Record<string | symbol, unknown>)[k] = v
      note(el, `style ${String(k)}=${String(v)}`)
      return true
    },
  }) as Record<string, string> & { setProperty: (k: string, v: string) => void }
}

export class FakeElement extends EventTarget {
  readonly tagName: string
  readonly classList = new FakeClassList(this)
  readonly style = styleOf(this)
  readonly attributes = new Map<string, string>()
  readonly children: FakeElement[] = []
  parentElement: FakeElement | null = null
  animations: { keyframes: unknown; options: unknown }[] = []
  private text = ''
  private html = ''
  private props: Record<string, unknown> = {}

  constructor(tag: string) {
    super()
    this.tagName = tag.toUpperCase()
  }

  get className(): string {
    return [...this.classList.names].join(' ')
  }
  set className(v: string) {
    this.classList.set(v)
    note(this, `className=${v}`)
  }
  get textContent(): string {
    return this.text + this.children.map((c) => c.textContent).join('')
  }
  set textContent(v: string) {
    this.text = v
    for (const c of this.children) c.parentElement = null
    this.children.length = 0
    note(this, `text=${v}`)
  }
  get innerHTML(): string {
    return this.html
  }
  set innerHTML(v: string) {
    this.html = v
    note(this, 'innerHTML')
  }
  get childNodes(): FakeElement[] {
    return this.children
  }
  get firstElementChild(): FakeElement | null {
    return this.children[0] ?? null
  }

  // Plain properties the HUD sets.
  private prop(name: string, v: unknown): void {
    this.props[name] = v
    note(this, `${name}=${String(v)}`)
  }
  get disabled(): boolean { return this.props.disabled === true }
  set disabled(v: boolean) { this.prop('disabled', v) }
  get tabIndex(): number { return (this.props.tabIndex as number) ?? 0 }
  set tabIndex(v: number) { this.prop('tabIndex', v) }
  get type(): string { return (this.props.type as string) ?? '' }
  set type(v: string) { this.prop('type', v) }
  get alt(): string { return (this.props.alt as string) ?? '' }
  set alt(v: string) { this.prop('alt', v) }
  get draggable(): boolean { return this.props.draggable === true }
  set draggable(v: boolean) { this.prop('draggable', v) }
  get src(): string { return (this.props.src as string) ?? '' }
  set src(v: string) { this.prop('src', v) }
  get scrollTop(): number { return (this.props.scrollTop as number) ?? 0 }
  set scrollTop(v: number) { this.prop('scrollTop', v) }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value)
    note(this, `@${name}=${value}`)
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null
  }
  appendChild<T extends FakeElement>(child: T): T {
    child.parentElement?.detach(child)
    child.parentElement = this
    this.children.push(child)
    note(this, 'appendChild')
    return child
  }
  append(...nodes: (FakeElement | string)[]): void {
    for (const n of nodes) {
      if (typeof n === 'string') this.text += n
      else this.appendChild(n)
    }
  }
  insertBefore<T extends FakeElement>(child: T, ref: FakeElement): T {
    child.parentElement?.detach(child)
    child.parentElement = this
    this.children.splice(Math.max(0, this.children.indexOf(ref)), 0, child)
    note(this, 'insertBefore')
    return child
  }
  replaceChildren(...nodes: FakeElement[]): void {
    for (const c of this.children) c.parentElement = null
    this.children.length = 0
    note(this, 'replaceChildren')
    for (const n of nodes) this.appendChild(n)
  }
  private detach(child: FakeElement): void {
    const i = this.children.indexOf(child)
    if (i >= 0) this.children.splice(i, 1)
  }
  remove(): void {
    this.parentElement?.detach(this)
    this.parentElement = null
    note(this, 'remove')
  }
  animate(keyframes: unknown, options: unknown): { cancel: () => void } {
    this.animations.push({ keyframes, options })
    note(this, 'animate')
    return { cancel: () => {} }
  }
  click(): void {
    this.dispatchEvent(new Event('click', { bubbles: true }))
  }
  override dispatchEvent(event: Event): boolean {
    // Capture on the ancestors (outermost first), then the target, then bubble (Bun's EventTarget
    // has no tree of its own).
    const path: FakeElement[] = []
    for (let p = this.parentElement; p !== null; p = p.parentElement) path.unshift(p)
    for (const p of path) p.fire(event, true)
    this.fire(event, false)
    this.fire(event, true)
    if (event.bubbles) for (const p of [...path].reverse()) p.fire(event, false)
    return true
  }
  private readonly listeners: { type: string; f: EventListenerOrEventListenerObject; capture: boolean }[] = []
  override addEventListener(type: string, f: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void {
    if (f === null) return
    const capture = typeof options === 'boolean' ? options : options?.capture === true
    this.listeners.push({ type, f, capture })
  }
  private fire(event: Event, capture: boolean): void {
    for (const l of this.listeners) {
      if (l.type !== event.type || l.capture !== capture) continue
      if (typeof l.f === 'function') l.f.call(this, event)
      else l.f.handleEvent(event)
    }
  }
  querySelectorAll(selector: string): FakeElement[] {
    const name = selector.replace(/^\./, '')
    const out: FakeElement[] = []
    const walk = (e: FakeElement): void => {
      for (const c of e.children) {
        if (c.classList.contains(name)) out.push(c)
        walk(c)
      }
    }
    walk(this)
    return out
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null
  }
  getBoundingClientRect(): { left: number; top: number; right: number; bottom: number; width: number; height: number } {
    return { left: 16, top: 26, right: 266, bottom: 84, width: 250, height: 58 }
  }
  get clientWidth(): number { return 1366 }
  get clientHeight(): number { return 1024 }
  get offsetWidth(): number { return 200 }
  get offsetHeight(): number { return 300 }
}

export class FakeResizeObserver {
  static all: FakeResizeObserver[] = []
  readonly observed: FakeElement[] = []
  constructor(readonly callback: () => void) {
    FakeResizeObserver.all.push(this)
  }
  observe(el: FakeElement): void {
    this.observed.push(el)
  }
  disconnect(): void {
    this.observed.length = 0
  }
}

const NAMES = ['document', 'ResizeObserver', 'location', 'window'] as const
const saved = new Map<string, unknown>()

/** Fakes on `globalThis`; returns the root to mount the HUD in (the page's `#hud`). */
export function install(): FakeElement {
  const g = globalThis as Record<string, unknown>
  for (const n of NAMES) saved.set(n, g[n])
  g.document = { createElement: (tag: string) => new FakeElement(tag) }
  g.ResizeObserver = FakeResizeObserver
  g.location = { reload: () => {} }
  g.window = { innerWidth: 1366, innerHeight: 1024 }
  FakeResizeObserver.all = []
  log.length = 0
  return new FakeElement('div')
}

export function uninstall(): void {
  const g = globalThis as Record<string, unknown>
  for (const n of NAMES) g[n] = saved.get(n)
}
