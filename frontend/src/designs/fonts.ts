// The fonts of own covers, and how wide a text is in them. Each file is only downloaded when a text needs it: the styles
// name one for every part of the alphabet.
import { ref } from 'vue'
import type { CoverFont } from '../../../shared/designs.ts'
import '@fontsource/abril-fatface/400.css'
import '@fontsource/bangers/400.css'
import '@fontsource/bebas-neue/400.css'
import '@fontsource/caveat/600.css'
import '@fontsource/caveat/700.css'
import '@fontsource/cinzel/600.css'
import '@fontsource/cinzel/700.css'
import '@fontsource/eb-garamond/500.css'
import '@fontsource/eb-garamond/700.css'
import '@fontsource/fredoka/500.css'
import '@fontsource/fredoka/700.css'
import '@fontsource/grenze-gotisch/500.css'
import '@fontsource/grenze-gotisch/700.css'
import '@fontsource/josefin-sans/600.css'
import '@fontsource/josefin-sans/700.css'
import '@fontsource/pacifico/400.css'
import '@fontsource/playfair-display/600.css'
import '@fontsource/playfair-display/800.css'
import '@fontsource/righteous/400.css'
import '@fontsource/special-elite/400.css'

/** Changes when a font has arrived, so that everything that was measured without it is measured again. */
const arrived = ref(0)
/** The width of each text at a size of 1. */
const widths = new Map<string, number>()
const asked = new Set<string>()

function askFor(font: CoverFont, weight: number, text: string) {
  // Letters like "é" are in the same file as all others. The rest may be in one of its own.
  const rare = [...new Set(text.replace(/[\0-\xFF]/g, ''))].sort().join('')
  const name = `${weight} 20px ${font.family.split(',')[0]}`
  if (asked.has(name + rare)) return
  asked.add(name + rare)
  if (document.fonts.check(name, `Aa${rare}`)) return
  document.fonts.load(name, `Aa${rare}`).then(
    () => {
      widths.clear()
      arrived.value++
    },
    // Without a connection, the next font in the list is used.
    () => asked.delete(name + rare),
  )
}

let pen: CanvasRenderingContext2D | null

/** The width of a text at a size of 1. It is measured again as soon as its font is loaded. */
export function widthOf(text: string, weight: number, font: CoverFont): number {
  // Only the tests have no fonts.
  if (!document.fonts) return text.length * 0.55
  void arrived.value
  askFor(font, weight, text)
  const key = `${weight} ${font.id} ${text}`
  const known = widths.get(key)
  if (known !== undefined) return known
  pen ??= document.createElement('canvas').getContext('2d')
  if (!pen) return text.length * 0.55
  pen.font = `${weight} 100px ${font.family}`
  const width = pen.measureText(text).width / 100
  if (widths.size > 5000) widths.clear()
  widths.set(key, width)
  return width
}
