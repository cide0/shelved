<script setup lang="ts">
// All of a bookmark that comes out of a book: its picture, and the page on it. 60 times `--unit` is its width.
import type { Bookmark } from '../../../shared/bookmarks.ts'
import '@fontsource/bebas-neue/latin-400.css'
import '@fontsource/caveat/latin-700.css'
import '@fontsource/cinzel/latin-700.css'
import '@fontsource/eb-garamond/latin-700.css'
import '@fontsource/fredoka/latin-500.css'
import '@fontsource/grenze-gotisch/latin-700.css'
import '@fontsource/josefin-sans/latin-700.css'
import '@fontsource/pacifico/latin-400.css'
import '@fontsource/playfair-display/latin-800.css'
import { numberOf, pictureOf } from '../bookmarks.ts'
import './pageNumber.css'

defineProps<{ bookmark: Bookmark; page?: number }>()
</script>

<template>
  <span class="look">
    <img :src="pictureOf(bookmark)" alt="" draggable="false" />
    <span v-if="page !== undefined" class="number" :style="{ ...numberOf(bookmark), '--digits': `${page}`.length }">{{ page }}</span>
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
</style>
