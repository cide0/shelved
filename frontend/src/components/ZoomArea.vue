<script setup lang="ts">
// Shows its content as a whole, and lets the user zoom and move it with the mouse or the fingers.
import { onMounted, onUnmounted, shallowRef, useTemplateRef, watch } from 'vue'
import { changeView, resizeView, wholeView, type Point, type Sizes, type View } from '../zoom.ts'

const emit = defineEmits<{
  /** The content is now somewhere else or has another size. */
  change: []
  /** A click or a tap that neither moved nor zoomed the content, with the event that started it. */
  tap: [PointerEvent]
}>()

const area = useTemplateRef('area')
const content = useTemplateRef('content')
const view = shallowRef<View>()
let sizes: Sizes
watch(view, () => emit('change'))

function measure() {
  const size = (element: HTMLElement) => ({
    width: element.offsetWidth,
    height: element.offsetHeight,
  })
  const before = sizes
  sizes = { room: size(area.value!), content: size(content.value!) }
  view.value = view.value ? resizeView(view.value, before, sizes) : wholeView(sizes)
}

function change(from: Point, to: Point, factor?: number) {
  if (view.value) view.value = changeView(view.value, sizes, from, to, factor)
}

function pointOf(event: MouseEvent): Point {
  const { left, top } = area.value!.getBoundingClientRect()
  return { x: event.clientX - left, y: event.clientY - top }
}

function zoomWithWheel(event: WheelEvent) {
  // Two fingers that pinch on a trackpad arrive as a wheel with Ctrl, in much smaller steps.
  const turned = event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)
  const point = pointOf(event)
  change(point, point, Math.exp(-Math.min(0.25, Math.max(-0.25, turned))))
}

// The pressed mouse button or the fingers on the shelf, and where they were last.
const pointers = new Map<number, Point>()
// Where a click or a tap started, until it turns out to be more than that.
let start: PointerEvent | undefined

function press(event: PointerEvent) {
  if (event.button) return
  // The mouse or a first finger: forget anything left over, so that it never counts as a pinch.
  if (event.isPrimary) pointers.clear()
  pointers.set(event.pointerId, pointOf(event))
  start = pointers.size === 1 ? event : undefined
}

function move(event: PointerEvent) {
  const from = pointers.get(event.pointerId)
  if (!from || !event.buttons) return
  // Nobody holds a finger completely still.
  const still = event.pointerType === 'mouse' ? 4 : 9
  if (start && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < still) return
  start = undefined
  const to = pointOf(event)
  const [other] = [...pointers].filter(([id]) => id !== event.pointerId).map(([, point]) => point)
  pointers.set(event.pointerId, to)
  if (!other) return change(from, to)
  const between = (point: Point) => ({ x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 })
  const distance = (point: Point) => Math.hypot(point.x - other.x, point.y - other.y) || 1
  change(between(from), between(to), distance(to) / distance(from))
}

function release(event: PointerEvent) {
  if (!pointers.delete(event.pointerId)) return
  if (start && event.type === 'pointerup') emit('tap', start)
  start = undefined
}

// These also count beside the shelf, as long as the movement started on it.
const listeners = { pointermove: move, pointerup: release, pointercancel: release }
let observer: ResizeObserver

onMounted(() => {
  observer = new ResizeObserver(measure)
  observer.observe(area.value!)
  for (const [name, listener] of Object.entries(listeners)) {
    window.addEventListener(name, listener as EventListener)
  }
})
onUnmounted(() => {
  observer.disconnect()
  for (const [name, listener] of Object.entries(listeners)) {
    window.removeEventListener(name, listener as EventListener)
  }
})

defineExpose({
  showWhole: () => {
    if (view.value) view.value = wholeView(sizes)
  },
})
</script>

<template>
  <div ref="area" class="area" @wheel.prevent="zoomWithWheel" @pointerdown="press">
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
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  user-select: none;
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
