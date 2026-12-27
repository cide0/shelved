<script setup lang="ts">
// The front of a book that is taken off the shelf. Without a picture, it is a plain cover in its color. An unboxed or
// own cover goes before both.
import { computed } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { drawingOf, letteringOf, type Covered } from '../covers.ts'
import CoverLabel from './CoverLabel.vue'
import CoverLettering from './CoverLettering.vue'

const { book, shape } = defineProps<{
  book: Covered & Pick<Book, 'title' | 'author'>
  /** The address of the cover if it is loaded. */
  picture?: string
  /** Its width divided by its height. */
  shape?: number
}>()

const drawing = computed(() => drawingOf(book, 'front', shape))
const lettering = computed(() => letteringOf(book, 'front'))
</script>

<template>
  <div class="front" :style="{ backgroundImage: drawing }">
    <CoverLettering v-if="lettering" :lettering="lettering" />
    <CoverLabel v-else-if="drawing && book.title" :title="book.title" :author="book.author" />
    <img v-else-if="picture && !drawing" :src="picture" alt="" decoding="sync" draggable="false" />
    <template v-else-if="!drawing">
      <strong>{{ book.title }}</strong>
      <small>{{ book.author }}</small>
    </template>
  </div>
</template>

<style scoped>
.front {
  position: absolute;
  overflow: hidden;
  border-radius: 0 4px 4px 0;
  background: var(--book) 0 0 / 100% 100%;
  color: var(--on-book);
}

strong,
small {
  position: absolute;
  right: 9%;
  left: 11%;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  overflow-wrap: break-word;
}

strong {
  top: 8%;
  padding-bottom: 0.06em;
  font-size: calc(var(--width) * 0.112);
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.02;
  -webkit-line-clamp: var(--title-lines);
}

small {
  bottom: 6%;
  font-size: calc(var(--width) * 0.05);
  font-weight: 600;
  line-height: 1.4;
  -webkit-line-clamp: 2;
}

/* Always the whole cover. What it leaves free has the color of the book. */
img {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
  object-fit: contain;
}

/* The fold next to the spine. */
.front::after {
  --light: var(--color-text);
  --dark: var(--color-shadow);

  position: absolute;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dark) 28%, transparent),
    color-mix(in srgb, var(--light) 20%, transparent) 2.5%,
    color-mix(in srgb, var(--dark) 20%, transparent) 5%,
    color-mix(in srgb, var(--light) 7%, transparent) 7%,
    transparent 45%,
    color-mix(in srgb, var(--dark) 12%, transparent)
  );
  content: '';
  inset: 0;
}
</style>
