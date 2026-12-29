<script setup lang="ts">
// The front of a book as a small picture, as wide as the element around it.
import type { Book } from '../../../shared/books.ts'
import { colorsOf, type Covered } from '../covers.ts'
import BookFront from './BookFront.vue'

defineProps<{
  book: Covered & Pick<Book, 'title' | 'author' | 'spineColor' | 'textColor'>
  picture?: string
  /** Whether the picture is still on its way. */
  loading?: boolean
  /** Its owner is reading it. */
  glowing?: boolean
}>()
</script>

<template>
  <!-- What it shows is always next to it as a text too. -->
  <span class="cover" aria-hidden="true">
    <BookFront
      class="front"
      :book="book"
      :picture="picture"
      :loading="loading"
      :glowing="glowing"
      :style="{ '--book': colorsOf(book).ground, '--on-book': colorsOf(book).ink }"
    />
  </span>
</template>

<style scoped>
.cover {
  position: relative;
  display: block;
  border-radius: 9% 5px 5px 9% / 2.6% 5px 5px 2.6%;
  aspect-ratio: 2 / 3;
  box-shadow: 0 6px 14px color-mix(in srgb, var(--color-shadow) 45%, transparent);
  container-type: inline-size;
}

/* The same as on a book that is taken off the shelf, only smaller. */
.front {
  --width: 100cqw;
  --title-lines: 6;

  border-radius: inherit;
  inset: 0;
}

/* Otherwise, nobody would recognize a cover that is so small below all the colors. */
.front :deep(.tint) {
  --coarse: 2;

  opacity: 0.78;
}
</style>
