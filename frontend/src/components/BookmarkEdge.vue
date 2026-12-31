<script setup lang="ts">
// A bookmark seen exactly from its side, as in a book on the shelf: a thin strip in the colors of its picture. Whoever
// shows it says where it is and how big.
import type { Bookmark } from '../../../shared/bookmarks.ts'
import { pictureOf } from '../bookmarks.ts'

defineProps<{ bookmark: Bookmark }>()
</script>

<template>
  <span class="edge"><img :src="pictureOf(bookmark)" alt="" draggable="false" /></span>
</template>

<style scoped>
.edge {
  position: absolute;
  overflow: hidden;
  pointer-events: none;
}

/* A low piece from below the middle of the picture, without its sides, which may be cut out. It is stretched so much that
   only its colors are left. */
img {
  display: block;
  width: 100%;
  transform: scale(1.7, 20) translateY(-58%);
  transform-origin: 50% 0;
}

/* The light comes from the left, as on the spines. With it, dark bookmarks can also be seen in the dark shelf. */
.edge::after {
  position: absolute;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--color-text) 45%, transparent),
    color-mix(in srgb, var(--color-text) 28%, transparent) 60%,
    color-mix(in srgb, var(--color-shadow) 15%, transparent)
  );
  content: '';
  inset: 0;
}
</style>
