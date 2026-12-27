<script setup lang="ts">
// A text inside a drawing of a cover, with its label if it has one.
import type { Lettering } from '../designs/text.ts'
import { outlineWidth } from '../spineColors.ts'

defineProps<{ lettering: Lettering }>()
</script>

<template>
  <g :font-family="lettering.family" :text-anchor="lettering.centered ? 'middle' : undefined" :fill="lettering.ink">
    <rect v-if="lettering.ground" v-bind="lettering.box" rx="3" :fill="lettering.ground" />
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
    <!-- All outlines are below all letters, so that no row covers a part of the one next to it. -->
    <g
      v-for="outline in lettering.outline ? [lettering.outline, undefined] : [undefined]"
      :key="outline"
      :transform="lettering.start && `translate(${lettering.start.x} ${lettering.start.y}) rotate(-90)`"
      :stroke="outline"
      stroke-linejoin="round"
    >
      <text
        v-for="(line, i) in lettering.lines"
        :key="i"
        :x="line.x"
        :y="line.y"
        :font-size="line.size"
        :font-weight="line.weight"
        :stroke-width="outline && line.size * (lettering.outlineSize ?? outlineWidth)"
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
