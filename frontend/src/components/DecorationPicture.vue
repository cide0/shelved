<script setup lang="ts">
import type { DecorationKind } from '../../../shared/decorations.ts'
import cactus from '../assets/cactus.webp'
import candleStill from '../assets/candle-still.webp'
import candle from '../assets/candle.webp'
import clock from '../assets/clock.webp'
import globe from '../assets/globe.webp'
import gramophone from '../assets/gramophone.webp'
import hourglass from '../assets/hourglass.webp'
import lavaLampStill from '../assets/lava-lamp-still.webp'
import lavaLamp from '../assets/lava-lamp.webp'
import plant from '../assets/plant.webp'
import terrarium from '../assets/terrarium.webp'

defineProps<{ kind: DecorationKind }>()

const pictures: Record<DecorationKind, string> = { candle, hourglass, plant, cactus, clock, lavaLamp, globe, gramophone, terrarium }
/** For those that move, as a flame does: the same picture without that. */
const stills: Partial<Record<DecorationKind, string>> = { candle: candleStill, lavaLamp: lavaLampStill }
</script>

<template>
  <picture>
    <source v-if="stills[kind]" media="(prefers-reduced-motion: reduce)" :srcset="stills[kind]" />
    <img :class="{ moving: stills[kind] }" :src="pictures[kind]" alt="" draggable="false" />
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

/* On a layer of its own. Otherwise, browsers draw a big part of the shelf again with each picture of the animation. */
@media (prefers-reduced-motion: no-preference) {
  .moving {
    will-change: opacity;
  }
}
</style>
