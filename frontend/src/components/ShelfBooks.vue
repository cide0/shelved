<script setup lang="ts">
// The books of a shelf in a simple row. This goes into OakShelf.
import { computed } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { placeBooks } from '../shelf.ts'

const { books } = defineProps<{
  books: Book[]
  /** The id of the book that was just added. */
  added?: number
}>()

const places = computed(() => placeBooks(books))
</script>

<template>
  <ul aria-label="Books">
    <li
      v-for="{ book, left, top, width } in places"
      :key="book.id"
      :class="{ new: book.id === added }"
      :style="{
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${book.height}px`,
        background: book.spineColor,
        color: book.textColor,
      }"
    >
      <span class="title">{{ book.title }}</span>
      <span class="hidden">{{ ` by ${book.author}` }}</span>
    </li>
  </ul>
</template>

<style scoped>
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: 8px 0;
  border-radius: 3px;
  box-shadow: 0 3px 4px color-mix(in srgb, var(--color-shadow) 55%, transparent);
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  writing-mode: vertical-rl;
}

/* From bottom to top. */
.title {
  overflow: hidden;
  max-height: 100%;
  rotate: 180deg;
  text-overflow: ellipsis;
}

.new {
  z-index: 1;
  outline: 4px solid var(--color-accent);
  outline-offset: 3px;
}

/* The whole shelf is much smaller on phones. */
@media (max-width: 759px), (max-height: 500px) {
  .new {
    outline-width: 7px;
  }
}

@media (prefers-reduced-motion: no-preference) {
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
