<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import type { Book } from '../../shared/books.ts'
import { loadBooks } from './books.ts'
import AddBookOverlay from './components/AddBookOverlay.vue'
import IconButton from './components/IconButton.vue'
import MenuBar from './components/MenuBar.vue'
import OakShelf from './components/OakShelf.vue'
import ShelfBooks from './components/ShelfBooks.vue'
import ZoomArea from './components/ZoomArea.vue'

const area = useTemplateRef('area')
const shelfBooks = useTemplateRef('shelfBooks')

const books = ref<Book[]>([])
const failed = ref(false)
void loadBooks((list) => (books.value = list)).then((errors) => (failed.value = Boolean(errors)))

const adding = ref(false)
/** The new book stays highlighted until the next one is added. */
const added = ref<Book>()

function showNew(book: Book) {
  adding.value = false
  books.value.push(book)
  added.value = book
  // It may be somewhere else than where the user has zoomed in.
  area.value?.showWhole()
}

/** Anywhere but on the shelf, it takes the highlight of a book away. */
function press(event: PointerEvent) {
  if (!(event.target as Element).closest('.view')) shelfBooks.value?.unlight()
}
</script>

<template>
  <!-- A pinch on a trackpad arrives as a wheel with Ctrl. It only zooms the shelf, never the page. -->
  <div class="page" @wheel.ctrl.prevent @pointerdown="press">
    <MenuBar @home="area?.showWhole()">
      <IconButton variant="accent" label="Add a book" @click="adding = true">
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
      <ZoomArea ref="area" class="view" @change="shelfBooks?.unlight()" @tap="shelfBooks?.tap($event)">
        <OakShelf>
          <ShelfBooks ref="shelfBooks" :books="books" :added="added?.id" />
        </OakShelf>
      </ZoomArea>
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

@media (max-width: 759px), (max-height: 500px) {
  .row {
    min-height: 0;
    justify-content: center;
    margin: 20px 16px 12px;
  }

  h1 {
    font-size: 1.5rem;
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
