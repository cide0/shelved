<script setup lang="ts">
// The first page of a book. It never scrolls: long texts get smaller until everything fits. Only if that is not
// enough, the comment is cut off, and a button shows all of it.
import { computed, onMounted, onUnmounted, useTemplateRef, watch } from 'vue'
import type { Book } from '../../../shared/books.ts'
import type { Rating } from '../../../shared/friends.ts'
import { isbnText } from '../books.ts'
import { findStep, wholeSteps, type Fit, type Step } from '../opening/firstPage.ts'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'
import LoanNote from './LoanNote.vue'
import ShownStars from './ShownStars.vue'

const { book, ratings } = defineProps<{
  book: Book
  /** Those of the user and their friends. Empty as long as they are not known. */
  ratings: Rating[]
}>()
const emit = defineEmits<{ raters: []; comment: [] }>()
/** How everything fits. Until it is known, the page finds it out. */
const size = defineModel<Fit>('size')

const page = useTemplateRef('page')
const comment = useTemplateRef('comment')
const end = useTemplateRef('end')
/** Everything that needs room. It may change while the page can't be seen. */
const content = computed(() => {
  const { title, author, comment, rating, timesRead, reading, owned, loan, isbn, googleId } = book
  return JSON.stringify([title, author, comment, rating, timesRead, reading, owned, loan, isbn, googleId, ratings])
})
const step = computed(() => size.value?.step ?? wholeSteps[0]!)

const styleOf = ({ size, comment, titleLines, commentLines }: Step) => ({
  '--size': `${size}`,
  '--comment': `${comment}`,
  '--title-lines': `${titleLines ?? 'none'}`,
  '--comment-lines': `${commentLines ?? 'none'}`,
})
const classesOf = ({ size, commentLines }: Step) => ({ tight: size < 0.5, cut: commentLines !== undefined })

/** Right away, as the page is measured before anybody sees it. */
function show(step: Step) {
  const { style, classList } = page.value!
  Object.entries(styleOf(step)).forEach(([name, value]) => style.setProperty(name, value))
  Object.entries(classesOf(step)).forEach(([name, isOn]) => classList.toggle(name, isOn))
}

function fit() {
  let step = findStep((step) => {
    show(step)
    // Its end is always at the bottom, or below it if there is too much above.
    return end.value!.offsetTop + end.value!.offsetHeight <= page.value!.offsetTop + page.value!.offsetHeight + 1
  })
  show(step)
  // If only the title was too long, there is nothing more to read.
  if (step.commentLines && !(comment.value && comment.value.scrollHeight > comment.value.clientHeight + 1)) {
    step = { ...step, commentLines: undefined }
    show(step)
  }
  size.value = { content: content.value, step }
}
const fitIfNew = () => size.value?.content !== content.value && fit()
onMounted(() => {
  fitIfNew()
  // Rare letters come in a file of their own, which is only loaded when they are needed.
  document.fonts?.addEventListener('loadingdone', fit)
})
onUnmounted(() => document.fonts?.removeEventListener('loadingdone', fit))
watch([size, content], fitIfNew, { flush: 'post' })

/** Whether somebody else has rated the book too. The one whose stars it has is always one of the ratings. */
const hasOthers = computed(() => ratings.length > (book.rating ? 1 : 0))
/** For example "4.2". */
const average = computed(() => {
  const sum = ratings.reduce((sum, { stars }) => sum + stars, 0)
  return (Math.round((sum * 10) / ratings.length) / 10).toFixed(1)
})
</script>

<template>
  <div ref="page" class="first" :class="classesOf(step)" :style="styleOf(step)">
    <h2>{{ book.title }}</h2>
    <p class="author">{{ book.author }}</p>
    <button v-if="hasOthers" type="button" class="average" @click="emit('raters')">
      <ShownStars class="stars" :stars="Number(average)" />
      <!-- The stars already say the number to screen readers. -->
      <span><b aria-hidden="true">{{ average }}</b> from {{ ratings.length }} {{ ratings.length === 1 ? 'rating' : 'ratings' }}</span>
    </button>
    <ShownStars v-else-if="book.rating" class="stars" :stars="book.rating" />
    <template v-if="book.comment">
      <p ref="comment" class="comment">{{ book.comment }}</p>
      <button type="button" class="more" @click="emit('comment')">Read more</button>
    </template>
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
    <div ref="end" class="end">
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
  overflow-wrap: break-word;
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
  font-size: max(1rem, var(--width) * 0.088 * var(--size));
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

/* The title and the author get their limit only if there is little room. */
.tight :is(h2, .author),
.cut .comment {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
}

/* The space at the bottom is for letters such as "g", which would be cut off otherwise. */
.tight h2 {
  margin-bottom: -0.1em;
  padding-bottom: 0.1em;
  -webkit-line-clamp: var(--title-lines);
}

.tight .author {
  -webkit-line-clamp: 2;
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

/* Easier to hit with a finger than the text alone. Any wider, it would cover the edge that turns the page. */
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
  font-size: calc(1.125rem * var(--comment));
  line-height: 1.45;
  white-space: pre-line;
}

.tight .comment {
  line-height: 1.35;
}

.cut .comment {
  -webkit-line-clamp: var(--comment-lines);
}

.more {
  position: relative;
  display: none;
  align-self: flex-start;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: none;
  color: var(--color-ink-accent);
  cursor: pointer;
  font-size: 0.8125rem;
  font-weight: 600;
  line-height: 1.4;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.cut .more {
  display: block;
}

/* Easier to hit with a finger. */
.more::before {
  position: absolute;
  content: '';
  inset: -12px -4px -14px;
}

.marks {
  display: flex;
  flex-wrap: wrap;
  margin-top: calc(24px * var(--size));
  /* The rows only get closer if there is little room. */
  gap: calc(8px * min(1, var(--size) + 0.5)) 8px;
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

.tight .end {
  font-size: 0.75rem;
}

/* As high as the picture in it. The link is still easy to hit. */
.tight .end > div {
  min-height: 38px;
}

.tight .end a {
  margin-block: -3px;
}
</style>
