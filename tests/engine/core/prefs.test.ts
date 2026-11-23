// core/prefs.ts has no Swift counterpart (it replaces UserDefaults); these pin the contract in
// docs/ENGINE-API.md Part 1 with a fake localStorage, and the session-only fallback when the
// browser refuses storage (Safari's "Block All Cookies" throws a SecurityError on any access).
import { afterEach, describe, expect, test } from 'bun:test'

type PrefsModule = typeof import('../../../src/engine/core/prefs')

/** A fresh copy of the module (it probes storage once), with `storage` as `localStorage`. */
async function freshPrefs(storage: unknown, tag: string): Promise<PrefsModule> {
  Object.defineProperty(globalThis, 'localStorage', { get: () => storage, configurable: true })
  const path = `../../../src/engine/core/prefs.ts?${tag}`
  return (await import(path)) as PrefsModule
}

function fakeStorage(): Map<string, string> & Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const m = new Map<string, string>() as Map<string, string> & Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  m.getItem = (k) => m.get(k) ?? null
  m.setItem = (k, v) => void m.set(k, v)
  m.removeItem = (k) => void m.delete(k)
  return m
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'localStorage')
})

describe('Prefs', () => {
  test('bool, number, string, json, remove, with their fallbacks, in localStorage', async () => {
    const storage = fakeStorage()
    const Prefs = await freshPrefs(storage, 'plain')
    expect(Prefs.bool('fairywings.muted')).toBe(false)
    expect(Prefs.bool('fairywings.muted', true)).toBe(true)
    Prefs.setBool('fairywings.muted', true)
    expect(Prefs.bool('fairywings.muted')).toBe(true)
    expect(storage.get('fairywings.muted')).toBe('true')
    expect(Prefs.number('fairywings.volume', 0.5)).toBe(0.5)
    Prefs.setNumber('fairywings.volume', 0.25)
    expect(Prefs.number('fairywings.volume', 0.5)).toBe(0.25)
    Prefs.setString('fairywings.volume', 'loud')
    expect(Prefs.number('fairywings.volume', 0.5)).toBe(0.5)
    expect(Prefs.string('fairywings.name')).toBeNull()
    Prefs.setString('fairywings.name', 'Crystal')
    expect(Prefs.string('fairywings.name')).toBe('Crystal')
    expect(Prefs.json('fairywings.list')).toBeNull()
    Prefs.setJson('fairywings.list', { a: [1, 2] })
    expect(Prefs.json<{ a: number[] }>('fairywings.list')).toEqual({ a: [1, 2] })
    Prefs.remove('fairywings.name')
    expect(Prefs.string('fairywings.name')).toBeNull()
  })

  test('storage blocked: preferences live in memory for the session, and nothing throws', async () => {
    let touched = 0
    const blocked = {
      getItem: () => {
        touched++
        throw new DOMException('The operation is insecure.', 'SecurityError')
      },
      setItem: () => {
        touched++
        throw new DOMException('The operation is insecure.', 'SecurityError')
      },
      removeItem: () => {
        touched++
        throw new DOMException('The operation is insecure.', 'SecurityError')
      },
    }
    const Prefs = await freshPrefs(blocked, 'blocked')
    expect(Prefs.bool('fairywings.muted', true)).toBe(true)
    Prefs.setBool('fairywings.muted', false)
    expect(Prefs.bool('fairywings.muted', true)).toBe(false)
    Prefs.setJson('fairywings.list', [3])
    expect(Prefs.json('fairywings.list')).toEqual([3])
    Prefs.remove('fairywings.list')
    expect(Prefs.json('fairywings.list')).toBeNull()
    expect(touched).toBe(1) // probed once, then never again
  })

  test('localStorage itself throwing on access (the getter) also falls back', async () => {
    Object.defineProperty(globalThis, 'localStorage', {
      get: () => {
        throw new DOMException('The operation is insecure.', 'SecurityError')
      },
      configurable: true,
    })
    const Prefs = (await import(`../../../src/engine/core/prefs.ts?${'getter'}`)) as PrefsModule
    Prefs.setNumber('fairywings.volume', 0.75)
    expect(Prefs.number('fairywings.volume')).toBe(0.75)
  })
})
