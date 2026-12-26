<script setup lang="ts">
// The spine of a book as it is seen on the shelf: rounded, with the title from bottom to top.
import { onMounted, ref, useTemplateRef } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { titleSize } from '../shelf.ts'

const { book } = defineProps<{ book: Book; width: number }>()

const title = useTemplateRef('title')
const size = ref(14)

function fitTitle() {
  // Also counts what is cut off.
  const length = title.value?.scrollHeight ?? 0
  size.value = titleSize((length * 14) / size.value, book.height)
}

onMounted(() => {
  fitTitle()
  // Until the font is loaded, the titles have the width of another one.
  void document.fonts?.ready.then(fitTitle)
})
</script>

<template>
  <div
    class="spine"
    :style="{
      '--width': `${width}px`,
      height: `${book.height}px`,
      backgroundColor: book.spineColor,
      color: book.textColor,
    }"
  >
    <span ref="title" :style="{ fontSize: `${size}px` }">{{ book.title }}</span>
  </div>
</template>

<style scoped>
.spine {
  --dark: var(--color-shadow);
  --light: var(--color-text);
  --top: calc(var(--width) * 0.11);
  --bottom: calc(var(--width) * 0.05);

  display: flex;
  overflow: hidden;
  width: var(--width);
  align-items: center;
  justify-content: flex-end;
  padding: 8px 0;
  border-radius: 50% / var(--top) var(--top) var(--bottom) var(--bottom);
  background-image: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dark) 52%, transparent),
    color-mix(in srgb, var(--dark) 20%, transparent) 9%,
    color-mix(in srgb, var(--light) 10%, transparent) 22%,
    color-mix(in srgb, var(--light) 30%, transparent) 36%,
    color-mix(in srgb, var(--light) 10%, transparent) 50%,
    color-mix(in srgb, var(--dark) 6%, transparent) 66%,
    color-mix(in srgb, var(--dark) 30%, transparent) 88%,
    color-mix(in srgb, var(--dark) 58%, transparent)
  );
  box-shadow: 0 3px 4px color-mix(in srgb, var(--color-shadow) 55%, transparent);
  font-weight: 700;
  line-height: 1.25;
  text-orientation: sideways;
  white-space: nowrap;
  writing-mode: vertical-rl;
}

/* From bottom to top. */
span {
  overflow: hidden;
  max-height: 100%;
  rotate: 180deg;
  text-overflow: ellipsis;
  /* Otherwise a browser may round the width of each letter, and a smaller title is not shorter. */
  text-rendering: geometricPrecision;
}
</style>
