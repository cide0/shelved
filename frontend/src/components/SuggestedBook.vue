<script setup lang="ts">
// A recommended book in the list. A click takes it out, like a book from the shelf.
import { computed, inject, reactive, shallowRef, useTemplateRef } from 'vue'
import type { Book } from '../../../shared/books.ts'
import type { VisitedShelf } from '../../../shared/friends.ts'
import type { Suggestion } from '../../../shared/recommendations.ts'
import { distantLoanNews, useBorrowing, type BorrowingHere } from '../borrowing.ts'
import { loadDesigns, loadPatterns } from '../covers.ts'
import { visitShelf } from '../friends.ts'
import { askedKey, clickedKey } from '../recommendations.ts'
import { useSending } from '../sending.ts'
import BookCover from './BookCover.vue'
import OpenSuggestion from './OpenSuggestion.vue'
import ReaderStars from './ReaderStars.vue'
import SearchingIcon from './SearchingIcon.vue'

const { book, gone } = defineProps<{
  book: Suggestion
  /** It isn't recommended any more, and leaves the list once it is closed. */
  gone: boolean
}>()
const emit = defineEmits<{ closed: [] }>()

const asked = inject(askedKey)!
const clicked = inject(clickedKey)!

const cover = useTemplateRef('cover')
const opened = shallowRef<{ byKeyboard: boolean; onShelf?: { book: Book; borrowing: BorrowingHere } }>()

/**
 * A book that the user has asked for isn't recommended any more, unless they take the request back. The shelf behind this
 * window may be the one of this friend. The answer can come after the book was closed.
 */
const telling = ({ ask, isAsked }: BorrowingHere): BorrowingHere['ask'] => async (id, isAsking) => {
  const errors = await ask(id, isAsking)
  if (errors) return errors
  if (isAsked(id)) asked.add(book)
  else asked.delete(book)
  distantLoanNews.value++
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
    opened.value = { byKeyboard, onShelf: { book: onShelf, borrowing: { ...borrowing, ask: telling(borrowing) } } }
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

function putBack() {
  if (!opened.value) return
  opened.value = undefined
  if (clicked.value === book) clicked.value = undefined
  emit('closed')
}
</script>

<template>
  <li :class="{ gone: gone && opened }">
    <button type="button" aria-haspopup="dialog" :aria-busy="isLoading" @click="open">
      <span class="picture" :class="{ taken: opened, loading: isLoading }">
        <BookCover ref="cover" :title="book.title" :url="book.coverUrl" :searching="false" />
        <SearchingIcon v-if="isLoading" class="icon" />
      </span>
      <strong>{{ book.title }}</strong>
      <span class="author">{{ book.author }}</span>
      <ReaderStars v-if="book.rating" class="stars" :rating="book.rating" />
      <small v-if="book.reason">{{ book.reason }}</small>
    </button>
    <p v-if="loading.errors.form" role="alert">{{ loading.errors.form }}</p>
    <OpenSuggestion v-if="opened" :suggestion="book" :tile="cover!.$el" v-bind="opened" :gone="gone" @close="putBack" />
  </li>
</template>

<style scoped>
li {
  min-width: 0;
}

/* Behind the book in the middle of the screen. */
.gone {
  opacity: 0;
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
.stars {
  color: var(--color-text-muted);
  font-size: 0.8125rem;
}

small {
  -webkit-line-clamp: 3;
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
