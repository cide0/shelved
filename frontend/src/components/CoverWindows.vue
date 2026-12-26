<script setup lang="ts">
// Everything that opens from "Change cover" below a book: the covers to choose from, and the box for a new one.
import { ref } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { wearCover } from '../covers.ts'
import CoversOverlay from './CoversOverlay.vue'
import UnboxOverlay from './UnboxOverlay.vue'

const { book, changed } = defineProps<{
  book: Book
  /** Takes the book with its new cover. No event, as that would get lost if the user closes the window before the answer. */
  changed: (book: Book) => void
}>()
const emit = defineEmits<{ close: [] }>()

const unboxing = ref(false)
const wear = (cover: number | null) => wearCover(book.id, cover, changed)
</script>

<template>
  <UnboxOverlay
    v-if="unboxing"
    :book="book"
    :use="({ id }) => wear(id)"
    @close="emit('close')"
    @later="unboxing = false"
  />
  <CoversOverlay v-else :book="book" :wear="wear" @close="emit('close')" @unbox="unboxing = true" />
</template>
