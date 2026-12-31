<script setup lang="ts">
// The part of a bookmark that sticks out of a book that was taken off the shelf. Its reader can pull it out, and then a
// window opens in which they change the page and the bookmark. Whoever shows it says where its lower end is.
import { computed, inject, ref } from 'vue'
import type { Bookmark } from '../../../shared/bookmarks.ts'
import { bookmarkSize } from '../bookmarks.ts'
import { markFlight } from '../opening/markFlight.ts'
import BookmarkLook from './BookmarkLook.vue'

const { page, width, head = bookmarkSize.head, pullable, covered = 0 } = defineProps<{
  bookmark: Bookmark
  /** Only its reader knows it. */
  page?: number
  width: number
  /** How much of it sticks out if it is not pulled, where the whole one is as long as in `bookmarkSize`. */
  head?: number
  pullable: boolean
  /** How much of it is still behind the cover when it is out of the pages. */
  covered?: number
}>()
const emit = defineEmits<{ open: [] }>()

const flight = inject(markFlight)!

const unit = computed(() => width / bookmarkSize.width)
/** From the pages to its lower end when it is completely out. */
const gap = computed(() => Math.min(60, 8 + covered / unit.value))
const place = computed(() => {
  const { height } = bookmarkSize
  const out = flight.out.value * (height - head + gap.value)
  const above = Math.max(0, out - (height - head))
  const pixels = (units: number) => `${units * unit.value}px`
  return {
    width: `${width}px`,
    height: pixels(Math.min(height, head + out)),
    bottom: `calc(100% + ${pixels(above)})`,
    '--unit': `${unit.value}px`,
    '--rest': pixels(gap.value - above),
  }
})

let from: { id: number; x: number; y: number; moved: boolean } | undefined
const isHeld = ref(false)

function press(event: PointerEvent) {
  if (!pullable || !event.isPrimary || event.button) return
  flight.tab = event.currentTarget as HTMLElement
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
  const way = { x: event.clientX - from.x, y: event.clientY - from.y }
  if (Math.hypot(way.x, way.y) > 6) from.moved = true
  if (from.moved) flight.drag(way)
}

function letGo(event: PointerEvent, isUp: boolean) {
  if (!from || event.pointerId !== from.id) return
  const { moved } = from
  from = undefined
  isHeld.value = false
  if (isUp && (flight.isFarOut() || !moved)) emit('open')
  else void flight.slideBack()
}

/** Only a click with the keyboard has no detail. The mouse and the fingers are followed from the start. */
function click(event: MouseEvent) {
  if (!pullable || event.detail) return
  flight.tab = event.currentTarget as HTMLElement
  emit('open')
}
</script>

<template>
  <component
    :is="pullable ? 'button' : 'div'"
    :type="pullable ? 'button' : undefined"
    class="bookmark"
    :class="{ pullable, held: isHeld, away: flight.isAway.value }"
    :style="place"
    :aria-label="pullable ? `Bookmark on page ${page}. Change the page or the bookmark` : undefined"
    :aria-hidden="pullable ? undefined : true"
    @pointerdown="press"
    @pointermove="move"
    @pointerup="letGo($event, true)"
    @pointercancel="letGo($event, false)"
    @click.stop="click"
    @keydown.enter.stop
    @keydown.space.stop
  >
    <span class="cut">
      <BookmarkLook :bookmark="flight.chosen.value ?? bookmark" :page="page" />
    </span>
    <!-- Where it is when it is just out of the pages, however the book is turned. The flight starts there. -->
    <span class="whole"><i class="corner" /><i class="corner" /><i class="corner" /><i class="corner" /></span>
  </component>
</template>

<style scoped>
.bookmark {
  position: absolute;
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

/* The rest of it is in the book. */
.cut {
  position: absolute;
  overflow: hidden;
  inset: 0;
}

/* It flies above the book. The focus comes back to it. */
.away {
  opacity: 0;
}

.whole {
  position: absolute;
  bottom: var(--rest);
  left: 0;
  width: 100%;
  height: calc(260 * var(--unit));
  pointer-events: none;
  visibility: hidden;
}

/* From the upper left one, clockwise. */
.corner {
  position: absolute;
  top: 0;
  left: 0;
}

.corner:nth-child(2),
.corner:nth-child(3) {
  left: 100%;
}

.corner:nth-child(n + 3) {
  top: 100%;
}
</style>
