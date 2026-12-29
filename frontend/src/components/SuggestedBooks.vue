<script setup lang="ts">
// The books of a section of the recommendations. At first, there are only a few, so that the other sections can be seen.
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import type { Suggestion } from '../../../shared/recommendations.ts'
import AppButton from './AppButton.vue'
import GoogleNote from './GoogleNote.vue'
import SuggestedBook from './SuggestedBook.vue'

const { books } = defineProps<{ books: Suggestion[] }>()

const few = 6
const showsAll = ref(false)
const shown = computed(() => (showsAll.value ? books : books.slice(0, few)))

const list = useTemplateRef('list')
async function showAll() {
  showsAll.value = true
  await nextTick()
  // The button is gone, so the focus goes on at the first new book.
  list.value!.children[few]?.querySelector('button')?.focus({ preventScroll: true })
}
</script>

<template>
  <div>
    <GoogleNote v-if="shown.some(({ googleId }) => googleId)" class="google" />
    <ul ref="list">
      <SuggestedBook v-for="book in shown" :key="`${book.title} ${book.author}`" :book="book" />
    </ul>
    <AppButton v-if="shown.length < books.length" variant="outlined" class="more" @click="showAll">Show more</AppButton>
  </div>
</template>

<style scoped>
.google {
  margin: -6px 0 10px;
}

ul {
  display: grid;
  margin: 0;
  padding: 0;
  gap: 20px 14px;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  list-style: none;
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
