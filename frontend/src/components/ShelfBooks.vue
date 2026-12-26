<script setup lang="ts">
// The books of a shelf in a simple row. This goes into OakShelf.
import { computed, shallowRef, useTemplateRef } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { bookNear, gap, infoPlace, placeBooks, type Place } from '../shelf.ts'
import BookInfo from './BookInfo.vue'
import BookSpine from './BookSpine.vue'

const { books } = defineProps<{
  books: Book[]
  /** The id of the book that was just added. */
  added?: number
}>()

const places = computed(() => placeBooks(books))

const list = useTemplateRef('list')
// The highlighted book, and where its title and author are on the screen.
const lit = shallowRef<{ book: Book; x: number } & ReturnType<typeof infoPlace>>()

/** Where the shelf is on the screen, and how big it is drawn. */
function measure() {
  const { left, top, width } = list.value!.getBoundingClientRect()
  return { left, top, scale: width / list.value!.offsetWidth }
}

function light({ book, left, width, board }: Place<Book>) {
  if (lit.value?.book.id === book.id) return
  const shelf = measure()
  lit.value = {
    book,
    x: shelf.left + (left + width / 2) * shelf.scale,
    ...infoPlace(board, shelf, window.innerHeight),
  }
}

const unlight = () => (lit.value = undefined)

// Only for the mouse. While its button is pressed, it moves the shelf.
const hover = (event: PointerEvent, place: Place<Book>) =>
  event.pointerType === 'mouse' && !event.buttons && light(place)
const leave = (event: PointerEvent) => event.pointerType === 'mouse' && unlight()

/** For fingers, which can't hover. A tap beside the books takes the highlight away. */
function tap(event: PointerEvent) {
  if (event.pointerType === 'mouse') return
  const { left, top, scale } = measure()
  const point = { x: (event.clientX - left) / scale, y: (event.clientY - top) / scale }
  const place = bookNear(places.value, point, 12 / scale)
  if (place) light(place)
  else unlight()
}

defineExpose({ tap, unlight })
</script>

<template>
  <ul ref="list" aria-label="Books">
    <!-- Each one reaches over half of the gap, so that the mouse is always over one of them. -->
    <li
      v-for="place in places"
      :key="place.book.id"
      :class="{ new: place.book.id === added, lit: place.book.id === lit?.book.id }"
      :style="{ left: `${place.left - gap / 2}px`, top: `${place.top}px`, padding: `0 ${gap / 2}px` }"
      @pointermove="hover($event, place)"
      @pointerleave="leave"
    >
      <BookSpine :book="place.book" :width="place.width" />
      <span class="hidden">{{ ` by ${place.book.author}` }}</span>
    </li>
  </ul>
  <BookInfo v-if="lit" :key="lit.book.id" v-bind="lit" />
</template>

<style scoped>
/* As big as the shelf, so that it shows where the shelf is on the screen. */
ul {
  position: absolute;
  margin: 0;
  padding: 0;
  inset: 0;
  list-style: none;
}

li {
  position: absolute;
}

.lit {
  filter: brightness(1.16);
}

.new {
  z-index: 1;
}

.new .spine {
  outline: 4px solid var(--color-accent);
  outline-offset: 3px;
}

/* The whole shelf is much smaller on phones. */
@media (max-width: 759px), (max-height: 500px) {
  .new .spine {
    outline-width: 7px;
  }
}

@media (prefers-reduced-motion: no-preference) {
  li {
    transition: filter 0.16s;
  }

  .new {
    animation: arrive 0.4s ease-out;
  }
}

@keyframes arrive {
  from {
    opacity: 0;
    translate: 0 -24px;
  }
}
</style>
