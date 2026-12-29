<script setup lang="ts">
// The first page of a book. Long texts get smaller until everything fits. Only if that is not enough, the
// page scrolls.
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import type { Book } from '../../../shared/books.ts'
import type { Rating } from '../../../shared/friends.ts'
import { isbnText } from '../books.ts'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'
import LoanNote from './LoanNote.vue'
import ShownStars from './ShownStars.vue'

const { book, ratings } = defineProps<{
  book: Book
  /** Those of the user and their friends. Empty as long as they are not known. */
  ratings: Rating[]
}>()
const emit = defineEmits<{ raters: [] }>()
/** The size of the texts that fits, up to 1. Until it is known, the page finds it out. */
const size = defineModel<number>('size')

const page = useTemplateRef('page')

function fit() {
  if (size.value) return
  const { style } = page.value!
  let next = 1
  const isTooLong = () => {
    style.setProperty('--size', `${next}`)
    return page.value!.scrollHeight > page.value!.clientHeight + 1
  }
  while (isTooLong() && next > 0.5) next = Math.round(next * 100 - 5) / 100
  size.value = next
}
onMounted(fit)

/** Whether somebody else has rated the book too. The one whose stars it has is always one of the ratings. */
const hasOthers = computed(() => ratings.length > (book.rating ? 1 : 0))
/** For example "4.2". */
const average = computed(() => {
  const sum = ratings.reduce((sum, { stars }) => sum + stars, 0)
  return (Math.round((sum * 10) / ratings.length) / 10).toFixed(1)
})
watch(size, fit, { flush: 'post' })
</script>

<template>
  <div ref="page" class="first" :style="{ '--size': size ?? 1 }">
    <h2>{{ book.title }}</h2>
    <p class="author">{{ book.author }}</p>
    <button v-if="hasOthers" type="button" class="average" @click="emit('raters')">
      <ShownStars class="stars" :stars="Number(average)" />
      <!-- The stars already say the number to screen readers. -->
      <span><b aria-hidden="true">{{ average }}</b> from {{ ratings.length }} {{ ratings.length === 1 ? 'rating' : 'ratings' }}</span>
    </button>
    <ShownStars v-else-if="book.rating" class="stars" :stars="book.rating" />
    <p v-if="book.comment" class="comment">{{ book.comment }}</p>
    <div class="marks">
      <span v-if="book.timesRead" class="mark">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500" /></svg>
        Read{{ book.timesRead > 1 ? ` ${book.timesRead} times` : '' }}
      </span>
      <span v-if="book.reading === 'wanted'" class="mark not wanted">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4.5h10v15l-5-4-5 4z" /></svg>
        Want to read
      </span>
      <LoanNote v-if="book.loan" class="mark not loan" :class="{ named: book.loan.person }" :loan="book.loan" :size="24" />
      <span v-else class="mark not">{{ book.owned ? 'Owned' : 'Not owned' }}</span>
    </div>
    <div class="end">
      <span v-if="book.isbn">{{ isbnText(book.isbn) }}</span>
      <GoogleNote v-if="book.googleId"><GoogleLink :id="book.googleId" :title="book.title" /></GoogleNote>
    </div>
  </div>
</template>

<style scoped>
.first {
  /* Texts that are already small do not get much smaller. */
  --text: max(0.78, var(--size));

  display: flex;
  height: 100%;
  flex-direction: column;
  /* Room for the frame of the keyboard, which would be cut off otherwise. */
  margin: 0 -4px;
  padding: 0 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
  overflow-wrap: break-word;
  scrollbar-color: var(--color-ink-muted) transparent;
  scrollbar-width: thin;
  touch-action: pan-y;
}

.first > * {
  flex: none;
}

h2,
p {
  margin: 0;
}

h2 {
  padding-top: calc(6% * var(--size));
  font-size: calc(var(--width) * 0.088 * var(--size));
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.05;
}

.author {
  margin-top: calc(10px * var(--size));
  color: var(--color-ink-muted);
  font-size: calc(1.125rem * var(--text));
  line-height: 1.4;
}

.stars {
  --star: calc(26px * var(--text));

  margin-top: calc(26px * var(--size));
  color: var(--color-ink-accent);
}

/* On a narrow page, the text goes below the stars. */
.average {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  align-self: flex-start;
  margin-top: calc(26px * var(--size));
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: none;
  color: var(--color-ink-muted);
  cursor: pointer;
  font-size: calc(1rem * var(--text));
  gap: 2px 10px;
  line-height: 1.4;
  text-align: left;
}

.average > span {
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--color-ink-muted) 45%, transparent);
  text-underline-offset: 4px;
}

/* A little smaller, so that the line fits on a phone. */
.average > .stars {
  --star: calc(22px * var(--text));

  margin-top: 0;
}

/* Easier to hit with a finger than the text alone. Any wider, a page could be scrolled sideways. */
.average::before {
  position: absolute;
  content: '';
  inset: -11px -4px;
}

b {
  color: var(--color-ink);
}

@media (hover: hover) {
  .average:hover > span {
    text-decoration-color: currentColor;
  }
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.comment {
  margin-top: calc(14px * var(--size));
  font-size: calc(1.125rem * var(--text));
  line-height: 1.45;
  white-space: pre-line;
}

.marks {
  display: flex;
  flex-wrap: wrap;
  margin-top: calc(24px * var(--size));
  gap: 8px;
}

.mark {
  display: flex;
  height: calc(34px * var(--text));
  align-items: center;
  padding: 0 13px 0 9px;
  border-radius: 17px;
  background: var(--color-ink-accent);
  color: var(--color-text);
  font-size: calc(0.9375rem * var(--text));
  font-weight: 700;
  gap: 7px;
}

.not {
  padding: 0 13px;
  background: none;
  box-shadow: inset 0 0 0 1.5px var(--color-ink-muted);
  color: var(--color-ink);
}

.wanted {
  padding-left: 9px;
}

/* A long name takes a second line. */
.loan {
  height: auto;
  min-height: calc(34px * var(--text));
  padding-block: 4px;
  line-height: 1.15;
}

.named {
  padding-left: 5px;
}

.loan :deep([aria-hidden]) {
  background: var(--color-ink);
  color: var(--color-paper);
}

/* At the bottom of the page. */
.end {
  display: flex;
  flex-wrap: wrap-reverse;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  padding-top: calc(14px * var(--size));
  color: var(--color-ink-muted);
  column-gap: 12px;
  font-size: 0.875rem;
  line-height: 1.4;
}

.end a {
  color: var(--color-ink-accent);
}
</style>
