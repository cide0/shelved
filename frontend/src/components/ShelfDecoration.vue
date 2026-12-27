<script setup lang="ts">
// A decoration from the shop at its place on the shelf.
import { computed } from 'vue'
import { decorationNames } from '../../../shared/decorations.ts'
import type { Pose } from '../../../shared/shelf.ts'
import type { StandingDecoration } from '../decorating.ts'
import DecorationPicture from './DecorationPicture.vue'

const { item, pose } = defineProps<{
  item: StandingDecoration
  pose: Pose
  /** Visitors can only look at it. */
  readOnly: boolean
}>()

const name = computed(() => decorationNames[item.decoration.kind])
const style = computed(() => ({
  left: `${-item.width / 2}px`,
  top: `${-item.height / 2}px`,
  width: `${item.width}px`,
  height: `${item.height}px`,
  translate: `${pose.x}px ${pose.y}px`,
}))
</script>

<template>
  <li :style="style">
    <span v-if="readOnly" role="img" :aria-label="name"><DecorationPicture :kind="item.decoration.kind" /></span>
    <button v-else type="button" :aria-label="name"><DecorationPicture :kind="item.decoration.kind" /></button>
  </li>
</template>

<style scoped>
li {
  position: absolute;
}

span,
button {
  display: block;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: none;
  cursor: inherit;
  outline: none;
}

button:focus-visible {
  outline: calc(2.5px / var(--scale, 1)) solid var(--color-accent);
  outline-offset: calc(2px / var(--scale, 1));
}

/* As dark as the books that don't match a search. */
.missed:not(.held) {
  filter: brightness(0.3);
}

/* Above the picked book and the outline. */
.held {
  z-index: 5;
  filter: drop-shadow(0 14px 12px color-mix(in srgb, var(--color-shadow) 60%, transparent));
  scale: 1.06;
}

.held.blocked {
  filter: grayscale(0.7) opacity(0.65);
}

@media (hover: hover) {
  li:not(.held):has(button:hover) {
    z-index: 1;
    filter: brightness(1.1);
  }
}

@media (prefers-reduced-motion: no-preference) {
  li {
    transition:
      translate 0.2s cubic-bezier(0.2, 0.8, 0.3, 1),
      scale 0.2s cubic-bezier(0.2, 0.8, 0.3, 1),
      filter 0.16s;
  }

  .held {
    transition: filter 0.16s;
  }

  button {
    transition: translate 0.16s;
  }

  .arrived button {
    animation: arrive 0.6s cubic-bezier(0.3, 1.4, 0.5, 1);
  }
}

@media (hover: hover) {
  li:not(.held) button:hover {
    translate: 0 -4px;
  }
}

@keyframes arrive {
  from {
    opacity: 0;
    translate: 0 -46px;
  }
}
</style>
