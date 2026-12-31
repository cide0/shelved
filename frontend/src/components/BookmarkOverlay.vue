<script setup lang="ts">
// The bookmark that the user has pulled out of a book: the page on it can be changed, and so can the bookmark itself.
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { bookmarkNames, exclusiveBookmarks, type Bookmark } from '../../../shared/bookmarks.ts'
import type { Book } from '../../../shared/books.ts'
import { bookProgress, loadBookmarks, ownBookmarks, pictureOf, usable } from '../bookmarks.ts'
import AppOverlay from './AppOverlay.vue'
import BookmarkChoice from './BookmarkChoice.vue'
import PageStepper from './PageStepper.vue'

const { book } = defineProps<{ book: Book }>()
const emit = defineEmits<{ close: [] }>()

const progress = inject(bookProgress)!
const page = computed(() => progress.pageOf(book))
const share = computed(() => (book.pages ? Math.round((page.value / book.pages) * 100) : undefined))

const problem = ref<string>()
onMounted(async () => (problem.value = (await loadBookmarks())?.form))
onBeforeUnmount(() => void progress.finish(book))

/** What was clicked last, until it is saved. */
const chosen = ref<Bookmark>()
const shown = computed(() => chosen.value ?? book.bookmark!)
async function choose(bookmark: Bookmark | undefined) {
  if (!bookmark) return
  chosen.value = bookmark
  await progress.setBookmark(book, bookmark)
  if (chosen.value === bookmark) chosen.value = undefined
}
</script>

<template>
  <AppOverlay title="Your bookmark" @close="emit('close')">
    <div class="content">
      <div class="scene">
        <div :key="shown" class="bookmark"><img :src="pictureOf(shown)" alt="" draggable="false" /></div>
        <PageStepper class="stepper" :page="page" :pages="book.pages" bare @change="progress.turnTo(book, $event)" />
        <div class="paper" aria-hidden="true" />
      </div>
      <p class="where" role="status">
        <template v-if="book.pages">Page {{ page }} of {{ book.pages }} <span>· {{ share }}%</span></template>
        <template v-else>Page {{ page }}</template>
      </p>
      <p v-if="progress.errors.value[book.id] ?? problem" class="error" role="alert">
        {{ progress.errors.value[book.id] ?? problem }}
      </p>
      <section v-if="ownBookmarks">
        <h3>Bookmark for this book</h3>
        <BookmarkChoice
          label="Bookmark for this book"
          short
          :options="usable"
          :usable="usable"
          :model-value="shown"
          @update:model-value="choose"
        />
        <p v-if="ownBookmarks.won.length < exclusiveBookmarks.length" class="note">
          {{ exclusiveBookmarks.length - ownBookmarks.won.length }} exclusive ones are still waiting for you on the Wheel of Fortune.
        </p>
      </section>
      <p class="hidden">{{ bookmarkNames[shown] }}</p>
    </div>
  </AppOverlay>
</template>

<style scoped>
.content {
  display: grid;
  gap: 14px;
  grid-template-columns: minmax(0, 1fr);
}

/* 60 of these are the width of the bookmark. */
.scene {
  --unit: 2px;

  position: relative;
  overflow: hidden;
  height: calc(132 * var(--unit));
  border-radius: 12px;
  background: radial-gradient(
    circle at 50% 45%,
    color-mix(in srgb, var(--color-accent) 26%, var(--color-background)),
    var(--color-background) 72%
  );
}

.bookmark {
  position: absolute;
  top: calc(6 * var(--unit));
  left: calc(50% - 30 * var(--unit));
  width: calc(60 * var(--unit));
  filter: drop-shadow(0 8px 14px color-mix(in srgb, var(--color-shadow) 60%, transparent));
}

img {
  display: block;
  width: 100%;
}

/* The number is on the bookmark, with a button on each side of it. */
.stepper {
  position: absolute;
  top: calc(86 * var(--unit));
  left: 50%;
  gap: 34px;
  translate: -50%;
}

.stepper :deep(.number) {
  width: 84px;
  height: 48px;
  border: 3px solid var(--color-text);
  background: var(--color-surface);
  font-size: 1.5rem;
  font-weight: 800;
}

.stepper :deep(.step) {
  width: 48px;
  height: 48px;
}

/* The upper edge of the pages from which it was pulled out. */
.paper {
  --shade: hsl(from var(--color-oak-dark) h 67% 9% / 0.5);

  position: absolute;
  bottom: 0;
  height: calc(9 * var(--unit));
  background:
    linear-gradient(90deg, var(--shade), transparent 12px calc(100% - 12px), var(--shade)),
    repeating-linear-gradient(0deg, var(--color-paper) 0 2px, var(--color-paper-edge) 2px 3px);
  inset-inline: 0;
}

h3,
p {
  margin: 0;
}

h3 {
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
}

.where {
  font-size: 1.125rem;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  text-align: center;
}

.where span,
.note {
  color: var(--color-text-muted);
}

.note,
.error {
  font-size: 0.875rem;
  line-height: 1.4;
}

.error {
  color: var(--color-danger);
}

section {
  display: grid;
  margin-top: 8px;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

@media (prefers-reduced-motion: no-preference) {
  .bookmark {
    animation: slide-out 0.45s cubic-bezier(0.2, 0.8, 0.3, 1.15);
  }
}

@keyframes slide-out {
  from {
    translate: 0 70%;
  }
}
</style>
