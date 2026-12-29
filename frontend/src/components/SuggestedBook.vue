<script setup lang="ts">
// A recommended book in the list. A click takes it out, like a book from the shelf.
import { computed, inject, nextTick, reactive, shallowRef, useTemplateRef } from 'vue'
import type { Book } from '../../../shared/books.ts'
import type { VisitedShelf } from '../../../shared/friends.ts'
import type { Suggestion } from '../../../shared/recommendations.ts'
import { distantLoanNews, useBorrowing, type BorrowingHere } from '../borrowing.ts'
import { loadDesigns, loadPatterns } from '../covers.ts'
import { visitShelf } from '../friends.ts'
import { clickedKey, wishingKey } from '../recommendations.ts'
import { useSending } from '../sending.ts'
import BookCover from './BookCover.vue'
import OpenSuggestion from './OpenSuggestion.vue'
import ReaderStars from './ReaderStars.vue'
import SearchingIcon from './SearchingIcon.vue'

const { book } = defineProps<{ book: Suggestion }>()

const wish = inject(wishingKey)!(book)
const clicked = inject(clickedKey)!

const button = useTemplateRef('button')
const cover = useTemplateRef('cover')
const opened = shallowRef<{ byKeyboard: boolean; onShelf?: { book: Book; borrowing: BorrowingHere } }>()

/** The shelf behind this window may be the one of this friend. The answer can come after the book was closed. */
const tellShelf = (ask: BorrowingHere['ask']): BorrowingHere['ask'] => async (...request) => {
  const errors = await ask(...request)
  if (!errors) distantLoanNews.value++
  return errors
}

let byKeyboard = false
/** Everything about the book of a friend is only on their shelf. */
const loading = reactive(
  useSending(async () => {
    const { owner, book: id } = book.onShelf!
    let shelf: VisitedShelf | undefined
    const errors = await visitShelf(String(owner), (found) => (shelf = found))
    const gone = { form: 'This book isn’t on your friend’s shelf any more.' }
    if (!shelf) return errors?.shelf ? gone : errors
    const onShelf = shelf.books.find((other) => other.id === id)
    if (!onShelf) return gone
    // It has its unboxed or own cover from the start.
    if (onShelf.cover) await ('design' in onShelf.cover ? loadDesigns() : loadPatterns())
    if (clicked.value !== book) return
    const borrowing = useBorrowing()
    borrowing.set(shelf.borrowing)
    opened.value = { byKeyboard, onShelf: { book: onShelf, borrowing: { ...borrowing, ask: tellShelf(borrowing.ask) } } }
  }),
)
const isLoading = computed(() => loading.sending && clicked.value === book)

function open(event: MouseEvent) {
  if (opened.value) return
  // Only a click with the keyboard has no detail.
  byKeyboard = !event.detail
  clicked.value = book
  if (book.onShelf) void loading.send()
  else opened.value = { byKeyboard }
}

async function putBack() {
  opened.value = undefined
  await nextTick()
  button.value?.focus({ preventScroll: true })
}
</script>

<template>
  <li>
    <button ref="button" type="button" aria-haspopup="dialog" :aria-busy="isLoading" @click="open">
      <span class="picture" :class="{ taken: opened, loading: isLoading }">
        <BookCover ref="cover" :title="book.title" :url="book.coverUrl" :searching="false" />
        <SearchingIcon v-if="isLoading" class="icon" />
      </span>
      <strong>{{ book.title }}</strong>
      <span class="author">{{ book.author }}</span>
      <ReaderStars v-if="book.rating" class="stars" :rating="book.rating" />
      <small v-if="book.reason">{{ book.reason }}</small>
      <span v-if="wish.done" class="added">
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
        On your wishlist
      </span>
    </button>
    <p v-if="loading.errors.form" role="alert">{{ loading.errors.form }}</p>
    <OpenSuggestion v-if="opened" :suggestion="book" :tile="cover!.$el" v-bind="opened" @close="putBack" />
  </li>
</template>

<style scoped>
li {
  min-width: 0;
}

/* The background for the mouse is a little larger than the tile, so that nothing touches its edge. */
button {
  display: grid;
  width: calc(100% + 12px);
  align-content: start;
  padding: 6px;
  border: 0;
  border-radius: 10px;
  margin: -6px;
  background: none;
  color: inherit;
  cursor: pointer;
  font-size: 0.875rem;
  gap: 2px;
  grid-template-columns: minmax(0, 1fr);
  line-height: 1.3;
  text-align: left;
  transition: background-color 0.15s;
}

button:focus-visible {
  outline-offset: 0;
}

button:active {
  background: var(--color-surface-hover);
}

@media (hover: hover) {
  button:hover:not(:active) {
    background: var(--color-surface-raised);
  }
}

.picture {
  position: relative;
  display: block;
  margin-bottom: 6px;
}

/* It is the book in the middle of the screen now. */
.taken {
  visibility: hidden;
}

.picture > :first-child {
  transition: opacity 0.2s;
}

.loading > :first-child {
  opacity: 0.35;
}

.icon {
  position: absolute;
  inset: 0;
  margin: auto;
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

small,
.stars,
.added {
  color: var(--color-text-muted);
  font-size: 0.8125rem;
}

small {
  -webkit-line-clamp: 3;
}

.added {
  display: flex;
  gap: 4px;
}

/* In the middle of the first line. */
.added svg {
  flex: none;
  margin-top: 1.5px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.5;
}

p {
  margin: 10px 0 0;
  color: var(--color-danger);
  font-size: 0.8125rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  button,
  .picture > :first-child {
    transition: none;
  }
}
</style>
