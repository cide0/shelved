<script setup lang="ts">
// Shows its content as a whole at the start, and lets the user zoom and move it with the mouse or the fingers.
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { isCalm, isPhone } from '../device.ts'
import {
  changeView,
  drawingFor,
  followY,
  pinch,
  resizeView,
  shiftOf,
  viewBetween,
  wheelFactor,
  wholeView,
  type Overhang,
  type Point,
  type Sizes,
  type View,
} from '../zoom.ts'

const { grab, locked, overhang, startsAtTop } = defineProps<{
  /**
   * Asked when a press starts to move or was `held` for a moment. If something was grabbed, the
   * pointer no longer belongs to the view.
   */
  grab?: (start: PointerEvent, now: PointerEvent, held: boolean) => boolean
  /** While something else uses the mouse or the fingers. */
  locked?: boolean
  /** How far the content is drawn beyond its box. */
  overhang?: Overhang
  /** Asked with every new size: whether the content starts at the top instead of in the middle. */
  startsAtTop?: () => boolean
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

/**
 * On phones, drawing the shelf again with every step of a movement is too slow, most of all a big one. So the drawing of
 * this view is moved and enlarged instead, until it would get blurry or nothing moves any more.
 */
const drawn = shallowRef<View>()
const keepsDrawing = isPhone()
let resting: ReturnType<typeof setTimeout> | undefined
const css = ({ x, y, scale }: View) => `translate(${x}px, ${y}px) scale(${scale})`
/** What turns the drawing into the view. */
const shift = computed(() => drawn.value && view.value && shiftOf(view.value, drawn.value))

/** Called with every step of a movement. */
function keepDrawing() {
  if (!keepsDrawing) return
  if (!shift.value || shift.value.scale > 1.5 || shift.value.scale < 0.67) drawn.value = view.value
  drawSoon()
}

function drawSoon() {
  clearTimeout(resting)
  resting = setTimeout(drawAgain, 150)
}

/** Everything is sharp again. */
function drawAgain() {
  clearTimeout(resting)
  drawn.value = undefined
}

/** From the middle of a picked book to the upper end of its handle, when the view has come closer. */
const handleRoom = 134

/** Where the view was before it came closer by itself. */
let before: View | undefined

/** At least this big, books are easy to hit with a finger. */
const closeScale = 0.8

/** The last single tap, and whether the shelf was bigger than at the start when it came. */
let lastTap: { event: PointerEvent; wasClose: boolean } | undefined

function measure() {
  const size = (element: HTMLElement) => ({
    width: element.offsetWidth,
    height: element.offsetHeight,
  })
  const old = sizes
  const now = { room: size(area.value!), content: size(content.value!), overhang, atTop: startsAtTop?.() }
  if (JSON.stringify(now) === JSON.stringify(old)) return
  sizes = now
  // A flight ends at once where it was going.
  const last = target ?? view.value
  stop()
  view.value = last ? resizeView(last, old, sizes) : wholeView(sizes)
  drawAgain()
  before &&= resizeView(before, old, sizes)
  emit('change')
}

function change(from: Point, to: Point, factor?: number) {
  if (!view.value) return
  view.value = changeView(view.value, sizes, from, to, factor)
  keepDrawing()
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
/** Books change without a transition then, see ShelfBook. */
const isFlying = ref(false)

function stop() {
  if (!flight) return
  cancelAnimationFrame(flight)
  flight = target = undefined
  isFlying.value = false
  drawSoon()
}

/** If a browser needs longer for a picture, for example for a new drawing, a flight goes on from there without a jump. */
const longestStep = 34

/** Moves to another view within a moment. While something is `carried`, it changes as always. */
function fly(to: View, { then, time = 260, carried }: { then?: () => void; time?: number; carried?: boolean } = {}) {
  stop()
  target = to
  const from = view.value!
  if (keepsDrawing && !isCalm()) {
    clearTimeout(resting)
    // Only once and before anything moves, as this takes a moment.
    drawn.value = drawingFor(from, to, drawn.value ?? from, sizes, window.devicePixelRatio)
    isFlying.value = !carried
  }
  let last = performance.now()
  let passed = 0
  const step = (now: number) => {
    passed += Math.min(longestStep, Math.max(0, now - last))
    last = now
    const part = isCalm() ? 1 : Math.min(1, passed / time)
    // Exactly there at the end, as the whole view is known by its scale.
    view.value = part < 1 ? viewBetween(from, to, 1 - (1 - part) ** 3) : to
    if (part < 1) return void (flight = requestAnimationFrame(step))
    flight = target = undefined
    isFlying.value = false
    drawAgain()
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
  const point = pointOf(event)
  changeByHand(point, point, wheelFactor(event))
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
  if (other) changeByHand(...pinch(other, from, to))
  else changeByHand(from, to)
}

function release(event: PointerEvent) {
  if (!pointers.delete(event.pointerId)) return
  if (start && event.type === 'pointerup') emit('tap', start)
  endPress()
}

// These also count beside the shelf, as long as the movement started on it.
const listeners = { pointermove: move, pointerup: release, pointercancel: release }
let observer: ResizeObserver

// No box has another size then, so the observer does not notice it. This is as late as it would be.
watch(
  [() => overhang?.left, () => overhang?.top],
  () => requestAnimationFrame(() => area.value && measure()),
)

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
  drawAgain()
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
    if (view.value) view.value = wholeView(sizes)
    drawAgain()
    emit('change')
  },
  /** The same, but gently, also if something has just been added to the content. */
  flyToStart: () => {
    const from = view.value
    if (!from) return
    measure()
    before = undefined
    view.value = from
    fly(wholeView(sizes), { time: 600 })
  },
  /** Does nothing while the view is flying. */
  moveBy: (x: number, y: number) => {
    if (!flight && view.value) change({ x: 0, y: 0 }, { x, y: followY(view.value, sizes, y) })
  },
  /** On phones, where the whole shelf is small, this makes it bigger around a point of the screen. */
  comeCloser: (event: PointerEvent) => {
    if (!view.value || view.value.scale >= 0.7 || !isPhone()) return
    before ??= view.value
    const point = pointOf(event)
    const near = changeView(view.value, sizes, point, point, closeScale / view.value.scale)
    // Close to the upper edge, the handle of a picked book would be outside.
    const down = sizes.atTop ? followY(near, sizes, Math.max(0, handleRoom - point.y)) : 0
    fly({ ...near, y: near.y + down }, { carried: true })
  },
  /**
   * On phones, two quick taps on the same place make the shelf bigger there, or show all of it again. Asked with the
   * start of every tap, before it does anything else. Says whether it was the second one, which does nothing else then.
   */
  zoomByTap: (event: PointerEvent) => {
    if (!view.value || !isPhone() || event.pointerType === 'mouse') return false
    const whole = wholeView(sizes)
    const first = lastTap
    // The first tap may already have sent the view back, so what counts is how it was before.
    lastTap = { event, wasClose: (target ?? view.value).scale > whole.scale * 1.1 }
    if (!first || event.timeStamp - first.event.timeStamp > 350) return false
    if (Math.hypot(event.clientX - first.event.clientX, event.clientY - first.event.clientY) > 30) return false
    lastTap = before = undefined
    const point = pointOf(event)
    const scale = Math.max(closeScale, 2 * whole.scale)
    fly(first.wasClose ? whole : changeView(view.value, sizes, point, point, scale / view.value.scale))
    emit('change')
    return true
  },
  /** Back to where the view was before it came closer. */
  goBack: () => {
    if (before) fly(before, { then: () => (before = undefined) })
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
    <!-- With will-change, browsers enlarge a finished picture, which gets blurry. So it is not on the content itself. -->
    <div class="mover" :class="{ kept: keepsDrawing, flying: isFlying }" :style="shift && { transform: css(shift) }">
      <div ref="content" class="content" :style="view && { transform: css(drawn ?? view) }">
        <slot />
      </div>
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
  /* No colored flash of the browser over a tapped book, decoration or dog. */
  -webkit-tap-highlight-color: transparent;
}

/* Not for a finger, which has none: browsers would update the styles of all books with every tap, and again in a zoom. */
@media (hover: hover) {
  .area:active {
    cursor: grabbing;
  }
}

.mover {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
}

.kept {
  /* Its layer starts on a whole pixel with this. Otherwise, everything on it would be a bit blurry. */
  width: 1px;
  height: 1px;
  will-change: transform;
}

.content {
  position: absolute;
  top: 0;
  left: 0;
  width: max-content;
  transform-origin: 0 0;
}
</style>
