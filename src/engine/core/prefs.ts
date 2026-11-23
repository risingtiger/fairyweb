// The web's `UserDefaults`: the only module that touches localStorage. Keys keep their iOS names.
// No Swift counterpart. See docs/ENGINE-API.md Part 1.
// Safari with "Block All Cookies" throws a SecurityError on any localStorage access: then the
// preferences live in memory for the session (the game still starts; nothing is remembered).
// NOTE: a write refused later (storage full) still throws; not handled.

/** What the module needs of `Storage`. */
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

let probed = false
let fallback: Store | null = null

/** localStorage (probed once, on first use), or a session-only Map if it cannot be read. */
function store(): Store {
  if (fallback !== null) return fallback
  if (probed) return localStorage
  probed = true
  try {
    localStorage.getItem('fairywings.probe')
    return localStorage
  } catch {
    fallback = memoryStore()
    return fallback
  }
}

function memoryStore(): Store {
  const items = new Map<string, string>()
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }
}

export function string(key: string): string | null {
  return store().getItem(key)
}

export function setString(key: string, value: string): void {
  store().setItem(key, value)
}

export function bool(key: string, fallback = false): boolean {
  const raw = store().getItem(key)
  if (raw === null) return fallback
  return raw === 'true'
}

export function setBool(key: string, value: boolean): void {
  store().setItem(key, value ? 'true' : 'false')
}

export function number(key: string, fallback = 0): number {
  const raw = store().getItem(key)
  if (raw === null) return fallback
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

export function setNumber(key: string, value: number): void {
  store().setItem(key, String(value))
}

export function json<T>(key: string): T | null {
  const raw = store().getItem(key)
  if (raw === null) return null
  return JSON.parse(raw) as T
}

export function setJson(key: string, value: unknown): void {
  store().setItem(key, JSON.stringify(value))
}

export function remove(key: string): void {
  store().removeItem(key)
}
