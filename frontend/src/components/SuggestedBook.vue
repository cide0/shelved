<script setup lang="ts">
// A recommended book, which can go on the wishlist.
import { computed, inject, reactive } from 'vue'
import type { Suggestion } from '../../../shared/recommendations.ts'
import { addedKey, nameOf } from '../recommendations.ts'
import { useSending } from '../sending.ts'
import { addWish } from '../wishes.ts'
import BookCover from './BookCover.vue'
import GoogleLink from './GoogleLink.vue'

const { book } = defineProps<{ book: Suggestion }>()

const added = inject(addedKey, () => reactive(new Set<string>()), true)
const isAdded = computed(() => added.has(nameOf(book)))

const adding = reactive(
  useSending(() => {
    const { title, author, isbn, pages, googleId } = book
    return addWish({ title, author, isbn: isbn ?? '', pages: String(pages ?? ''), googleId }, () => added.add(nameOf(book)))
  }),
)
/** Another click does nothing, but the button keeps the focus. */
const add = () => isAdded.value || adding.send()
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
      :class="{ done: isAdded }"
      :aria-disabled="adding.sending || isAdded"
      :aria-label="isAdded ? `“${book.title}” is on your wishlist` : `Add “${book.title}” to your wishlist`"
      @click="add"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path :d="isAdded ? 'm5 12.5 4.5 4.5L19 7.5' : 'M12 5v14M5 12h14'" />
      </svg>
      {{ isAdded ? 'Added' : adding.sending ? 'Adding…' : 'Wishlist' }}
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
