// The SF Symbols the SwiftUI HUD uses (`Image(systemName:)`), drawn as small inline SVGs of our own
// in the same places and sizes. Not a port: the symbols are Apple's and ship only with its systems,
// so each one here is a look-alike, sized in `em` of the font size the Swift gives it (as a symbol
// follows its font), filled with `currentColor` (the Swift `foregroundStyle`).

/** The symbols the HUD names, as the Swift spells them. */
export type SymbolName =
  | 'checkmark' | 'checkmark.double' | 'xmark' | 'chevron.down' | 'chevron.up' | 'chevron.up.chevron.down' | 'person.2.fill'
  | 'questionmark.circle.fill' | 'map.fill' | 'text.book.closed.fill' | 'tablecells' | 'character.bubble.fill'
  | 'textformat.abc' | 'checkmark.circle.fill' | 'forward.fill' | 'waveform' | 'speaker.wave.2.fill'
  | 'speaker.slash.fill' | 'music.note' | 'gauge.with.dots.needle.67percent' | 'exclamationmark.triangle.fill'
  | 'checkmark.square.fill' | 'square' | 'hand.point.up.left.fill' | 'flame.fill'

/** One drawing: its view box (drawn edge to edge by the ink), the ink's size in em of the font size,
 *  the SVG inside (`MASKID` is replaced by a unique id for the symbols that cut a hole with a mask),
 *  `pad`, the room a symbol image leaves each side of its ink, in em (measured on the iOS shots:
 *  about 0.1 em), and `frame`, the image's height when it is taller than the ink (a symbol's image
 *  is centred on the capitals, so one with ink low down stands taller in a row of text). */
type DrawingFields = { box: string; width: number; height: number; body: string; pad?: number; frame?: number }

const STROKE = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"'

const DRAWINGS: Record<SymbolName, DrawingFields> = {
  'checkmark': { box: '0 0 100 94', width: 0.95, height: 0.9, body: `<path ${STROKE} stroke-width="13" d="M7 52 L35 84 L93 7"/>` },
  'checkmark.double': {
    box: '0 0 130 94', width: 1.24, height: 0.88,
    body: `<path ${STROKE} stroke-width="12" d="M7 52 L35 84 L93 7 M37 52 L65 84 L123 7"/>`,
  },
  'xmark': { box: '0 0 100 100', width: 0.86, height: 0.86, body: `<path ${STROKE} stroke-width="12" d="M10 10 L90 90 M90 10 L10 90"/>` },
  'chevron.down': { box: '0 0 100 62', width: 0.885, height: 0.54, body: `<path ${STROKE} stroke-width="15" d="M8 8 L50 54 L92 8"/>` },
  'chevron.up': { box: '0 0 100 62', width: 0.885, height: 0.54, body: `<path ${STROKE} stroke-width="15" d="M8 54 L50 8 L92 54"/>` },
  'chevron.up.chevron.down': {
    box: '0 0 60 100', width: 0.68, height: 1, body: `<path ${STROKE} stroke-width="13" d="M7 37 L30 11 L53 37 M7 63 L30 89 L53 63"/>`,
  },
  'person.2.fill': {
    box: '0 0 130 84', width: 1.34, height: 0.875, pad: 0.17,
    body: '<circle cx="88" cy="24" r="15" fill="currentColor"/><path fill="currentColor" d="M70 50 C76 46 82 45 88 45 C108 45 124 56 124 72 C124 77 121 80 116 80 L90 80 C90 66 84 56 70 50 Z"/>'
      + '<circle cx="46" cy="22" r="18" fill="currentColor"/><path fill="currentColor" d="M6 74 C6 56 24 46 46 46 C68 46 86 56 86 74 C86 78 83 81 79 81 L13 81 C9 81 6 78 6 74 Z"/>',
  },
  'questionmark.circle.fill': {
    box: '0 0 100 100', width: 1.02, height: 1.02, pad: 0.075,
    body: '<mask id="MASKID"><rect width="100" height="100" fill="#fff"/>'
      + '<path fill="none" stroke="#000" stroke-width="11" stroke-linecap="round" d="M37 38 C37 28 44 23 51 23 C59 23 65 28 65 36 C65 44 58 47 54 51 C51 54 50 56 50 61"/>'
      + '<circle cx="50" cy="76" r="7" fill="#000"/></mask><circle cx="50" cy="50" r="48" fill="currentColor" mask="url(#MASKID)"/>',
  },
  'map.fill': {
    box: '0 0 100 90', width: 1.0, height: 0.875, frame: 1.25, pad: 0.18,
    body: '<path fill="currentColor" stroke="currentColor" stroke-width="6" stroke-linejoin="round" d="M6 16 L30 6 L30 80 L6 88 Z M37 6 L63 15 L63 88 L37 80 Z M70 15 L94 6 L94 78 L70 88 Z"/>',
  },
  'text.book.closed.fill': {
    box: '0 0 80 100', width: 0.81, height: 1, frame: 1.35, pad: 0.17,
    body: '<mask id="MASKID"><rect width="80" height="100" fill="#fff"/><path stroke="#000" stroke-width="7" stroke-linecap="round" d="M28 26 H58 M28 40 H52 M14 80 H70"/></mask>'
      + '<rect x="6" y="4" width="68" height="92" rx="12" fill="currentColor" mask="url(#MASKID)"/>',
  },
  'tablecells': {
    box: '0 0 110 84', width: 1.14, height: 0.93,
    body: `<rect x="6" y="6" width="98" height="72" rx="12" ${STROKE} stroke-width="8"/><path ${STROKE} stroke-width="7" d="M6 30 H104 M6 54 H104 M55 30 V78"/>`,
  },
  'character.bubble.fill': {
    box: '0 0 100 100', width: 1.04, height: 1.04,
    body: '<mask id="MASKID"><rect width="100" height="100" fill="#fff"/><path fill="none" stroke="#000" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" d="M33 64 L50 22 L67 64 M39 50 H61"/></mask>'
      + '<path fill="currentColor" mask="url(#MASKID)" d="M20 6 H80 C91 6 96 11 96 22 V68 C96 79 91 84 80 84 H42 L22 97 C19 99 17 98 17 95 V84 C9 83 4 77 4 68 V22 C4 11 9 6 20 6 Z"/>',
  },
  // The symbol is the letters themselves: drawn as text (see `symbol`).
  'textformat.abc': { box: '', width: 0, height: 0, body: '' },
  'checkmark.circle.fill': {
    box: '0 0 100 100', width: 0.94, height: 0.94,
    body: '<mask id="MASKID"><rect width="100" height="100" fill="#fff"/><path fill="none" stroke="#000" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" d="M29 52 L44 67 L72 33"/></mask>'
      + '<circle cx="50" cy="50" r="48" fill="currentColor" mask="url(#MASKID)"/>',
  },
  'forward.fill': {
    box: '0 0 124 70', width: 1.4, height: 0.79,
    body: '<path fill="currentColor" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M6 8 L58 35 L6 62 Z M64 8 L116 35 L64 62 Z"/>',
  },
  'waveform': {
    box: '0 0 100 100', width: 0.94, height: 1, body: `<path ${STROKE} stroke-width="7" d="M8 42 V58 M22 30 V70 M36 14 V86 M50 26 V74 M64 6 V94 M78 30 V70 M92 42 V58"/>`,
  },
  'speaker.wave.2.fill': {
    box: '0 0 124 100', width: 1.12, height: 0.88,
    body: '<path fill="currentColor" stroke="currentColor" stroke-width="6" stroke-linejoin="round" d="M8 36 H28 L56 12 V88 L28 64 H8 Z"/>'
      + `<path ${STROKE} stroke-width="8" d="M74 34 C82 44 82 56 74 66 M90 20 C106 38 106 62 90 80"/>`,
  },
  'speaker.slash.fill': {
    box: '0 0 124 100', width: 1.12, height: 0.88,
    body: '<path fill="currentColor" stroke="currentColor" stroke-width="6" stroke-linejoin="round" d="M8 36 H28 L56 12 V88 L28 64 H8 Z"/>'
      + `<path ${STROKE} stroke-width="8" d="M10 8 L104 94"/>`,
  },
  'music.note': {
    box: '0 0 70 100', width: 0.59, height: 1,
    body: '<path fill="currentColor" d="M44 6 C44 3 47 2 49 3 L62 9 C65 10 66 12 66 15 V26 C66 29 63 30 61 29 L52 25 V74 C52 87 42 96 29 96 C17 96 8 89 8 79 C8 68 18 61 30 61 C35 61 40 62 44 65 Z"/>',
  },
  'gauge.with.dots.needle.67percent': {
    box: '0 0 100 100', width: 1.02, height: 1.02,
    body: `<circle cx="50" cy="50" r="43" ${STROKE} stroke-width="8"/><path ${STROKE} stroke-width="8" d="M50 54 L70 32"/><circle cx="50" cy="54" r="8" fill="currentColor"/>`
      + '<g fill="currentColor"><circle cx="26" cy="66" r="5"/><circle cx="24" cy="46" r="5"/><circle cx="34" cy="30" r="5"/><circle cx="50" cy="24" r="5"/><circle cx="74" cy="66" r="5"/></g>',
  },
  'exclamationmark.triangle.fill': {
    box: '0 0 110 100', width: 1.12, height: 1.02,
    body: '<mask id="MASKID"><rect width="110" height="100" fill="#fff"/><path stroke="#000" stroke-width="11" stroke-linecap="round" d="M55 34 V60"/><circle cx="55" cy="77" r="7" fill="#000"/></mask>'
      + '<path fill="currentColor" stroke="currentColor" stroke-width="10" stroke-linejoin="round" mask="url(#MASKID)" d="M55 8 L104 92 H6 Z"/>',
  },
  'checkmark.square.fill': {
    box: '0 0 100 100', width: 1, height: 1,
    body: '<mask id="MASKID"><rect width="100" height="100" fill="#fff"/><path fill="none" stroke="#000" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" d="M27 52 L43 68 L73 32"/></mask>'
      + '<rect x="4" y="4" width="92" height="92" rx="20" fill="currentColor" mask="url(#MASKID)"/>',
  },
  'square': { box: '0 0 100 100', width: 1, height: 1, body: `<rect x="8" y="8" width="84" height="84" rx="18" ${STROKE} stroke-width="8"/>` },
  'hand.point.up.left.fill': {
    box: '0 0 90 100', width: 0.9, height: 1,
    body: '<path fill="currentColor" d="M20 12 C17 6 22 1 28 3 C32 4 34 7 36 11 L50 40 C52 36 57 35 61 37 C64 33 70 33 73 37 C77 35 83 37 84 43 L86 64 C88 84 76 97 58 97 C44 97 36 91 30 80 L16 56 C13 51 15 46 20 45 C25 44 28 47 31 51 L36 58 Z"/>',
  },
  'flame.fill': {
    box: '0 0 84 100', width: 0.84, height: 1,
    body: '<path fill="currentColor" d="M47 4 C52 19 46 29 56 38 C60 32 63 26 63 20 C74 30 80 44 80 58 C80 80 64 96 42 96 C20 96 4 81 4 60 C4 41 16 28 24 19 C23 28 26 35 31 39 C29 24 36 11 47 4 Z"/>',
  },
}

let masks = 0

/** The symbol in a `<span class="hud-sym …">` sized in em (set the font size on it or a parent). */
export function symbol(name: SymbolName, className = ''): HTMLSpanElement {
  const span = document.createElement('span')
  span.className = className === '' ? 'hud-sym' : `hud-sym ${className}`
  span.setAttribute('aria-hidden', 'true')
  if (name === 'textformat.abc') {
    span.classList.add('hud-sym-abc')
    span.textContent = 'Abc'
    return span
  }
  const d = DRAWINGS[name]
  const id = d.body.includes('MASKID') ? `hud-mask-${++masks}` : ''
  span.style.width = `${d.width}em`
  span.style.height = `${d.frame ?? d.height}em`
  span.style.margin = `0 ${d.pad ?? 0.1}em`
  span.innerHTML = `<svg viewBox="${d.box}" width="100%" style="height:${d.height}em">${d.body.replaceAll('MASKID', id)}</svg>`
  return span
}
