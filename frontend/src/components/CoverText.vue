<script setup lang="ts">
// The label with its text inside a drawing of a cover.
import type { Lettering } from '../designs/text.ts'

defineProps<{ lettering: Lettering }>()
</script>

<template>
  <g :font-family="lettering.family" :text-anchor="lettering.centered ? 'middle' : undefined" :fill="lettering.ink">
    <rect v-bind="lettering.box" rx="3" :fill="lettering.ground" />
    <rect
      v-if="lettering.frame"
      :x="lettering.frame.x"
      :y="lettering.frame.y"
      :width="lettering.frame.width"
      :height="lettering.frame.height"
      rx="2"
      fill="none"
      :stroke="lettering.ink"
      :stroke-width="lettering.frame.stroke"
    />
    <g :transform="lettering.start && `translate(${lettering.start.x} ${lettering.start.y}) rotate(-90)`">
      <text
        v-for="(line, i) in lettering.lines"
        :key="i"
        :x="line.x"
        :y="line.y"
        :font-size="line.size"
        :font-weight="line.weight"
      >{{ line.text }}</text>
    </g>
  </g>
</template>

<style scoped>
/* Otherwise a browser may round the width of each letter, and a text is not as wide as it was measured. */
text {
  text-rendering: geometricPrecision;
}
</style>
