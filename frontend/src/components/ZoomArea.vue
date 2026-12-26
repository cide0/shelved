<script setup lang="ts">
// Shows its content as a whole or the beginning of it, and lets the user zoom and move it with the mouse or the fingers.
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { isCalm, isPhone } from '../device.ts'
import { changeView, resizeView, startView, viewBetween, type Point, type Sizes, type View } from '../zoom.ts'

const { grab, locked, startWidth } = defineProps<{
  /** How much of the content is shown at the start, from its left side. Without it, all of it. */
  startWidth?: number
  /**
   * Asked when a press starts to move or was `held` for a moment. If something was grabbed, the
   * pointer no longer belongs to the view.
   */
  grab?: (start: PointerEvent, now: PointerEvent, held: boolean) => boolean
  /** While something else uses the mouse or the fingers. */
  locked?: boolean
}>()

const emit = defineEmits<{
  /** The user has zoomed or moved the content, or the window or the content has another size. */
  change: []
  /** A click or a tap that neither moved nor zoomed the content, with the event that started it. */
  tap: [PointerEvent]
}>()

const area = useTemplateRef('area')
const content = useTemplateRef('content')
const view = shallowRef<View>()
let sizes: Sizes

/** Where the view was before it came closer by itself. */
let before: View | undefined

function measure() {
  const size = (element: HTMLElement) => ({
    width: element.offsetWidth,
    height: element.offsetHeight,
  })
  const old = sizes
  const now = { room: size(area.value!), content: size(content.value!), startWidth }
  if (JSON.stringify(now) === JSON.stringify(old)) return
  sizes = now
  stop()
  view.value = view.value ? resizeView(view.value, old, sizes) : startView(sizes)
  before &&= resizeView(before, old, sizes)
  emit('change')
}

function change(from: Point, to: Point, factor?: number) {
  if (view.value) view.value = changeView(view.value, sizes, from, to, factor)
}

/** The same, but by the user. */
function changeByHand(from: Point, to: Point, factor?: number) {
  if (factor) before = undefined
  change(from, to, factor)
  emit('change')
}

let flight: number | undefined
/** Where the flight ends. */
let target: View | undefined

function stop() {
  cancelAnimationFrame(flight ?? 0)
  flight = target = undefined
}

/** Moves to another view within a moment. */
function fly(to: View, then?: () => void, time = 260) {
  stop()
  target = to
  const from = view.value!
  const start = performance.now()
  const step = (now: number) => {
    const part = isCalm() ? 1 : Math.min(1, Math.max(0, (now - start) / time))
    view.value = viewBetween(from, to, 1 - (1 - part) ** 3)
    if (part < 1) return void (flight = requestAnimationFrame(step))
    flight = target = undefined
    then?.()
  }
  flight = requestAnimationFrame(step)
}

function pointOf(event: MouseEvent): Point {
  const { left, top } = area.value!.getBoundingClientRect()
  return { x: event.clientX - left, y: event.clientY - top }
}

function zoomWithWheel(event: WheelEvent) {
  if (locked || start) return
  stop()
  // Two fingers that pinch on a trackpad arrive as a wheel with Ctrl, in much smaller steps.
  const turned = event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)
  const point = pointOf(event)
  changeByHand(point, point, Math.exp(-Math.min(0.25, Math.max(-0.25, turned))))
}

// The pressed mouse button or the fingers on the shelf, and where they were last.
const pointers = new Map<number, Point>()
// Where a click or a tap started, until it turns out to be more than that, and its latest event.
let start: PointerEvent | undefined
let latest: PointerEvent
let timer: ReturnType<typeof setTimeout> | undefined

function endPress() {
  clearTimeout(timer)
  start = undefined
}

function press(event: PointerEvent) {
  if (event.button || locked) return
  // The mouse or a first finger: forget anything left over, so that it never counts as a pinch.
  if (event.isPrimary) pointers.clear()
  stop()
  pointers.set(event.pointerId, pointOf(event))
  endPress()
  if (pointers.size > 1) return
  start = latest = event
  timer = setTimeout(() => isGrabbed(latest, true), event.pointerType === 'mouse' ? 420 : 330)
}

function isGrabbed(now: PointerEvent, held: boolean) {
  if (!start || !grab?.(start, now, held)) return false
  pointers.clear()
  endPress()
  return true
}

function move(event: PointerEvent) {
  const from = pointers.get(event.pointerId)
  if (!from || !event.buttons) return
  latest = event
  // Nobody holds a finger completely still.
  const still = event.pointerType === 'mouse' ? 4 : 9
  if (start && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < still) return
  if (isGrabbed(event, false)) return
  endPress()
  const to = pointOf(event)
  const [other] = [...pointers].filter(([id]) => id !== event.pointerId).map(([, point]) => point)
  pointers.set(event.pointerId, to)
  if (!other) return changeByHand(from, to)
  const between = (point: Point) => ({ x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 })
  const distance = (point: Point) => Math.hypot(point.x - other.x, point.y - other.y) || 1
  changeByHand(between(from), between(to), distance(to) / distance(from))
}

function release(event: PointerEvent) {
  if (!pointers.delete(event.pointerId)) return
  if (start && event.type === 'pointerup') emit('tap', start)
  endPress()
}

// These also count beside the shelf, as long as the movement started on it.
const listeners = { pointermove: move, pointerup: release, pointercancel: release }
let observer: ResizeObserver

onMounted(() => {
  observer = new ResizeObserver(measure)
  observer.observe(area.value!)
  observer.observe(content.value!)
  for (const [name, listener] of Object.entries(listeners)) {
    window.addEventListener(name, listener as EventListener)
  }
})
onUnmounted(() => {
  observer.disconnect()
  stop()
  endPress()
  for (const [name, listener] of Object.entries(listeners)) {
    window.removeEventListener(name, listener as EventListener)
  }
})

defineExpose({
  /** Where the content is in this area, or nothing before the first measuring. */
  view,
  /** Where this area is on the screen. */
  edges: () => area.value!.getBoundingClientRect(),
  showStart: () => {
    stop()
    before = undefined
    if (view.value) view.value = startView(sizes)
    emit('change')
  },
  /** Moves gently to a part of the content at the size of the start, also if it has just been added. */
  show: (left: number, right: number) => {
    const from = view.value
    if (!from) return
    measure()
    before = undefined
    view.value = from
    const start = startView(sizes)
    const middle = start.x + ((left + right) / 2) * start.scale
    fly(changeView(start, sizes, { x: middle, y: 0 }, { x: sizes.room.width / 2, y: 0 }), undefined, 600)
  },
  /** Does nothing while the view is flying. */
  moveBy: (x: number, y: number) => {
    if (!flight) change({ x: 0, y: 0 }, { x, y })
  },
  /** On phones, where the whole shelf is small, this makes it bigger around a point of the screen. */
  comeCloser: (event: PointerEvent) => {
    if (!view.value || view.value.scale >= 0.7 || !isPhone()) return
    before ??= view.value
    const point = pointOf(event)
    fly(changeView(view.value, sizes, point, point, 0.8 / view.value.scale))
  },
  /** Back to where the view was before it came closer. */
  goBack: () => {
    if (before) fly(before, () => (before = undefined))
  },
  /**
   * Moves the first of these points of the content into the middle if none of them is visible. With a `width`, all of
   * it around the point has to be visible.
   */
  reveal: (...points: (Point & { width?: number })[]) => {
    const from = target ?? view.value
    if (!from) return
    const { room } = sizes
    const isInside = (at: number, size: number, edge: number) => at > edge && at < size - edge
    const spots = points.map(({ x, y, width = 0 }) => ({
      x: from.x + x * from.scale,
      y: from.y + y * from.scale,
      edge: Math.max(40, (width / 2) * from.scale + 8),
    }))
    const [first] = spots
    if (!first || spots.some(({ x, y, edge }) => isInside(x, room.width, edge) && isInside(y, room.height, 40))) return
    fly(changeView(from, sizes, first, { x: room.width / 2, y: room.height / 2 }))
  },
})
</script>

<template>
  <!-- Holding a finger on it opens no menu of the browser and selects nothing. -->
  <div
    ref="area"
    class="area"
    @wheel.prevent="zoomWithWheel"
    @pointerdown="press"
    @contextmenu.prevent
    @touchmove.prevent
    @dragstart.prevent
  >
    <!-- No will-change here: with it, browsers enlarge a finished picture, which gets blurry. -->
    <div
      ref="content"
      class="content"
      :style="view && { transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }"
    >
      <slot />
    </div>
  </div>
</template>

<style scoped>
.area {
  position: relative;
  /* Not hidden, as browsers would still scroll it to an element that gets the focus. */
  overflow: clip;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-user-select: none;
}

.area:active {
  cursor: grabbing;
}

.content {
  position: absolute;
  top: 0;
  left: 0;
  width: max-content;
  transform-origin: 0 0;
}
</style>
