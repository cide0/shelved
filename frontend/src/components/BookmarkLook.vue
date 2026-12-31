<script setup lang="ts">
// All of a bookmark that comes out of a book: its picture, and the page on it. 60 times `--unit` is its width.
import type { Bookmark } from '../../../shared/bookmarks.ts'
import '@fontsource/eb-garamond/latin-700.css'
import { pictureOf, plateOf } from '../bookmarks.ts'
import './pagePlate.css'

defineProps<{ bookmark: Bookmark; page?: number }>()
</script>

<template>
  <span class="look">
    <img :src="pictureOf(bookmark)" alt="" draggable="false" />
    <span v-if="page !== undefined" class="plate" :style="plateOf(bookmark)">{{ page }}</span>
  </span>
</template>

<style scoped>
.look {
  position: absolute;
  top: 0;
  left: 0;
  display: block;
  width: 100%;
}

img {
  display: block;
  width: 100%;
}

.plate {
  position: absolute;
  top: calc(81.5 * var(--unit));
  left: calc(9 * var(--unit));
}
</style>
