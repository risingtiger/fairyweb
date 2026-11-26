// Loaded before every test file (bunfig.toml): an in-memory `localStorage`, there before any module
// looks. Prefs probes storage once and falls back to a private Map for the session if it cannot be
// read, so without this the first test to touch a preference would cut every later file off from
// the storage it installs. A file may still put its own storage in place (tests/engine/audio does).
const items = new Map<string, string>()
const storage = {
  getItem: (key: string): string | null => items.get(key) ?? null,
  setItem: (key: string, value: string): void => void items.set(key, value),
  removeItem: (key: string): void => void items.delete(key),
  clear: (): void => items.clear(),
}
if (!('localStorage' in globalThis)) (globalThis as { localStorage?: unknown }).localStorage = storage
