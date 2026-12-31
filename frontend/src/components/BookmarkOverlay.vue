<script setup lang="ts">
// The bookmark that the user has pulled out of a book: the page on it can be changed, and so can the bookmark itself.
import { computed, inject, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { bookmarkNames, type Bookmark } from '../../../shared/bookmarks.ts'
import type { Book } from '../../../shared/books.ts'
import { bookProgress, loadBookmarks, ownBookmarks, pictureOf, usable } from '../bookmarks.ts'
import { markFlight } from '../opening/markFlight.ts'
import AppOverlay from './AppOverlay.vue'
import BookmarkChoice from './BookmarkChoice.vue'
import BookmarkLook from './BookmarkLook.vue'
import PageStepper from './PageStepper.vue'

const { book } = defineProps<{ book: Book }>()
const emit = defineEmits<{ close: [] }>()

const progress = inject(bookProgress)!
const page = computed(() => progress.pageOf(book))
const share = computed(() => (book.pages ? Math.round((page.value / book.pages) * 100) : undefined))

const problem = ref<string>()
onMounted(async () => (problem.value = (await loadBookmarks())?.form))
onBeforeUnmount(() => void progress.finish(book))

// It flies here out of the book, above everything. The rest of the window only appears around it.
const { chosen, hasLanded, shown: flightWindow } = inject(markFlight)!
const [flying, shadow, place, picture] = [
  useTemplateRef<HTMLElement>('flying'),
  useTemplateRef<HTMLElement>('shadow'),
  useTemplateRef<HTMLElement>('place'),
  useTemplateRef<HTMLElement>('picture'),
]
/** Until the user has clicked one, no other bookmark slides in. */
const hasChanged = ref(false)
onMounted(() => {
  flightWindow.value = {
    dialog: flying.value!.closest('dialog')!,
    flying: flying.value!,
    shadow: shadow.value!,
    place: place.value!,
    picture: picture.value!,
  }
})
onBeforeUnmount(() => (flightWindow.value = undefined))

const shown = computed(() => chosen.value ?? book.bookmark!)
async function choose(bookmark: Bookmark | undefined) {
  if (!bookmark) return
  hasChanged.value = true
  chosen.value = bookmark
  await progress.setBookmark(book, bookmark)
  if (chosen.value === bookmark) chosen.value = undefined
}
</script>

<template>
  <AppOverlay title="Your bookmark" class="window" :class="{ flight: !hasLanded }" :kept="!hasLanded" @close="emit('close')">
    <div class="content">
      <div class="scene">
        <div ref="place" class="bookmark">
          <div ref="picture">
            <!-- The field takes the place of the number as soon as nothing moves any more. -->
            <BookmarkLook
              :key="shown"
              class="cut"
              :class="{ changed: hasChanged }"
              :bookmark="shown"
              :page="hasLanded ? undefined : page"
            />
          </div>
        </div>
        <PageStepper class="stepper" :page="page" :pages="book.pages" bare @change="progress.turnTo(book, $event)" />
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
      </section>
      <p class="hidden">{{ bookmarkNames[shown] }}</p>
    </div>
    <template #above>
      <div class="sky" aria-hidden="true">
        <div ref="flying" class="flying">
          <img ref="shadow" class="shadow" :src="pictureOf(shown)" alt="" />
          <BookmarkLook :bookmark="shown" :page="page" />
        </div>
      </div>
    </template>
  </AppOverlay>
</template>

<style scoped>
.content {
  display: grid;
  gap: 14px;
  grid-template-columns: minmax(0, 1fr);
}

/* The flight says how far the window has appeared, and how far the bookmark has settled down in it. */
.window {
  /* 60 of these are the width of the bookmark. */
  --unit: 2px;
}

.window::backdrop {
  animation: none;
  opacity: var(--shown, 1);
}

.window :deep(> .panel) {
  animation: none;
  opacity: var(--shown, 1);
  scale: calc(0.94 + 0.06 * var(--shown, 1));
}

.flight {
  --shown: 0;
  --landed: 0;
}

.flight :deep(> .panel) {
  pointer-events: none;
}

.sky {
  position: absolute;
  overflow: hidden;
  inset: 0;
  pointer-events: none;
}

.flying {
  position: absolute;
  top: 0;
  left: 0;
  width: calc(60 * var(--unit));
  height: calc(260 * var(--unit));
  opacity: 0;
  transform-origin: 0 0;
  will-change: transform, opacity;
}

.window:not(.flight) .sky {
  display: none;
}

/* The same as in the scene, but it can move away from the bookmark. */
.shadow {
  position: absolute;
  width: 100%;
  filter: brightness(0) blur(14px);
  inset: 0;
  opacity: 0;
  will-change: transform, opacity;
}

.scene {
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
  filter: drop-shadow(0 8px 14px color-mix(in srgb, var(--color-shadow) calc(60% * var(--landed, 1)), transparent));
}

.bookmark > div {
  transform-origin: 0 0;
}

/* Until then, the one that flies is above it. */
.flight .bookmark {
  opacity: min(1, var(--landed) * 100000);
}

.flight .stepper :deep(.number) {
  opacity: 0;
}

.flight .stepper :deep(.step) {
  opacity: var(--landed);
}

/* It fades out where the scene ends. */
.cut {
  mask-image: linear-gradient(#000 calc(106 * var(--unit)), #0000 calc(126 * var(--unit)));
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

.where span {
  color: var(--color-text-muted);
}

.error {
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.4;
}

section {
  display: grid;
  margin-top: 8px;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

@media (prefers-reduced-motion: no-preference) {
  .changed {
    animation: slide-out 0.45s cubic-bezier(0.2, 0.8, 0.3, 1.15);
  }
}

@keyframes slide-out {
  from {
    translate: 0 70%;
  }
}
</style>
