// A design while the user is working on it: what is picked, every change, and the way back from it.
import { computed, ref, shallowRef, type UnwrapNestedRefs } from 'vue'
import {
  coverParts,
  emptyDesign,
  fittingColors,
  limits,
  maxShapes,
  spineShift,
  type Design,
  type PlacedShape,
} from '../../../shared/designs.ts'
import { coverHeight, coverWidth, type CoverPart } from '../../../shared/patterns.ts'
import { reachOf } from './reach.ts'
import { backLettering, fitLabel, frontLettering, largestLabel, spineLettering, type Titled } from './text.ts'

/** The book that the cover is for. */
export interface CoveredBook extends Titled {
  /** How thick it is in drawing units. */
  spine: number
  /** From Google Books, with the id of the edition there. */
  summary?: { text: string; googleId: string }
}

export const partNames: Record<CoverPart, string> = { back: 'Back', spine: 'Spine', front: 'Front' }

/** Where the parts are when the cover lies flat, from left to right with gaps. */
const gap = 14
export function flatPlaces(spine: number) {
  const widths = { back: coverWidth, spine, front: coverWidth }
  let x = 0
  const places = coverParts.map((part) => {
    const place = { part, x, width: widths[part] }
    x += widths[part] + gap
    return place
  })
  return { places, width: x - gap }
}

export const limit = (value: number, [min, max]: readonly [number, number]): number => Math.min(max, Math.max(min, value))
const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits
const sized = (size: number) => limit(round(size, 2), limits.size)
/** From -179 to 180 degrees. */
function angled(angle: number): number {
  const turned = Math.round(angle) % 360
  return turned > 180 ? turned - 360 : turned <= -180 ? turned + 360 : turned
}

const copy = (design: Design): Design => JSON.parse(JSON.stringify(design))
const maxSteps = 60

/** Where new shapes go, the best places first. The last ones are for long titles and summaries. */
const newPlaces: Record<CoverPart, [x: number, y: number][]> = {
  front: [
    [80, 170], [46, 208], [114, 208], [80, 140], [80, 190],
    [80, 222], [30, 222], [130, 222], [80, 18], [30, 18], [130, 18],
  ],
  spine: [[20, 30], [20, 62], [20, 90], [20, 120], [20, 150], [20, 14], [20, 232]],
  back: [
    [80, 120], [46, 60], [114, 60], [80, 190], [80, 40],
    [80, 212], [34, 212], [126, 212], [57, 204], [103, 204],
  ],
}

export function useDesigning(start: Design, book: () => CoveredBook) {
  const design = ref(start)
  /** The page begins with the part that is the furthest to the left. */
  const part = ref<CoverPart>('back')
  /** The number of the picked shape on this part, or the label with the title on the front. */
  const picked = ref<number | 'label'>()
  const past = shallowRef<Design[]>([])
  /** What was taken back, the latest at the end. */
  const future = shallowRef<Design[]>([])

  const items = computed(() => design.value[part.value].items)
  const item = computed<PlacedShape | undefined>(() =>
    typeof picked.value === 'number' ? items.value[picked.value] : undefined,
  )
  const isFull = computed(() => items.value.length >= maxShapes)
  const width = computed(() => (part.value === 'spine' ? book().spine : coverWidth))
  /** What is added to the saved x of the shapes on this part to get their place on this book. */
  const shift = computed(() => (part.value === 'spine' ? spineShift(book().spine) : 0))

  /** Remembers the design as it was, for the undo button. After a new change, there is nothing to redo. */
  function remember(was = copy(design.value)) {
    past.value = [...past.value, was].slice(-maxSteps)
    future.value = []
  }
  function change(action: () => void) {
    end()
    remember()
    action()
  }

  function undo() {
    end()
    const last = past.value.at(-1)
    if (!last) return
    past.value = past.value.slice(0, -1)
    future.value = [...future.value, copy(design.value)]
    design.value = last
    picked.value = undefined
  }
  /** Brings back what was taken back last. */
  function redo() {
    // A change that still goes on is a new one, and then nothing is left here.
    end()
    const next = future.value.at(-1)
    if (!next) return
    future.value = future.value.slice(0, -1)
    past.value = [...past.value, copy(design.value)]
    design.value = next
    picked.value = undefined
  }

  // Some changes go on for a while, such as dragging. They are one step back, and none if nothing has changed.
  const before = shallowRef<Design>()
  let going: string | undefined
  const hasChanged = () => before.value !== undefined && JSON.stringify(before.value) !== JSON.stringify(design.value)
  /** Can be called again while the change goes on. One with another name is the next step. */
  function begin(name: string) {
    if (name !== going) end()
    going = name
    before.value ??= copy(design.value)
  }
  function end() {
    if (hasChanged()) remember(before.value)
    before.value = undefined
  }
  /** As if the change that goes on had never begun. */
  function cancel() {
    if (before.value) design.value = before.value
    before.value = undefined
  }
  const canUndo = computed(() => past.value.length > 0 || hasChanged())
  const canRedo = computed(() => future.value.length > 0 && !hasChanged())

  function show(next: CoverPart, pick?: number | 'label') {
    part.value = next
    picked.value = pick
  }

  /** A place for a new shape that no other one has, and where it is not behind a text if possible. */
  function newPlace(isWide: boolean): [x: number, y: number] {
    const box = {
      front: () => labelBox.value,
      spine: () => spineLettering(design.value, book().title, book().spine).box,
      back: () => backLettering(design.value, book().summary?.text ?? '')?.box,
    }[part.value]()
    const space = part.value === 'spine' ? 0 : 14
    const places = newPlaces[part.value]
      .map(([x, y]): [number, number] => [isWide ? 80 : x, y])
      .filter(([x, y]) => !items.value.some((item) => item.x === x && item.y === y))
    const isFree = ([, y]: [number, number]) => !box || y < box.y - space || y > box.y + box.height + space
    return places.find(isFree) ?? places[0]!
  }

  function add(id: string) {
    if (isFull.value) return
    const number = items.value.length
    const reach = reachOf(id)
    const isSpine = part.value === 'spine'
    const size = isSpine
      ? Math.min(1, 34 / Math.min(reach.width, 60))
      : Math.min(1.7, 150 / reach.width, 90 / reach.height)
    const [x, y] = newPlace(reach.width > 100 && !isSpine)
    const { base } = design.value[part.value]
    change(() => items.value.push({ id, ...fittingColors(base, number), x, y, s: sized(size), r: 0 }))
    picked.value = number
  }

  function remove() {
    const index = picked.value
    if (typeof index !== 'number') return
    change(() => items.value.splice(index, 1))
    picked.value = undefined
  }

  function bringToFront() {
    const index = picked.value
    if (typeof index !== 'number') return
    change(() => items.value.push(...items.value.splice(index, 1)))
    picked.value = items.value.length - 1
  }

  function clear() {
    if (JSON.stringify(design.value) !== JSON.stringify(emptyDesign())) change(() => (design.value = emptyDesign()))
    picked.value = undefined
  }

  /** The place of the picked shape as it is seen on this book. Its middle never leaves the part. */
  function moveShape(x: number, y: number) {
    if (!item.value) return
    item.value.x = round(limit(round(x, 1), [0, width.value]) - shift.value, 2)
    item.value.y = limit(round(y, 1), [0, coverHeight])
  }
  function resizeShape(size: number) {
    if (item.value) item.value.s = sized(size)
  }
  function turnShape(angle: number) {
    if (item.value) item.value.r = angled(angle)
  }

  // The label always stays completely on the front, whatever the user does with it.
  const label = computed(() => fitLabel(design.value.label, design.value, book()))
  const labelBox = computed(() => frontLettering(design.value, book()).box)
  function setLabel(wanted: Design['label']) {
    const { x, y, s } = fitLabel(wanted, design.value, book())
    design.value.label = { x: round(x, 1), y: round(y, 1), s: round(s, 3) }
  }
  const moveLabel = (x: number, y: number) => setLabel({ ...label.value, x, y })
  /** Around its middle. `from` is the label as it was when the drag began. */
  function resizeLabel(size: number, from = label.value) {
    const height = labelBox.value.height / label.value.s
    const s = limit(size, [0.5, Math.max(0.5, largestLabel(design.value, book()))])
    setLabel({ x: from.x, y: from.y + ((from.s - s) * height) / 2, s })
  }

  /** Moves whatever is picked. */
  function nudge(x: number, y: number) {
    if (picked.value === 'label') moveLabel(label.value.x + x, label.value.y + y)
    else if (item.value) moveShape(item.value.x + shift.value + x, item.value.y + y)
  }

  /** The next shape on this part, then the title, then nothing. */
  function pickNext() {
    const all = [...items.value.keys(), ...(part.value === 'front' ? (['label'] as const) : [])]
    picked.value = picked.value === undefined ? all[0] : all[all.indexOf(picked.value) + 1]
  }

  return {
    design, part, picked, canUndo, canRedo, items, item, isFull, width, shift, label, labelBox,
    change, undo, redo, begin, end, cancel, show, add, remove, bringToFront, clear,
    moveShape, resizeShape, turnShape, moveLabel, resizeLabel, nudge, pickNext,
  }
}

export type Designing = UnwrapNestedRefs<ReturnType<typeof useDesigning>>
