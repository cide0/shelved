<script setup lang="ts">
// A small picture of a shelf for the shop.
import type { ShelfType } from '../../../shared/shelf.ts'

defineProps<{
  type: ShelfType
  /** The color of the plastic shelf. */
  color?: string
  /** With the outline of one more section beside it, or of a small shelf on top of it. */
  more?: 'side' | 'top'
}>()
</script>

<template>
  <div class="scene" :class="[type, more]" :style="{ '--plastic': color }">
    <div class="shelf"><i v-for="part in 5" :key="part" /></div>
    <svg v-if="more" class="section" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" />
    </svg>
    <div v-if="type === 'plastic'" class="colors" />
  </div>
</template>

<style scoped>
.scene {
  --stain: transparent;
  --light: var(--color-text);
  --dark: var(--color-shadow);

  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
}

.dark {
  --stain: var(--color-dark-stain);
}

.shelf {
  position: relative;
  width: 132px;
  height: 84px;
  isolation: isolate;
}

.side .shelf {
  width: 84px;
}

/* The outline comes after the shelf in the page, but is above it. */
.top {
  flex-direction: column-reverse;
}

.top .shelf {
  width: 116px;
  height: 72px;
}

/* First the two posts, then the three boards. The round ends of the lower two are behind the posts. */
i {
  position: absolute;
  right: 8px;
  left: 8px;
  height: 8px;
  background: linear-gradient(var(--stain), var(--stain)), url('../assets/oak.jpg') 0 0 / 240px;
  border-radius: 1px;
  box-shadow:
    inset 0 -2px 3px color-mix(in srgb, var(--dark) 28%, transparent),
    inset 0 1px 0 color-mix(in srgb, var(--light) 18%, transparent);
}

i:nth-child(-n + 2) {
  top: 4px;
  bottom: 0;
  left: 3px;
  width: 9px;
  height: auto;
  background-image: linear-gradient(var(--stain), var(--stain)), url('../assets/oak-upright.jpg');
}

i:nth-child(-n + 3) {
  z-index: 1;
}

i:nth-child(2) {
  right: 3px;
  left: auto;
}

i:nth-child(3) {
  top: 0;
  right: 0;
  left: 0;
  height: 9px;
}

i:nth-child(4) {
  top: 38px;
}

i:nth-child(5) {
  bottom: 4px;
}

.plastic i {
  /* As on the shelf itself, dark plastic reflects less light at its edges. `l` is the lightness of its color. */
  --darkness: clamp(0, 1.6 - 2.5 * l, 1);
  --light: oklch(from var(--plastic) 1 0 h / calc(1 - 0.5 * var(--darkness)));
  /* But it does so all around, or it would not stand out from the card. */
  --rim: oklch(from var(--plastic) 1 0 h / calc(0.24 * var(--darkness)));

  background: oklch(from var(--plastic) calc(l + 0.14 * clamp(0, 1 - 3 * l, 1)) c h);
  border-radius: 3px;
  box-shadow:
    inset 0 2px 2px color-mix(in srgb, var(--light) 50%, transparent),
    inset 0 -3px 4px color-mix(in srgb, var(--dark) 22%, transparent),
    inset 0 0 1px 1px var(--rim);
}

.section {
  width: 48px;
  height: 84px;
  padding: 0 12px;
  border: 2px dashed currentColor;
  border-left: 0;
  border-radius: 0 4px 4px 0;
  color: var(--color-accent);
}

.top .section {
  width: 58px;
  height: 30px;
  padding: 3px 0;
  border: 2px dashed currentColor;
  border-bottom: 0;
  border-radius: 4px 4px 0 0;
  margin-right: 58px;
}

.top i:nth-child(4) {
  top: 32px;
}

/* The cards are narrow on small phones. */
@media (max-width: 379px) {
  .scene {
    scale: 0.82;
  }
}

/* It can have any color. */
.colors {
  --all: hsl(from var(--color-hue) h s 68%);

  position: absolute;
  right: 12px;
  bottom: 12px;
  width: 26px;
  height: 26px;
  background: conic-gradient(in hsl longer hue, var(--all), var(--all));
  border-radius: 50%;
  box-shadow: 0 0 0 2px var(--color-surface-raised);
}
</style>
