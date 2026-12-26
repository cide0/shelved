<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef } from 'vue'
import type { Book } from '../../shared/books.ts'
import { loadBooks } from './books.ts'
import AddBookOverlay from './components/AddBookOverlay.vue'
import IconButton from './components/IconButton.vue'
import MenuBar from './components/MenuBar.vue'
import OakShelf from './components/OakShelf.vue'
import ShelfBooks from './components/ShelfBooks.vue'
import ZoomArea from './components/ZoomArea.vue'
import { useSavingMoves } from './savingMoves.ts'
import { applyPoses, findPlaces, type Poses } from './standing.ts'

const area = useTemplateRef('area')
const shelfBooks = useTemplateRef('shelfBooks')

const books = shallowRef<Book[]>([])
const failed = ref(false)
void loadBooks(showBooks).then((errors) => (failed.value = Boolean(errors)))

const { failed: savingFailed, save } = useSavingMoves()

/** Books without a place get one. */
function showBooks(list: Book[]) {
  books.value = list
  move(findPlaces(list))
}

function move(poses: Poses) {
  if (!poses.size) return
  books.value = applyPoses(books.value, poses)
  void save(poses)
}

const isFull = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
function showFull() {
  isFull.value = true
  clearTimeout(timer)
  timer = setTimeout(() => (isFull.value = false), 2600)
}

/** A short message on top of the shelf. */
const note = computed(() => {
  if (savingFailed.value) return 'Your last changes aren’t saved yet. The app keeps trying.'
  return isFull.value ? 'Not enough room here.' : ''
})

function showWhole() {
  shelfBooks.value?.letGo()
  area.value?.showWhole()
}

const adding = ref(false)
/** The new book stays highlighted until the next one is added. */
const added = shallowRef<Book>()

function openAdding() {
  shelfBooks.value?.letGo()
  adding.value = true
}

function showNew(book: Book) {
  adding.value = false
  added.value = book
  showBooks([...books.value, book])
  // It may be somewhere else than where the user has zoomed in.
  area.value?.showWhole()
}

/** Anywhere but on the shelf, it takes the highlight of a book away. */
function press(event: PointerEvent) {
  if (!(event.target as Element).closest('.view')) shelfBooks.value?.letGo()
}
</script>

<template>
  <!-- A pinch on a trackpad arrives as a wheel with Ctrl. It only zooms the shelf, never the page. -->
  <div class="page" @wheel.ctrl.prevent @pointerdown="press">
    <MenuBar @home="showWhole">
      <IconButton variant="accent" label="Add a book" @click="openAdding">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </IconButton>
    </MenuBar>
    <main>
      <div class="row">
        <h1>Your shelf</h1>
      </div>
      <p v-if="failed" class="error" role="alert">
        Your books can’t be loaded. Reload the page to try again.
      </p>
      <p class="hidden" role="status">{{ added && `“${added.title}” is on your shelf now.` }}</p>
      <ZoomArea
        ref="area"
        class="view"
        :grab="(...press) => Boolean(shelfBooks?.grab(...press))"
        :locked="Boolean(shelfBooks?.held)"
        @change="shelfBooks?.unlight()"
        @tap="shelfBooks?.tap($event)"
      >
        <OakShelf>
          <ShelfBooks
            ref="shelfBooks"
            :books="books"
            :added="added?.id"
            :area="area"
            @move="move"
            @full="showFull"
          />
        </OakShelf>
      </ZoomArea>
      <p class="note" role="status">{{ note }}</p>
    </main>
    <AddBookOverlay v-if="adding" @close="adding = false" @added="showNew" />
  </div>
</template>

<style scoped>
.page {
  display: flex;
  height: 100dvh;
  min-height: 240px;
  flex-direction: column;
  /* Fingers do not zoom the page either. */
  touch-action: pan-x pan-y;
}

main {
  position: relative;
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  margin: 0 8px 8px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--color-surface);
}

.row {
  display: flex;
  min-height: 48px;
  align-items: center;
  margin: 24px 28px 16px;
}

h1 {
  margin: 0;
  font-size: 1.75rem;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.error {
  margin: 0 28px 16px;
  color: var(--color-danger);
}

.view {
  flex: 1;
}

.note {
  position: absolute;
  top: 24px;
  left: 50%;
  width: max-content;
  max-width: calc(100% - 32px);
  margin: 0;
  padding: 12px 20px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  font-weight: 600;
  line-height: 1.4;
  pointer-events: none;
  text-align: center;
  translate: -50%;
}

/* Still there for screen readers, which only read out changes of what they know. */
.note:empty {
  padding: 0;
  box-shadow: none;
}

@media (max-width: 759px), (max-height: 500px) {
  .row {
    min-height: 0;
    justify-content: center;
    margin: 20px 16px 12px;
  }

  h1 {
    font-size: 1.5rem;
  }

  .note {
    top: auto;
    bottom: 20px;
  }

  .error {
    margin: 0 16px 12px;
    text-align: center;
  }
}

@media (max-height: 500px) {
  .row {
    margin-block: 10px 6px;
  }
}
</style>
