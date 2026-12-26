<script setup lang="ts">
// The first page of a book. Long texts get smaller until everything fits. Only if that is not enough, the
// page scrolls.
import { onMounted, useTemplateRef, watch } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { isbnText } from '../books.ts'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'

defineProps<{ book: Book }>()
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
watch(size, fit, { flush: 'post' })
</script>

<template>
  <div ref="page" class="first" :style="{ '--size': size ?? 1 }">
    <h2>{{ book.title }}</h2>
    <p class="author">{{ book.author }}</p>
    <div v-if="book.rating" class="stars" role="img" :aria-label="`${book.rating} of 5 stars`">
      <svg v-for="star in 5" :key="star" viewBox="0 0 24 24" :class="{ full: star <= book.rating }">
        <path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z" />
      </svg>
    </div>
    <p v-if="book.comment" class="comment">{{ book.comment }}</p>
    <div v-if="book.timesRead || !book.owned" class="marks">
      <span v-if="book.timesRead" class="mark">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500" /></svg>
        Read{{ book.timesRead > 1 ? ` ${book.timesRead} times` : '' }}
      </span>
      <span v-if="!book.owned" class="mark not">Not owned</span>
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
  display: flex;
  margin-top: calc(26px * var(--size));
  color: var(--color-ink-accent);
  gap: 3px;
}

.stars svg {
  width: calc(26px * var(--text));
  height: calc(26px * var(--text));
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.full path {
  fill: currentColor;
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
