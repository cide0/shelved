// Turns the summary from Google Books, which is simple HTML, into pieces of plain text. The browser shows
// them as text only, so nothing in them can ever do anything.
import type { TextPiece } from '../../shared/books.ts'

// Much more than there is space for on the back of a book.
const maxLength = 12_000

const signs: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '',
  hellip: '…', ndash: '–', mdash: '—', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™', euro: '€', deg: '°',
  lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„', laquo: '«', raquo: '»', lsaquo: '‹', rsaquo: '›',
  szlig: 'ß', aelig: 'æ', AElig: 'Æ', oslash: 'ø', Oslash: 'Ø',
}
// Letters with an accent, such as "&eacute;".
const accents: Record<string, string> = {
  uml: '\u0308', acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', cedil: '\u0327', ring: '\u030A', caron: '\u030C',
}

const decode = (text: string): string =>
  text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi, (all, decimal, hex, name) => {
    if (name) {
      const [, letter, accent] = /^([a-z])(uml|acute|grave|circ|tilde|cedil|ring|caron)$/i.exec(name) ?? []
      return signs[name] ?? (letter ? letter + accents[accent!] : all)
    }
    const code = decimal ? Number(decimal) : parseInt(hex, 16)
    return code <= 0x10ffff ? String.fromCodePoint(code) : ''
  })

const paragraphs = /^(?:p|div|ul|ol|h[1-6]|blockquote|table)$/
const lines = /^(?:br|li|tr)$/

/** Returns nothing if there is no text in it. */
export function readSummary(html: unknown): TextPiece[] | null {
  if (typeof html !== 'string') return null
  const source = html
    .slice(0, maxLength)
    // What these contain is no text.
    .replace(/<!--.*?(?:-->|$)/gs, ' ')
    .replace(/<(script|style|template|iframe|svg|title)\b.*?(?:<\/\1\s*>|$)/gis, ' ')

  const pieces: TextPiece[] = []
  let bold = 0
  let italic = 0
  let breaks = 0
  let space = false

  function add(raw: string) {
    const text = decode(raw).replace(/\s+/g, ' ').replace(/\p{Cc}/gu, '').normalize('NFC')
    if (!text.trim()) {
      space ||= text !== ''
      return
    }
    const last = pieces.at(-1)
    // Empty lines at the beginning and several of them in a row are left out.
    const before = !last ? '' : breaks ? '\n'.repeat(Math.min(breaks, 2)) : space || text.startsWith(' ') ? ' ' : ''
    const added = before + text.trim()
    space = text.endsWith(' ')
    breaks = 0
    if (last && Boolean(last.bold) === bold > 0 && Boolean(last.italic) === italic > 0) last.text += added
    else pieces.push({ text: added, ...(bold > 0 && { bold: true }), ...(italic > 0 && { italic: true }) })
  }

  // Tags, also one that is cut off at the end. Any other "<" belongs to the text.
  for (const [, text, slash, tag] of source.matchAll(
    /((?:[^<]|<(?![/!?]?[a-z]))+)|<([/!?]?)([a-z][a-z\d]*)(?:"[^"]*(?:"|$)|'[^']*(?:'|$)|[^"'>])*(?:>|$)|</gi,
  )) {
    if (text) add(text)
    const name = tag?.toLowerCase() ?? ''
    const step = slash ? -1 : 1
    if (name === 'b' || name === 'strong') bold = Math.max(0, bold + step)
    else if (name === 'i' || name === 'em') italic = Math.max(0, italic + step)
    else if (paragraphs.test(name)) breaks = 2
    else if (lines.test(name) && !slash) breaks++
  }
  return pieces.length > 0 ? pieces : null
}
