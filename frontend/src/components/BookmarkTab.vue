<script setup lang="ts">
// The part of a bookmark that sticks out of a book that was taken off the shelf. Its reader can pull it out, and then a
// window opens in which they change the page and the bookmark. Whoever shows it says where its lower end is.
import { computed, ref } from 'vue'
import type { Bookmark } from '../../../shared/bookmarks.ts'
import { bookmarkSize, pictureOf } from '../bookmarks.ts'

const { page, width, pullable, isOut, upwards = { x: 0, y: -1 } } = defineProps<{
  bookmark: Bookmark
  /** Only its reader knows it. */
  page?: number
  width: number
  pullable: boolean
  /** Its window is open. */
  isOut: boolean
  /** By how many pixels of the screen it moves when it is pulled out by one, as the book may be turned. */
  upwards?: { x: number; y: number }
}>()
const emit = defineEmits<{ open: [] }>()

const head = computed(() => (width * bookmarkSize.head) / bookmarkSize.width)
/** How far it is pulled out. */
const pulled = ref(0)
let from: { id: number; x: number; y: number; moved: boolean } | undefined
const isHeld = ref(false)

const out = computed(() => (isOut ? head.value * 0.7 : pulled.value))

function press(event: PointerEvent) {
  if (!pullable || !event.isPrimary || event.button) return
  from = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
  isHeld.value = true
  try {
    ;(event.currentTarget as Element).setPointerCapture(event.pointerId)
  } catch {
    // The pointer is already gone.
  }
}

function move(event: PointerEvent) {
  if (!from || event.pointerId !== from.id) return
  const [x, y] = [event.clientX - from.x, event.clientY - from.y]
  if (Math.hypot(x, y) > 6) from.moved = true
  // Seen from above or below, it looks shorter, but must not jump out at once.
  const length = Math.max(0.35, Math.hypot(upwards.x, upwards.y)) ** 2
  const way = Math.max(0, (x * upwards.x + y * upwards.y) / length)
  // It gets harder to pull towards the end.
  const most = head.value * 2
  pulled.value = most * (1 - Math.exp(-way / most))
}

function letGo(event: PointerEvent, isUp: boolean) {
  if (!from || event.pointerId !== from.id) return
  const { moved } = from
  from = undefined
  isHeld.value = false
  const isFar = pulled.value > head.value * 0.4
  pulled.value = 0
  if (isUp && (isFar || !moved)) emit('open')
}
</script>

<template>
  <!-- Only a click with the keyboard has no detail. The mouse and the fingers are followed from the start. -->
  <component
    :is="pullable ? 'button' : 'div'"
    :type="pullable ? 'button' : undefined"
    class="bookmark"
    :class="{ pullable, held: isHeld }"
    :style="{ width: `${width}px`, height: `${head + out}px`, '--unit': `${width / bookmarkSize.width}px` }"
    :aria-label="pullable ? `Bookmark on page ${page}. Change the page or the bookmark` : undefined"
    :aria-hidden="pullable ? undefined : true"
    @pointerdown="press"
    @pointermove="move"
    @pointerup="letGo($event, true)"
    @pointercancel="letGo($event, false)"
    @click.stop="pullable && !$event.detail && emit('open')"
    @keydown.enter.stop
    @keydown.space.stop
  >
    <span class="cut">
      <img :src="pictureOf(bookmark)" alt="" draggable="false" />
      <span v-if="page !== undefined" class="plate">{{ page }}</span>
    </span>
  </component>
</template>

<style scoped>
.bookmark {
  position: absolute;
  bottom: 100%;
  display: block;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  outline: none;
}

.pullable {
  cursor: grab;
  touch-action: none;
}

/* A little more than what can be seen, for fingers. */
.pullable::before {
  position: absolute;
  content: '';
  inset: -14px -12px 0;
}

.held {
  cursor: grabbing;
}

.pullable:focus-visible .cut {
  outline: 3px solid var(--color-accent);
  outline-offset: 2px;
}

/* The rest of it is in the book. On the way from the shelf, ClosedBook cuts it off somewhere else. */
.cut {
  position: absolute;
  overflow: hidden;
  clip-path: var(--cut, none);
  inset: 0 0 calc(-1 * var(--deeper, 0px));
}

img {
  position: absolute;
  top: 0;
  left: 0;
  display: block;
  width: 100%;
}

.plate {
  position: absolute;
  top: calc(80 * var(--unit));
  left: calc(6 * var(--unit));
  width: calc(48 * var(--unit));
  height: calc(26 * var(--unit));
  border-radius: calc(6 * var(--unit));
  background: var(--color-surface);
  box-shadow: 0 0 0 calc(1.5 * var(--unit)) var(--color-text);
  color: var(--color-text);
  font-size: calc(18 * var(--unit));
  font-variant-numeric: tabular-nums;
  font-weight: 800;
  line-height: calc(26 * var(--unit));
  text-align: center;
}

@media (prefers-reduced-motion: no-preference) {
  .bookmark:not(.held) {
    transition: height 0.32s cubic-bezier(0.2, 0.8, 0.3, 1.3);
  }
}
</style>
