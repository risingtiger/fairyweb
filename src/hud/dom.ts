// The few DOM helpers every HUD view uses: making elements once (load time) and patching them only
// when a value changed (frame time: the callers keep the last value written and compare first).
// Not a port: SwiftUI builds and diffs its views itself.

/** A new `<tag class="className">`, appended to `parent` when one is given, with `text` when given. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, className: string, parent: HTMLElement | null = null, text: string | null = null,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  if (text !== null) node.textContent = text
  if (parent !== null) parent.appendChild(node)
  return node
}

/** A `<button>` that never takes keyboard focus (Swift `hudNoFocus`: Space and the arrow keys
 *  always reach the game) and calls `action` when tapped or clicked. */
export function button(className: string, parent: HTMLElement | null, action: () => void): HTMLButtonElement {
  const node = el('button', className, parent)
  node.type = 'button'
  node.tabIndex = -1
  // A mouse press would focus the button; keep the focus where it was.
  node.addEventListener('mousedown', preventDefault)
  // The action gets no arguments (not the event: an action may take optional ones).
  node.addEventListener('click', () => action())
  return node
}

function preventDefault(event: Event): void {
  event.preventDefault()
}

/**
 * Shows or hides a view that comes and goes (a SwiftUI `if`). The CSS gives the class
 * `hud-gone` its leaving style and `display: none` with `transition-behavior: allow-discrete`, and
 * the arriving style under `@starting-style`, so the transitions run without script. Call it only
 * when the value changed.
 */
export function present(node: HTMLElement | SVGElement, shown: boolean): void {
  node.classList.toggle('hud-gone', !shown)
}

/** Sets a boolean state class. Call it only when the value changed. */
export function flag(node: HTMLElement | SVGElement, className: string, on: boolean): void {
  node.classList.toggle(className, on)
}
