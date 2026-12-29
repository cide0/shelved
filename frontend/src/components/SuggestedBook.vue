<script setup lang="ts">
// A recommended book, which can go on the wishlist.
import { reactive } from 'vue'
import type { Suggestion } from '../../../shared/recommendations.ts'
import { useSending } from '../sending.ts'
import { addWish } from '../wishes.ts'
import BookCover from './BookCover.vue'
import GoogleLink from './GoogleLink.vue'

const { book } = defineProps<{ book: Suggestion }>()

const adding = reactive(
  useSending(() => {
    const { title, author, isbn, pages, googleId } = book
    return addWish({ title, author, isbn: isbn ?? '', pages: String(pages ?? ''), googleId }, () => {})
  }),
)
/** Another click does nothing, but the button keeps the focus. */
const add = () => adding.done || adding.send()
</script>

<template>
  <li>
    <BookCover :title="book.title" :url="book.coverUrl" />
    <div class="text">
      <strong>{{ book.title }}</strong>
      <span class="author">{{ book.author }}</span>
      <small v-if="book.reason">{{ book.reason }}</small>
    </div>
    <GoogleLink v-if="book.googleId" :id="book.googleId" :title="book.title" class="google" />
    <button
      type="button"
      :class="{ done: adding.done }"
      :aria-disabled="adding.sending || adding.done"
      :aria-label="adding.done ? `“${book.title}” is on your wishlist` : `Add “${book.title}” to your wishlist`"
      @click="add"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path :d="adding.done ? 'm5 12.5 4.5 4.5L19 7.5' : 'M12 5v14M5 12h14'" />
      </svg>
      {{ adding.done ? 'Added' : adding.sending ? 'Adding…' : 'Wishlist' }}
    </button>
    <p v-if="Object.keys(adding.errors).length" role="alert">{{ Object.values(adding.errors)[0] }}</p>
  </li>
</template>

<style scoped>
/* The buttons of all books in a row are at the same height. */
li {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.text {
  display: grid;
  flex: 1;
  align-content: start;
  margin: 8px 0;
  font-size: 0.875rem;
  gap: 2px;
  line-height: 1.3;
}

strong,
.author,
small {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

small {
  -webkit-line-clamp: 3;
  color: var(--color-text-muted);
  font-size: 0.8125rem;
}

.google {
  margin-block: -8px 0;
}

button {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  border: 0;
  border-radius: 22px;
  background: var(--color-surface-hover);
  color: var(--color-text);
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 700;
  gap: 5px;
  transition: background-color 0.15s;
}

button[aria-disabled='true'] {
  cursor: default;
}

.done {
  background: none;
  color: var(--color-text-muted);
}

@media (hover: hover) {
  button:not([aria-disabled='true']):hover {
    background: color-mix(in srgb, var(--color-surface-hover), var(--color-text) 10%);
  }
}

button:not([aria-disabled='true']):active {
  background: color-mix(in srgb, var(--color-surface-hover), var(--color-text) 10%);
}

svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.5;
}

p {
  margin: 6px 0 0;
  color: var(--color-danger);
  font-size: 0.8125rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
}
</style>
