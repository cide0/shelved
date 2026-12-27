<script setup lang="ts">
// A book that shows a new cover from the front and both sides, in the box or after it was made.
import { computed } from 'vue'
import type { Book } from '../../../shared/books.ts'
import type { BoughtCover } from '../../../shared/shop.ts'
import { colorsOf } from '../covers.ts'
import { bookWidth } from '../shelf.ts'
import BookFront from './BookFront.vue'
import RoundSpine from './RoundSpine.vue'

const { cover, title = '', author = '' } = defineProps<{
  cover: BoughtCover
  /** Without them, there is no label on it. */
  title?: string
  author?: string
}>()

const size = { width: 172, height: 258 }
const book = computed(() => {
  // The colors are only needed until the pattern can be drawn.
  const plain = { cover, pages: null, height: 180, spineColor: '', textColor: '' }
  return { ...plain, title, author } satisfies Partial<Book>
})
const scale = size.height / 180
const thickness = bookWidth(null) * scale
const colors = computed(() => colorsOf(book.value))
</script>

<template>
  <div
    class="book"
    :style="{
      '--width': `${size.width}px`,
      '--thickness': `${thickness}px`,
      '--book': colors.ground,
      '--on-book': colors.ink,
      width: `${size.width}px`,
      height: `${size.height}px`,
    }"
  >
    <div class="turning">
      <i class="pages"></i>
      <BookFront class="front" :book="book" />
      <!-- Without a title, as it would be too small to read. -->
      <RoundSpine class="spine" :book="{ ...book, title: '' }" :width="bookWidth(null)" :scale="scale" :title-size="14" />
    </div>
  </div>
</template>

<style scoped>
.book {
  /* The box shows it much smaller, where gaps in the spine could be seen otherwise. */
  --lap: 2px;

  perspective: 1100px;
}

.turning {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
}

.front {
  backface-visibility: hidden;
  inset: 0;
  transform: translateZ(calc(var(--thickness) / 2));
}

.spine {
  position: absolute;
  top: 0;
  left: calc((var(--width) - var(--thickness)) / 2);
  transform: rotateY(-90deg) translateZ(calc(var(--width) / 2));
}

.pages {
  position: absolute;
  top: 4px;
  left: calc((var(--width) - var(--thickness)) / 2 + 1px);
  width: calc(var(--thickness) - 2px);
  height: calc(100% - 8px);
  backface-visibility: hidden;
  background: repeating-linear-gradient(90deg, var(--color-paper) 0 2px, var(--color-paper-edge) 2px 3px);
  transform: rotateY(90deg) translateZ(calc(var(--width) / 2 - 4px));
}

@media (prefers-reduced-motion: no-preference) {
  .swaying .turning {
    animation: sway 7s ease-in-out infinite;
  }
}

@keyframes sway {
  30% {
    transform: rotateY(38deg);
  }
  72% {
    transform: rotateY(-30deg);
  }
}
</style>
