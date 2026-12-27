<script setup lang="ts">
import type { DecorationKind } from '../../../shared/decorations.ts'
import cactus from '../assets/cactus.webp'
import fireplaceStill from '../assets/fireplace-still.webp'
import fireplace from '../assets/fireplace.webp'
import plant from '../assets/plant.webp'

defineProps<{ kind: DecorationKind }>()

const pictures: Record<DecorationKind, string> = { plant, cactus, fireplace }
/** For those that move, as the fire does: the same picture without that. */
const stills: Partial<Record<DecorationKind, string>> = { fireplace: fireplaceStill }
</script>

<template>
  <picture>
    <source v-if="stills[kind]" media="(prefers-reduced-motion: reduce)" :srcset="stills[kind]" />
    <img :src="pictures[kind]" alt="" draggable="false" />
  </picture>
</template>

<style scoped>
picture,
img {
  display: block;
  width: 100%;
  height: 100%;
}

img {
  object-fit: contain;
}
</style>
