<script setup lang="ts">
// The cover that is being made, laid flat: back, spine and front. The shapes and the title are dragged on it. Phones
// show one part at a time.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { placeOf, shapeSvg, spineShift } from '../../../shared/designs.ts'
import { coverHeight, type CoverPart } from '../../../shared/patterns.ts'
import { flatPlaces, type CoveredBook, type Designing } from '../designs/designing.ts'
import { reachOf } from '../designs/reach.ts'
import { backLettering, fontOf, frontLettering, googleHeight, spineLettering, type Box } from '../designs/text.ts'
import { isCalm } from '../device.ts'
import { shading } from '../spineColors.ts'
import CoverText from './CoverText.vue'

const { designing, book } = defineProps<{ designing: Designing; book: CoveredBook }>()

const id = useId()
const flat = useTemplateRef('flat')
const flatWidth = computed(() => flatPlaces(book.spine).width)

const parts = computed(() =>
  flatPlaces(book.spine).places.map((place) => {
    const { base, items } = designing.design[place.part]
    const shift = place.part === 'spine' ? spineShift(book.spine) : 0
    return {
      ...place,
      base,
      items: items.map((item) => ({
        transform: placeOf({ ...item, x: item.x + shift }),
        reach: reachOf(item.id),
        svg: shapeSvg(item, base),
      })),
      lettering: {
        front: () => frontLettering(designing.design, book),
        spine: () => spineLettering(designing.design, book.title, book.spine),
        back: () => backLettering(designing.design, book.summary?.text ?? ''),
      }[place.part](),
    }
  }),
)
const current = computed(() => parts.value.find(({ part }) => part === designing.part)!)

/** The spine looks round, like on the shelf, with its curved ends. */
const roundEnds = computed(() => {
  const { spine } = book
  const [top, bottom] = [spine * 0.11, spine * 0.05]
  return `M0 ${top}A${spine / 2} ${top} 0 0 1 ${spine} ${top}V${coverHeight - bottom}A${spine / 2} ${bottom} 0 0 1 0 ${coverHeight - bottom}Z`
})

/* What is seen */
type View = [x: number, y: number, width: number, height: number]
const view = shallowRef<View>([0, 0, 1, 1])
/** How many drawing units a pixel is wide, for everything that has the same size on every screen. */
const pixel = ref(1)
const narrow = window.matchMedia('(max-width: 860px) and (min-height: 501px)')
const isSingle = ref(narrow.matches)
const padding = 16

/** The element's width divided by its height, and how wide it is on the screen. */
let shape = 1
let onScreen = 1

function wantedView(): View {
  const [left, across] = isSingle.value ? [current.value.x, current.value.width] : [0, flatWidth.value]
  let [x, width, height] = [left - padding, across + 2 * padding, coverHeight + 2 * padding]
  if (width / height < shape) {
    x -= (height * shape - width) / 2
    width = height * shape
  } else height = width / shape
  return [x, coverHeight / 2 - height / 2, width, height]
}

function look(to: View) {
  view.value = to
  pixel.value = to[2] / onScreen
}

let frame = 0
/** To another part. */
function glide() {
  cancelAnimationFrame(frame)
  const to = wantedView()
  if (!isSingle.value || isCalm()) return look(to)
  const from = view.value
  const start = performance.now()
  const step = (now: number) => {
    const part = Math.min(1, Math.max(0, (now - start) / 320))
    const eased = 1 - (1 - part) ** 3
    look(to.map((value, i) => from[i]! + (value - from[i]!) * eased) as View)
    if (part < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}
watch(() => designing.part, glide)

function measure() {
  cancelAnimationFrame(frame)
  const { width, height } = flat.value!.getBoundingClientRect()
  isSingle.value = narrow.matches
  if (width && height) [shape, onScreen] = [width / height, width]
  look(wantedView())
}
watch(() => book.spine, measure)
const observer = new ResizeObserver(measure)
onMounted(() => {
  measure()
  observer.observe(flat.value!)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer.disconnect()
})

/* What is picked */
const frameBox = computed<(Box & { transform: string }) | undefined>(() => {
  const { x } = current.value
  if (designing.picked === 'label') return { ...designing.labelBox, transform: `translate(${x} 0)` }
  const { item } = designing
  if (!item) return
  const reach = reachOf(item.id)
  return {
    x: reach.x * item.s,
    y: reach.y * item.s,
    width: reach.width * item.s,
    height: reach.height * item.s,
    transform: `translate(${x + item.x + designing.shift} ${item.y}) rotate(${item.r})`,
  }
})
const knobs = computed(() => {
  const box = frameBox.value
  if (!box) return []
  const out = 7 * pixel.value
  const corner = (x: number, y: number) => `translate(${x} ${y}) scale(${pixel.value})`
  const size = { name: 'handle', icon: 'M-5 -5L5 5M5 0V5H0M-5 0V-5H0', transform: corner(box.x + box.width + out, box.y + box.height + out) }
  if (designing.picked === 'label') return [size]
  // The X does not turn with the shape, as it would look like a plus.
  const upright = `${corner(box.x - out, box.y - out)} rotate(${-(designing.item?.r ?? 0)})`
  return [{ name: 'kill', icon: 'M-4 -4L4 4M4 -4L-4 4', transform: upright }, size]
})

/* Dragging */
interface Drag {
  pointer: number
  /** Where it began, on the current part. */
  x: number
  y: number
  /** The shape or the label as it was then. */
  from: { x: number; y: number; s: number; r: number }
  /** Its middle then. */
  middle: number
  /** With the handle, which resizes and turns. */
  isHandle: boolean
  hasMoved: boolean
}
let drag: Drag | undefined

function pointOf({ clientX, clientY }: PointerEvent): [x: number, y: number] {
  const { left, top } = flat.value!.getBoundingClientRect()
  return [
    view.value[0] + (clientX - left) * pixel.value - current.value.x,
    view.value[1] + (clientY - top) * pixel.value,
  ]
}

function press(event: PointerEvent) {
  if (event.button || drag) return
  const target = event.target as Element
  // It belongs to the browser.
  if (target.closest('a')) return
  if (target.closest('.kill')) return designing.remove()
  const isHandle = Boolean(target.closest('.handle'))
  if (!isHandle) {
    const part = target.closest<SVGElement>('[data-part]')?.dataset.part as CoverPart | undefined
    const picked = target.closest<SVGElement>('[data-item]')?.dataset.item
    // A press beside the cover only lets go.
    if (picked === undefined) return designing.show(part ?? designing.part)
    designing.show(part!, picked === 'label' ? picked : Number(picked))
  }
  const [x, y] = pointOf(event)
  flat.value!.setPointerCapture(event.pointerId)
  const isLabel = designing.picked === 'label'
  const { label, labelBox, item, shift } = designing
  const from = isLabel ? { ...label, r: 0 } : { ...item!, x: item!.x + shift }
  drag = {
    pointer: event.pointerId, x, y, from, isHandle, hasMoved: false,
    middle: isLabel ? label.y + labelBox.height / 2 : from.y,
  }
}

const steps = [-180, -90, 0, 90, 180]

function move(event: PointerEvent) {
  if (event.pointerId !== drag?.pointer) return
  const [x, y] = pointOf(event)
  if (!drag.hasMoved && Math.hypot(x - drag.x, y - drag.y) / pixel.value < 4) return
  drag.hasMoved = true
  designing.begin('drag')
  const { from, middle } = drag
  const isLabel = designing.picked === 'label'
  if (!drag.isHandle) {
    const [toX, toY] = [from.x + x - drag.x, from.y + y - drag.y]
    // The title stays in the middle more easily.
    if (isLabel) designing.moveLabel(Math.abs(toX - 80) < 3 ? 80 : toX, toY)
    else designing.moveShape(toX, toY)
    return
  }
  const before = Math.max(1, Math.hypot(drag.x - from.x, drag.y - middle))
  const size = (from.s * Math.hypot(x - from.x, y - middle)) / before
  if (isLabel) return designing.resizeLabel(size, from)
  designing.resizeShape(size)
  const turned = Math.atan2(y - from.y, x - from.x) - Math.atan2(drag.y - from.y, drag.x - from.x)
  const angle = from.r + (turned * 180) / Math.PI
  const straight = steps.find((step) => Math.abs(((((angle - step) % 360) + 540) % 360) - 180) < 4)
  designing.turnShape(straight ?? angle)
}

function letGo(event: PointerEvent) {
  if (event.pointerId !== drag?.pointer) return
  drag = undefined
  designing.end()
}
onBeforeUnmount(() => designing.end())

const arrows: Record<string, [x: number, y: number]> = {
  ArrowLeft: [-2, 0],
  ArrowRight: [2, 0],
  ArrowUp: [0, -2],
  ArrowDown: [0, 2],
}
function pressKey(event: KeyboardEvent) {
  if ((event.target as Element).closest('a') || drag) return
  const arrow = arrows[event.key]
  if (event.key === 'Enter') designing.pickNext()
  else if (designing.picked === undefined) return
  else if (arrow) {
    // As long as the key is held, it is one step.
    if (!event.repeat) designing.end()
    designing.begin('keys')
    const far = event.shiftKey ? 5 : 1
    designing.nudge(arrow[0] * far, arrow[1] * far)
  } else if (event.key === 'Delete' || event.key === 'Backspace') designing.remove()
  else if (event.key === 'Escape') designing.picked = undefined
  else return
  event.preventDefault()
}
/** Also when the focus goes somewhere else while a key is held. */
const releaseKey = () => !drag && designing.end()

defineExpose({ focus: () => flat.value?.focus({ preventScroll: true }) })
</script>

<template>
  <svg
    ref="flat"
    class="flat"
    :viewBox="view.join(' ')"
    tabindex="0"
    role="application"
    aria-label="The cover laid flat. Click a shape or the title and drag it. With the keyboard, Enter picks the next one, the arrow keys move it, and Delete removes a shape."
    @pointerdown="press"
    @pointermove="move"
    @pointerup="letGo"
    @pointercancel="letGo"
    @keydown="pressKey"
    @keyup="releaseKey"
    @blur="releaseKey"
  >
    <defs>
      <linearGradient :id="`${id}-round`">
        <stop v-for="([offset, color, opacity], i) in shading" :key="i" :offset="`${offset}%`" :class="color" :stop-opacity="opacity" />
      </linearGradient>
      <clipPath v-for="{ part, width } in parts" :id="`${id}-${part}`" :key="part">
        <path v-if="part === 'spine'" :d="roundEnds" />
        <rect v-else :width="width" :height="coverHeight" rx="3" />
      </clipPath>
    </defs>
    <g
      v-for="{ part, x, width, base, items, lettering } in parts"
      :key="part"
      class="part"
      :data-part="part"
      :transform="`translate(${x} 0)`"
      :opacity="isSingle && part !== designing.part ? 0.35 : undefined"
    >
      <rect
        v-if="part === designing.part"
        class="current"
        :x="-5 * pixel"
        :y="-5 * pixel"
        :width="width + 10 * pixel"
        :height="coverHeight + 10 * pixel"
        :rx="3 + 5 * pixel"
        :stroke-width="3 * pixel"
      />
      <g :clip-path="`url(#${id}-${part})`">
        <rect :width="width" :height="coverHeight" :fill="base" />
        <g v-for="(item, i) in items" :key="i" class="item" :data-item="i" :transform="item.transform">
          <rect v-bind="item.reach" fill="transparent" />
          <!-- Only made of the known shapes and checked colors, see shared/designs.ts. -->
          <g v-html="item.svg" />
        </g>
        <rect
          v-if="part === 'spine'"
          class="fixed"
          :width="width"
          :height="coverHeight"
          :fill="`url(#${id}-round)`"
        />
        <g v-if="lettering" :class="part === 'front' ? 'item' : 'fixed'" :data-item="part === 'front' ? 'label' : undefined">
          <CoverText :lettering="lettering" />
          <!-- What Google asks for next to its summaries. On the book, it is in the same place. -->
          <g
            v-if="part === 'back' && book.summary"
            :transform="`translate(26 ${lettering.box.y + lettering.box.height - googleHeight})`"
          >
            <rect class="light" width="31" height="15" rx="1.6" />
            <image href="/powered-by-google.png" x="3" y="1.5" width="25" height="12" />
            <a
              :href="`https://books.google.com/books?id=${book.summary.googleId}`"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Google Books"
            >
              <rect x="33" y="-2" width="56" height="19" fill="transparent" />
              <text
                x="36"
                y="9.6"
                font-size="6.2"
                :font-weight="fontOf(designing.design).bold"
                :font-family="lettering.family"
                :fill="lettering.ink"
                :stroke="lettering.outline"
                :stroke-width="6.2 * lettering.outlineSize!"
                stroke-linejoin="round"
                paint-order="stroke"
              >Google Books</text>
            </a>
          </g>
        </g>
      </g>
    </g>
    <g v-if="frameBox" :transform="frameBox.transform">
      <rect
        v-for="line in ['outer', 'inner']"
        :key="line"
        :class="['picked', line]"
        :x="frameBox.x"
        :y="frameBox.y"
        :width="frameBox.width"
        :height="frameBox.height"
        :rx="4 * pixel"
        :stroke-width="(line === 'outer' ? 4 : 2) * pixel"
      />
      <g v-for="knob in knobs" :key="knob.name" :class="['knob', knob.name]" :transform="knob.transform">
        <circle r="23" fill="transparent" />
        <circle r="14" class="light" />
        <path :d="knob.icon" />
      </g>
    </g>
  </svg>
</template>

<style scoped>
.flat {
  display: block;
  width: 100%;
  min-height: 0;
  border-radius: 12px;
  outline-offset: -3px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.flat:focus:not(:focus-visible) {
  outline: none;
}

.dark {
  stop-color: var(--color-shadow);
}

.light {
  fill: var(--color-text);
  stop-color: var(--color-text);
}

.part {
  cursor: pointer;
}

.item {
  cursor: grab;
}

.item:active {
  cursor: grabbing;
}

.fixed {
  pointer-events: none;
}

a {
  pointer-events: auto;
  text-decoration: underline;
}

a:focus-visible {
  outline: 2px solid var(--color-accent);
}

.current {
  fill: none;
  stroke: var(--color-accent);
}

.picked {
  fill: none;
  pointer-events: none;
}

.outer {
  stroke: var(--color-on-accent);
}

.inner {
  stroke: var(--color-text);
}

.knob path {
  fill: none;
  stroke: var(--color-on-accent);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.4;
}

.handle {
  cursor: nwse-resize;
}

.kill {
  cursor: pointer;
}
</style>
