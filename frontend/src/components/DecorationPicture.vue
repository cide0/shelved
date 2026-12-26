<script setup lang="ts">
import type { DecorationKind } from '../../../shared/decorations.ts'
import cactus from '../assets/cactus.webp'
import plant from '../assets/plant.webp'

defineProps<{ kind: DecorationKind }>()

const pictures: Record<DecorationKind, string> = { plant, cactus }
</script>

<template>
  <img :src="pictures[kind]" alt="" draggable="false" />
</template>

<style scoped>
img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
