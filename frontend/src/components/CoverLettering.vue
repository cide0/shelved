<script setup lang="ts">
// The title on an own cover, on its small plain label. It fills its element, whatever size that has. It is part of the
// page and not of the drawing below it, as browsers don't let pictures use the fonts.
import type { Lettering } from '../designs/text.ts'
import CoverText from './CoverText.vue'

defineProps<{ lettering: Lettering }>()
</script>

<template>
  <svg :viewBox="lettering.viewBox" aria-hidden="true"><CoverText :lettering="lettering" /></svg>
</template>

<style scoped>
svg {
  position: absolute;
  overflow: visible;
  width: 100%;
  height: 100%;
  inset: 0;
  /* On the shelf, the titles run from top to bottom otherwise. */
  writing-mode: horizontal-tb;
  pointer-events: none;
}
</style>
