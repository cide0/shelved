// How far each shape reaches around its middle, for the frame around it and for its picture on a button.
import { shapes } from '../../../shared/designs.ts'
import type { Box } from './text.ts'

let known: Map<string, Box> | undefined

/** Measured only once, by the browser itself. */
function measure(): Map<string, Box> {
  const ruler = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  ruler.style.cssText = 'position: absolute; overflow: hidden; width: 0; height: 0'
  document.body.append(ruler)
  const reach = new Map(
    shapes.map(({ id, draw }): [string, Box] => {
      ruler.innerHTML = `<g>${draw('#000000', '#000000', '#000000')}</g>`
      const group = ruler.firstElementChild as SVGGElement
      // Only the tests can't measure anything.
      if (!group.getBBox) return [id, { x: -24, y: -24, width: 48, height: 48 }]
      const { x, y, width, height } = group.getBBox()
      const lines = [...ruler.querySelectorAll('[stroke-width]')].map((line) => Number(line.getAttribute('stroke-width')))
      const edge = Math.max(0, ...lines) / 2 + 1
      return [id, { x: x - edge, y: y - edge, width: width + edge * 2, height: height + edge * 2 }]
    }),
  )
  ruler.remove()
  return reach
}

export const reachOf = (id: string): Box => (known ??= measure()).get(id)!
