<script setup lang="ts">
// Title and author of the highlighted book. It is not a part of the shelf, so it has the same size at
// every zoom. x is its middle on the screen, the rest comes from infoPlace.
import { onMounted, useTemplateRef } from 'vue'
import type { Book } from '../../../shared/books.ts'

const { room } = defineProps<{ book: Book; x: number; y: number; above: boolean; room: number }>()

const box = useTemplateRef('box')

// If it is too high, it gets wider first. Only what still doesn't fit then is cut.
onMounted(() => {
  const { style } = box.value!
  const tooHigh = () => box.value!.offsetHeight > room
  for (let width = 320; tooHigh() && width < window.innerWidth + 40; width += 40) {
    style.setProperty('--width', `${width}px`)
  }
  for (let lines = 2; tooHigh() && lines; lines--) style.setProperty('--author-lines', `${lines}`)
  for (let lines = 4; tooHigh() && lines; lines--) style.setProperty('--title-lines', `${lines}`)
})
</script>

<template>
  <Teleport to="body">
    <!-- Screen readers find both in the list of the books. -->
    <div
      ref="box"
      class="info"
      :class="{ above }"
      :style="{ '--x': `${x}px`, '--y': `${y}px` }"
      aria-hidden="true"
    >
      <p class="title">{{ book.title }}</p>
      <p class="author">{{ book.author }}</p>
    </div>
  </Teleport>
</template>

<style scoped>
.info {
  --gap: 8px;

  position: fixed;
  top: var(--y);
  left: var(--x);
  width: max-content;
  max-width: min(var(--width, 280px), 100vw - 2 * var(--gap));
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  line-height: 1.4;
  overflow-wrap: anywhere;
  pointer-events: none;
  /* In the middle of the book, but never outside of the screen. 100% is the size of the box. */
  translate: clamp(var(--gap) - var(--x), -50%, 100vw - var(--gap) - var(--x) - 100%) var(--up, 0);
}

.above {
  --up: -100%;
}

p {
  display: -webkit-box;
  overflow: hidden;
  margin: 0;
  -webkit-box-orient: vertical;
}

.title {
  font-weight: 700;
  -webkit-line-clamp: var(--title-lines, 5);
}

.author {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  -webkit-line-clamp: var(--author-lines, 3);
}
</style>
