// The web's `UserDefaults`: the only module that touches localStorage. Keys keep their iOS names.
// No Swift counterpart. See docs/ENGINE-API.md Part 1.
// NOTE: a browser with storage blocked (private mode quirks) throws on access; not handled.

export function string(key: string): string | null {
  return localStorage.getItem(key)
}

export function setString(key: string, value: string): void {
  localStorage.setItem(key, value)
}

export function bool(key: string, fallback = false): boolean {
  const raw = localStorage.getItem(key)
  if (raw === null) return fallback
  return raw === 'true'
}

export function setBool(key: string, value: boolean): void {
  localStorage.setItem(key, value ? 'true' : 'false')
}

export function number(key: string, fallback = 0): number {
  const raw = localStorage.getItem(key)
  if (raw === null) return fallback
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

export function setNumber(key: string, value: number): void {
  localStorage.setItem(key, String(value))
}

export function json<T>(key: string): T | null {
  const raw = localStorage.getItem(key)
  if (raw === null) return null
  return JSON.parse(raw) as T
}

export function setJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}

export function remove(key: string): void {
  localStorage.removeItem(key)
}
