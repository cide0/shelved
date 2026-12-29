<script setup lang="ts">
// The front of a book that is taken off the shelf. Without a picture, it is a plain cover in its color, and a
// circle turns on it while the picture is on its way. An unboxed or own cover goes before both.
import { computed } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { drawingOf, letteringOf, type Covered } from '../covers.ts'
import CoverLabel from './CoverLabel.vue'
import CoverLettering from './CoverLettering.vue'
import ReadingTint from './ReadingTint.vue'
import SearchingIcon from './SearchingIcon.vue'

const { book, shape } = defineProps<{
  book: Covered & Pick<Book, 'title' | 'author'>
  /** The address of the cover if it is loaded. */
  picture?: string
  /** Whether the picture is still on its way. */
  loading?: boolean
  /** Its width divided by its height. */
  shape?: number
  /** Its owner is reading it. */
  glowing?: boolean
  /** The width of the spine next to it, if it can be seen, divided by the height of the book. */
  spine?: number
}>()

const drawing = computed(() => drawingOf(book, 'front', shape))
const lettering = computed(() => letteringOf(book, 'front'))
</script>

<template>
  <div class="front" :style="{ backgroundImage: drawing }">
    <ReadingTint v-if="glowing" class="tint" :title="book.title" side="front" :shape="shape ?? 2 / 3" :before="spine" />
    <CoverLettering v-if="lettering" class="above" :lettering="lettering" />
    <CoverLabel v-else-if="drawing && book.title" class="above" :title="book.title" :author="book.author" />
    <img v-else-if="picture && !drawing" :src="picture" alt="" decoding="sync" draggable="false" />
    <div v-else-if="loading && !drawing" class="loading">
      <SearchingIcon class="icon" />
      <span>Loading cover…</span>
    </div>
    <div v-else-if="!drawing" class="texts above">
      <strong>{{ book.title }}</strong>
      <small>{{ book.author }}</small>
    </div>
  </div>
</template>

<style scoped>
.front {
  /* A slim cover becomes as wide as the pages before the book opens. Its texts stay as they are, like a picture. */
  --own-width: var(--cover-width, var(--width));

  position: absolute;
  overflow: hidden;
  isolation: isolate;
  border-radius: 0 4px 4px 0;
  background: var(--book) 0 0 / 100% 100%;
  color: var(--on-book);
}

.texts {
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(50% - var(--own-width) / 2);
  width: var(--own-width);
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
  font-size: calc(var(--own-width) * 0.112);
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.02;
  -webkit-line-clamp: var(--title-lines);
}

small {
  bottom: 6%;
  font-size: calc(var(--own-width) * 0.05);
  font-weight: 600;
  line-height: 1.4;
  -webkit-line-clamp: 2;
}

.loading {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-size: calc(var(--own-width) * 0.05);
  font-weight: 600;
  gap: 0.9em;
  inset: 0;
  transition: opacity 0.2s 0.15s;
}

/* Only after a moment, as most covers are there at once. */
@starting-style {
  .loading {
    opacity: 0;
  }
}

.icon {
  width: calc(var(--own-width) * 0.13);
  height: auto;
}

/* Always the whole cover. What it leaves free has the color of the book. */
img {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
  object-fit: contain;
  /* See ClosedBook. */
  scale: var(--filling, none);
}

/* The fold is below, as it would need a layer of its own in a list, where the foil moves. */
.tint,
.above {
  z-index: 1;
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
