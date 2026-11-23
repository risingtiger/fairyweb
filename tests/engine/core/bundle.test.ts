// core/bundle.ts and core/prefs.ts have no Swift counterpart (they replace Bundle.main and
// UserDefaults); these pin the contract in docs/ENGINE-API.md Part 1 with a fake fetch and storage.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import * as Bundle from '../../../src/engine/core/bundle'
import * as ClosedRange from '../../../src/engine/core/closedRange'
import { closed } from '../../../src/engine/core/closedRange'
import * as Prefs from '../../../src/engine/core/prefs'

const FILES = {
  'sprites/fairy/fairy.json': { bytes: 10, hash: 'aa11' },
  'sprites/fairy/fairy.ktx2': { bytes: 20, hash: 'bb22' },
  'sounds/land-1.mp3': { bytes: 30, hash: 'cc33' },
  'sounds/land-1.m4a': { bytes: 31, hash: 'dd44' },
  'sounds/land-1.wav': { bytes: 32, hash: 'ee55' },
  'music/tune.ogg': { bytes: 40, hash: 'ff66' },
}

describe('Bundle', () => {
  const realFetch = globalThis.fetch
  const asked: string[] = []
  beforeAll(() => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input)
      asked.push(url)
      if (url === 'https://x.test/game/assets/index.json') return Response.json({ files: FILES })
      if (url.startsWith('./assets/sprites/fairy/fairy.json')) return Response.json({ image: 'fairy.png' })
      if (url.startsWith('./assets/sprites/fairy/fairy.ktx2')) return new Response(new Uint8Array([1, 2, 3]))
      return new Response('missing', { status: 404 })
    }) as typeof fetch
  })
  afterAll(() => {
    globalThis.fetch = realFetch
  })

  test('init reads the index and keeps URLs relative to it', async () => {
    await Bundle.init('https://x.test/game/assets/index.json')
    expect(Bundle.url('music/tune.ogg')).toBe('https://x.test/game/assets/music/tune.ogg?v=ff66')
  })

  test('url appends the content hash; unknown paths throw', () => {
    Bundle.use('./assets/', FILES)
    expect(Bundle.url('sprites/fairy/fairy.ktx2')).toBe('./assets/sprites/fairy/fairy.ktx2?v=bb22')
    expect(Bundle.has('sprites/fairy/fairy.json')).toBe(true)
    expect(Bundle.has('sprites/fairy/fairy.png')).toBe(false)
    expect(() => Bundle.url('nope.ktx2')).toThrow('Asset not in the index: nope.ktx2')
  })

  test('audio by stem prefers m4a, then ogg, opus, mp3, flac, wav', () => {
    Bundle.use('./assets/', FILES)
    expect(Bundle.hasAudio('sounds/land-1')).toBe(true)
    expect(Bundle.audioUrl('sounds/land-1')).toBe('./assets/sounds/land-1.m4a?v=dd44')
    expect(Bundle.audioUrl('music/tune')).toBe('./assets/music/tune.ogg?v=ff66')
    expect(Bundle.hasAudio('sprites/fairy/fairy')).toBe(false)
    expect(() => Bundle.audioUrl('sounds/none')).toThrow('No audio file in the index for: sounds/none')
  })

  test('fetchJson and fetchBytes go through url; a failed response throws', async () => {
    Bundle.use('./assets/', FILES)
    expect(await Bundle.fetchJson<{ image: string }>('sprites/fairy/fairy.json')).toEqual({ image: 'fairy.png' })
    expect(new Uint8Array(await Bundle.fetchBytes('sprites/fairy/fairy.ktx2'))).toEqual(new Uint8Array([1, 2, 3]))
    expect(asked).toContain('./assets/sprites/fairy/fairy.json?v=aa11')
    expect(Bundle.fetchBytes('music/tune.ogg')).rejects.toThrow('Could not load music/tune.ogg (404)')
  })
})

describe('Prefs', () => {
  const store = new Map<string, string>()
  const fake = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
  const had = 'localStorage' in globalThis
  beforeAll(() => {
    if (!had) Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true })
  })
  afterAll(() => {
    if (!had) Reflect.deleteProperty(globalThis, 'localStorage')
  })

  test('bool, number, string, json, remove, with their fallbacks', () => {
    expect(Prefs.bool('fairywings.muted')).toBe(false)
    expect(Prefs.bool('fairywings.muted', true)).toBe(true)
    Prefs.setBool('fairywings.muted', true)
    expect(Prefs.bool('fairywings.muted')).toBe(true)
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
})

describe('closed (Swift a...b)', () => {
  test('keeps the Swift names; a reversed range is an error as in Swift', () => {
    expect(closed(175, 500)).toEqual({ lowerBound: 175, upperBound: 500 })
    expect(closed(14, 14)).toEqual({ lowerBound: 14, upperBound: 14 })
    expect(() => closed(2, 1)).toThrow('Range requires lowerBound <= upperBound')
    expect(() => closed(Number.NaN, 1)).toThrow()
  })

  test('set and copy reuse a kept range on the frame path', () => {
    const show = closed(0, 0)
    expect(ClosedRange.set(show, -120, 340)).toBe(show)
    expect(show).toEqual({ lowerBound: -120, upperBound: 340 })
    expect(() => ClosedRange.set(show, 5, 4)).toThrow('Range requires lowerBound <= upperBound')
    expect(show).toEqual({ lowerBound: -120, upperBound: 340 }) // untouched by the refused one
    const other = closed(1, 2)
    expect(ClosedRange.copy(show, other)).toBe(other)
    expect(other).toEqual(show)
    expect(other).not.toBe(show)
  })
})
