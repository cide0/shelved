<script setup lang="ts">
// The books of a section of the recommendations, or a text if there are none. At first, there are only a few, so that the
// other sections can be seen. One that is on the wishlist now, or that the user has asked a friend for, leaves the list.
import { computed, inject, nextTick, ref } from 'vue'
import type { Suggestion } from '../../../shared/recommendations.ts'
import { askedKey, clickedKey, wishOf } from '../recommendations.ts'
import AppButton from './AppButton.vue'
import GoogleNote from './GoogleNote.vue'
import SuggestedBook from './SuggestedBook.vue'

const { books } = defineProps<{ books: Suggestion[] }>()

const few = 6
const showsAll = ref(false)
const asked = inject(askedKey)!
const clicked = inject(clickedKey)!
const isGone = (book: Suggestion) => wishOf(book).isAdded || asked.has(book)
/** The one in the middle of the screen stays until it is closed. */
const left = computed(() => books.filter((book) => book === clicked.value || !isGone(book)))
const shown = computed(() => (showsAll.value ? left.value : left.value.slice(0, few)))

const root = ref<HTMLElement>()
const buttons = () => [...(root.value?.querySelectorAll<HTMLElement>('li:not(.books-leave-active) > button') ?? [])]
async function showAll() {
  showsAll.value = true
  await nextTick()
  // The button is gone, so the focus goes on at the first new book.
  buttons()[few]?.focus({ preventScroll: true })
}

/** The focus goes back to the book, or to the next one if it is gone. */
async function focusOn(place: number) {
  await nextTick()
  const all = buttons()
  ;(all[place] ?? all[place - 1])?.focus({ preventScroll: true })
}
</script>

<template>
  <p v-if="left.length === 0"><slot /></p>
  <div v-else ref="root">
    <GoogleNote v-if="shown.some(({ googleId }) => googleId)" class="google" />
    <TransitionGroup tag="ul" name="books">
      <SuggestedBook
        v-for="(book, place) in shown"
        :key="`${book.title} ${book.author}`"
        :book="book"
        :gone="isGone(book)"
        @closed="focusOn(place)"
      />
    </TransitionGroup>
    <AppButton v-if="shown.length < left.length" variant="outlined" class="more" @click="showAll">Show more</AppButton>
  </div>
</template>

<style scoped>
.google {
  margin: -6px 0 10px;
}

p {
  margin: 0;
}

ul {
  position: relative;
  display: grid;
  margin: 0;
  padding: 0;
  gap: 20px 14px;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  list-style: none;
}

/* The others move up. */
.books-move {
  transition: transform 0.3s;
}

.books-enter-active {
  transition: opacity 0.3s;
}

.books-enter-from {
  opacity: 0;
}

/* It has already faded while it was closed. */
.books-leave-active {
  position: absolute;
  visibility: hidden;
}

@media (prefers-reduced-motion: reduce) {
  .books-move,
  .books-enter-active {
    transition: none;
  }
}

.more {
  display: block;
  margin: 18px auto 0;
}

@media (max-width: 700px) {
  ul {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 359px) {
  ul {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
