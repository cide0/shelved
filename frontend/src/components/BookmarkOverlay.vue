<script setup lang="ts">
// The bookmark that the user has pulled out of a book: the page on it can be changed, and so can the bookmark itself.
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { bookmarkNames, type Bookmark } from '../../../shared/bookmarks.ts'
import type { Book } from '../../../shared/books.ts'
import { bookProgress, loadBookmarks, numberOf, ownBookmarks, pictureOf, usable } from '../bookmarks.ts'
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
const [flying, shadow, place] = [
  useTemplateRef<HTMLElement>('flying'),
  useTemplateRef<HTMLElement>('shadow'),
  useTemplateRef<HTMLElement>('place'),
]
onMounted(() => {
  flightWindow.value = {
    dialog: flying.value!.closest('dialog')!,
    flying: flying.value!,
    shadow: shadow.value!,
    place: place.value!,
  }
})
onBeforeUnmount(() => (flightWindow.value = undefined))

/** Only with "Classic", there is nothing to choose. */
const hasChoice = computed(() => usable.value.length > 1)
const section = useTemplateRef('section')
// On phones, the bookmarks are in a row that scrolls sideways. It starts at the one in this book.
watch(section, async () => {
  await nextTick()
  const row = section.value?.querySelector<HTMLElement>('[role="radiogroup"]')
  const tile = row?.querySelector(':checked')?.parentElement
  if (row && tile) row.scrollLeft = tile.offsetLeft - (row.clientWidth - tile.offsetWidth) / 2
})

const shown = computed(() => chosen.value ?? book.bookmark!)
/** Another one is just sliding into its place, and still has its number itself. */
const isChanging = ref(false)
async function choose(bookmark: Bookmark | undefined) {
  if (!bookmark) return
  chosen.value = bookmark
  await progress.setBookmark(book, bookmark)
  if (chosen.value === bookmark) chosen.value = undefined
}
</script>

<template>
  <AppOverlay
    title="Your bookmark"
    class="window"
    :class="{ flight: !hasLanded, choosing: hasChoice }"
    :style="{ '--count': usable.length }"
    :kept="!hasLanded"
    @close="emit('close')"
  >
    <template #beside>
      <div class="scene">
        <div ref="place" class="bookmark">
          <Transition name="change" @before-enter="isChanging = true" @after-enter="isChanging = false">
            <BookmarkLook :key="shown" :bookmark="shown" :page="isChanging ? page : undefined" />
          </Transition>
          <!-- Its field takes the place of the number as soon as nothing moves any more. -->
          <PageStepper
            class="stepper on-bookmark"
            :class="{ changing: isChanging }"
            :style="numberOf(shown)"
            :page="page"
            :pages="book.pages"
            bare
            @change="progress.turnTo(book, $event)"
          />
        </div>
      </div>
    </template>
    <div class="content">
      <p class="where" role="status">
        <template v-if="book.pages">Page {{ page }} of {{ book.pages }} <span>· {{ share }}%</span></template>
        <template v-else>Page {{ page }}</template>
      </p>
      <p v-if="progress.errors.value[book.id] ?? problem" class="error" role="alert">
        {{ progress.errors.value[book.id] ?? problem }}
      </p>
      <section v-if="hasChoice" ref="section">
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
/* The whole bookmark is in the window, as large as the screen allows: above the rest, or beside it if there is room. */
.window {
  /* 60 of these are the width of the bookmark, and 260 its length. */
  --unit: clamp(0.95px, (100svh - var(--rest)) / 260, 2px);
  /* What the height of the screen is needed for apart from the bookmark. */
  --rest: 162px;
  /* With a smaller one, iPhones would enlarge the page as soon as the field gets the focus. */
  --least: 16px;
}

.choosing {
  --rest: 310px;
}

/* The flight says how far the window has appeared, and then how far everything in it has. */
.window::backdrop {
  animation: none;
  opacity: var(--shown, 1);
}

.window :deep(> .panel) {
  max-width: 440px;
  animation: none;
  opacity: var(--shown, 1);
}

.flight {
  --shown: 0;
  --filled: 0;
}

.flight :deep(> .panel) {
  pointer-events: none;
}

.content,
.stepper :deep(.step) {
  opacity: var(--filled, 1);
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
  will-change: transform;
}

.window:not(.flight) .sky {
  display: none;
}

/* The same as in the window, but it can move away from the bookmark. */
.shadow {
  position: absolute;
  width: 100%;
  filter: brightness(0) blur(14px);
  inset: 0;
  opacity: 0;
  will-change: transform, opacity;
}

.scene {
  display: grid;
  flex: none;
  padding-bottom: 8px;
  place-content: center;
}

.bookmark {
  position: relative;
  width: calc(60 * var(--unit));
  height: calc(260 * var(--unit));
}

.scene .look {
  filter: drop-shadow(0 8px 14px color-mix(in srgb, var(--color-shadow) 60%, transparent));
}

/* Until then, the one that flies is above it. */
.flight .scene .look,
.flight .stepper :deep(.number),
.changing :deep(.number) {
  visibility: hidden;
}

/* The number is in its place in the picture, see pageNumber.css, with a button on each side of the bookmark. */
.stepper {
  position: absolute;
  display: block;
  inset: 0;
  pointer-events: none;
}

.stepper :deep(> *) {
  pointer-events: auto;
}

/* A line below the number, in its own color, says that it can be changed. */
.stepper :deep(.number) {
  background: linear-gradient(var(--ink), var(--ink)) no-repeat 50% calc(50% + var(--below) * 1em + 0.52em) / 0 max(1.5px, 0.07em);
  cursor: text;
}

.stepper :deep(.number:focus-visible) {
  background-size: calc(var(--digits) * var(--digit) * 1em) max(1.5px, 0.07em);
  outline: none;
}

.stepper :deep(.number::selection) {
  background: color-mix(in srgb, var(--ink) 24%, transparent);
}

.stepper :deep(.step) {
  position: absolute;
  top: calc(var(--y) * var(--unit) - 24px);
  left: -62px;
  width: 48px;
  height: 48px;
  border: 1.5px solid color-mix(in srgb, var(--color-text) 28%, transparent);
  background: color-mix(in srgb, var(--color-background) 60%, transparent);
}

.stepper :deep(.number ~ .step) {
  right: -62px;
  left: auto;
}

.stepper :deep(.step[aria-disabled='true']) {
  border-color: color-mix(in srgb, var(--color-border) 45%, transparent);
  color: var(--color-border);
}

.content {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

h3,
p {
  margin: 0;
}

/* Without much room, the row below it speaks for itself. */
h3 {
  display: none;
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
}

.where {
  font-size: 1.125rem;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  line-height: 1.2;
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
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

@media (hover: hover) {
  .stepper :deep(.number:hover:not(:focus-visible)) {
    background-size: calc(var(--digits) * var(--digit) * 0.6em) max(1.5px, 0.07em);
  }

  .stepper :deep(.step:not([aria-disabled='true']):hover) {
    border-color: color-mix(in srgb, var(--color-text) 60%, transparent);
    background: var(--color-surface-hover);
  }
}

@media (max-width: 679px), (max-height: 560px) {
  /* A row up to both edges of the window. Its padding is for the outline of the focus. */
  section :deep(.choice) {
    display: flex;
    overflow-x: auto;
    justify-content: safe center;
    margin: -4px -24px;
    overscroll-behavior-x: contain;
    padding: 4px 24px;
    scrollbar-width: none;
  }

  section :deep(label) {
    flex: 0 0 80px;
  }

  section :deep(.short .picture) {
    height: 76px;
  }

  .window :deep(> .panel > .content) {
    padding-bottom: 16px;
  }
}

@media (min-width: 680px), (min-width: 520px) and (max-height: 560px) {
  .window {
    --rest: 144px;
    /* For the buttons on each side of the bookmark. */
    --beside: 76px;
  }

  .window :deep(> .panel) {
    display: grid;
    max-width: 560px;
    grid-template: auto minmax(0, 1fr) / auto minmax(0, 1fr);
  }

  .choosing :deep(> .panel) {
    /* Four to six bookmarks fit side by side. */
    max-width: calc(320px + 84px * clamp(4, var(--count), 6));
  }

  /* As in every overlay, without the part that the bookmark takes. */
  .window :deep(> .panel > .content) {
    grid-template-columns: calc(100cqi - 60 * var(--unit) - 2 * var(--beside) - 48px);
  }

  .scene {
    padding: 32px var(--beside);
    background: var(--color-background);
    grid-row: 1 / 3;
  }

  .content {
    gap: 28px;
  }

  .where {
    text-align: left;
  }

  h3 {
    display: block;
  }

  section :deep(.choice) {
    justify-content: start;
  }
}

@media (min-width: 520px) and (max-height: 560px) {
  .window {
    --rest: 58px;
  }

  .scene {
    padding-block: 13px;
  }

  .content {
    gap: 20px;
  }
}

/* Without a choice, there is nothing to place beside it. */
@media (min-width: 680px) and (min-height: 561px) {
  .window:not(.choosing) {
    --rest: 222px;
  }

  .window:not(.choosing) :deep(> .panel) {
    display: flex;
    max-width: 440px;
  }

  .window:not(.choosing) :deep(> .panel > .content) {
    grid-template-columns: calc(100cqi - 48px);
  }

  .window:not(.choosing) .scene {
    padding: 0 0 8px;
    background: none;
  }

  .window:not(.choosing) .where {
    text-align: center;
  }
}

/* The new one slides up into the place of the other one. */
@media (prefers-reduced-motion: no-preference) {
  /* The buttons move along to the height of the new number. */
  .changing :deep(.step) {
    transition: top 0.45s cubic-bezier(0.2, 0.8, 0.3, 1);
  }

  .change-enter-active,
  .change-leave-active {
    transition:
      opacity 0.25s,
      translate 0.45s cubic-bezier(0.2, 0.8, 0.3, 1.1);
  }

  .change-enter-from {
    opacity: 0;
    translate: 0 24%;
  }

  .change-leave-active {
    transition-duration: 0.12s;
  }

  .change-leave-to {
    opacity: 0;
    translate: 0 -12%;
  }
}
</style>
