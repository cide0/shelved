<script setup lang="ts">
// All of a bookmark that comes out of a book: its picture, and the page on it. 60 times `--unit` is its width.
import type { Bookmark } from '../../../shared/bookmarks.ts'
import { pictureOf } from '../bookmarks.ts'

defineProps<{ bookmark: Bookmark; page?: number }>()
</script>

<template>
  <span class="look">
    <img :src="pictureOf(bookmark)" alt="" draggable="false" />
    <span v-if="page !== undefined" class="plate">{{ page }}</span>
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

/* The same as the field in BookmarkOverlay, which takes its place. */
.plate {
  position: absolute;
  top: calc(80 * var(--unit));
  left: calc(9 * var(--unit));
  display: grid;
  box-sizing: border-box;
  width: calc(42 * var(--unit));
  height: calc(24 * var(--unit));
  border: calc(1.5 * var(--unit)) solid var(--color-text);
  border-radius: calc(4 * var(--unit));
  background: var(--color-surface);
  color: var(--color-text);
  font-size: calc(12 * var(--unit));
  font-variant-numeric: tabular-nums;
  font-weight: 800;
  line-height: 1;
  place-items: center;
}
</style>
