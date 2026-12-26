import { allChances, prizes, type Prize } from '../../../shared/wheel.ts'

/** The part of the wheel that belongs to a prize, as wide as its chance. In degrees clockwise from the top. */
export interface Field {
  prize: Prize
  start: number
  end: number
}

let end = 0
export const fields: Field[] = prizes.map((prize) => {
  const start = end
  end += (prize.chance / allChances) * 360
  return { prize, start, end }
})

/** The wheel starts with the middle of the first field at the top. */
export const startAngle = -fields[0]!.end / 2

const turns = (degrees: number) => ((degrees % 360) + 360) % 360

/** Which field is at this many degrees from the top of the wheel. */
export function fieldAt(degrees: number): number {
  const index = fields.findIndex(({ end }) => turns(degrees) < end)
  return index < 0 ? fields.length - 1 : index
}

/** Where the wheel stops when it turns on from an angle: at a random spot in the field, clear of its edges. */
export function landingAngle(from: number, prize: Prize): number {
  const field = fields.find((each) => each.prize === prize)!
  const width = field.end - field.start
  const margin = Math.min(2.5, width * 0.2)
  const spot = field.start + margin + Math.random() * (width - 2 * margin)
  const rounds = 5 + Math.floor(Math.random() * 2)
  return from + rounds * 360 + turns(-(from + spot))
}

/** A place on the wheel, whose middle is at 0, 0. */
export function placeAt(radius: number, degrees: number) {
  const angle = ((degrees - 90) * Math.PI) / 180
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) }
}

/** The outline of a field for an SVG path. */
export function outline({ start, end }: Field): string {
  const [from, to] = [start, end].map((degrees) => {
    const { x, y } = placeAt(92, degrees)
    return `${x.toFixed(2)} ${y.toFixed(2)}`
  })
  return `M0 0 L${from} A92 92 0 ${end - start > 180 ? 1 : 0} 1 ${to} Z`
}
