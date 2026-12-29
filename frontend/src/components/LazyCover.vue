<script setup lang="ts">
// The front of a book from the shelf as a small picture. Its cover is only loaded when it can be seen for the first
// time, as there may be hundreds of them in a list.
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { useLoadedPicture } from '../opening/picture.ts'
import CoverPicture from './CoverPicture.vue'

const { book } = defineProps<{
  book: Book
  /** Its owner is reading it. */
  glowing?: boolean
}>()

const place = useTemplateRef('place')
const isSeen = ref(!('IntersectionObserver' in window))
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (isSeen.value) return
  observer = new IntersectionObserver((entries) => {
    if (!entries.some(({ isIntersecting }) => isIntersecting)) return
    isSeen.value = true
    observer!.disconnect()
  })
  observer.observe(place.value!)
})
onBeforeUnmount(() => observer?.disconnect())

// An unboxed or own cover hides the original one.
const { loaded: picture, loading } = useLoadedPicture(() => (isSeen.value && !book.cover ? book.coverUrl : null))
</script>

<template>
  <div ref="place"><CoverPicture :book="book" :picture="picture" :loading="loading" :glowing="glowing" /></div>
</template>
