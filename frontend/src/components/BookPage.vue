<script setup lang="ts">
// One side of an open book. Its edges turn the page.
import type { Book } from '../../../shared/books.ts'
import type { Rating } from '../../../shared/friends.ts'
import type { Fit } from '../opening/firstPage.ts'
import type { Page, PageEvents } from '../opening/pages.ts'
import BookSection from './BookSection.vue'
import FirstPage from './FirstPage.vue'
import LoadingPage from './LoadingPage.vue'

defineProps<{
  book: Book
  /** Those of the user and their friends. */
  ratings: Rating[]
  page: Page
  /** To the left of the fold. */
  left?: boolean
  /** Whether there is a page before and after it that a click on its edges leads to. */
  back?: boolean
  next?: boolean
}>()
const emit = defineEmits<PageEvents>()
const size = defineModel<Fit>('size')
</script>

<template>
  <div class="page" :class="{ left, cover: page === 'cover', glowing: book.reading === 'now' }">
    <FirstPage
      v-if="page === 'first'"
      v-model:size="size"
      :book="book"
      :ratings="ratings"
      @raters="emit('raters')"
      @comment="emit('comment')"
    />
    <!-- With the key, each page starts at its top, if it is one of the few that scroll. -->
    <BookSection
      v-else-if="typeof page === 'object'"
      :key="`${page.kind}-${page.entries[0]?.entry.id}`"
      :page="page"
      @write="(kind, entry) => emit('write', kind, entry)"
      @remove="(kind, entry) => emit('remove', kind, entry)"
      @like="emit('like', $event)"
      @likers="emit('likers', $event)"
    />
    <LoadingPage v-else-if="page === 'loading' || page === 'failed'" :failed="page === 'failed'" @retry="emit('retry')" />
    <span v-else-if="page === 'empty'" class="hidden">This page is empty.</span>
    <button v-if="back" type="button" class="edge back" aria-label="Previous page" @click="emit('turn', -1)">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
    </button>
    <button v-if="next" type="button" class="edge next" aria-label="Next page" @click="emit('turn', 1)">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
    </button>
  </div>
</template>

<style scoped>
.page {
  --fold: hsl(from var(--color-oak-dark) h 65% 17% / 0.42);

  position: absolute;
  top: 0;
  left: 0;
  overflow: hidden;
  width: var(--width);
  height: var(--height);
  padding: var(--padding);
  background: var(--color-paper);
  box-shadow:
    inset 22px 0 26px -18px var(--fold),
    inset -3px 0 0 -1px var(--color-paper-edge);
  color: var(--color-ink);
  cursor: grab;
}

.left {
  box-shadow:
    inset -22px 0 26px -18px var(--fold),
    inset 3px 0 0 -1px var(--color-paper-edge);
}

.cover {
  background:
    linear-gradient(
      color-mix(in srgb, var(--color-background) 30%, transparent),
      color-mix(in srgb, var(--color-background) 30%, transparent)
    ),
    var(--book);
  box-shadow: inset -22px 0 26px -18px color-mix(in srgb, var(--color-shadow) 50%, transparent);
}

/* The film of ReadingTint. The light is on the rim around it. */
.cover.glowing {
  background:
    linear-gradient(color-mix(in srgb, var(--color-background) 15%, transparent) 0 100%),
    linear-gradient(var(--color-reading) 0 100%),
    var(--book);
}

.page :deep(:focus-visible) {
  outline-color: var(--color-ink-accent);
}

.edge {
  --glow: color-mix(in srgb, var(--color-ink-accent) 14%, transparent);

  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  display: grid;
  width: calc(var(--padding) - 4px);
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-ink-muted);
  cursor: pointer;
  opacity: 0.55;
  place-items: center;
}

.back {
  right: auto;
  left: 0;
}

/* Inside of the page, which would cut it off otherwise. */
.edge:focus-visible {
  opacity: 1;
  outline-offset: -4px;
}

@media (hover: hover) {
  .edge:hover {
    background: linear-gradient(90deg, transparent, var(--glow));
    opacity: 1;
  }

  .back:hover {
    background: linear-gradient(270deg, transparent, var(--glow));
  }
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}
</style>
