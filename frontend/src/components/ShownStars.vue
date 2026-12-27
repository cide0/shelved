<script setup lang="ts">
// The stars that somebody gave a book, or an average such as 4.3. They are changed with StarRating.vue.
import { computed, useId } from 'vue'

const { stars } = defineProps<{ stars: number }>()

const shape =
  'm12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z'
/** Where the space inside the outline starts and ends. Only there can you see how much of a star is filled. */
const [left, right] = [5.7, 18.3]

const id = useId()
/** The star that is only filled in part, if there is one, and where its filled part ends. */
const partial = computed(() => Math.floor(stars) + 1)
const end = computed(() => left + (stars % 1) * (right - left))
</script>

<template>
  <div class="stars" role="img" :aria-label="`${stars} of 5 stars`">
    <svg v-for="star in 5" :key="star" viewBox="0 0 24 24" :class="{ full: star <= stars }">
      <template v-if="star === partial && stars % 1">
        <clipPath :id="id"><rect :width="end" height="24" /></clipPath>
        <path class="part" :clip-path="`url(#${id})`" :d="shape" />
      </template>
      <path :d="shape" />
    </svg>
  </div>
</template>

<style scoped>
.stars {
  display: flex;
  flex: none;
  gap: 3px;
}

/* Whatever is around them can give them another size. */
svg {
  width: var(--star, 20px);
  height: var(--star, 20px);
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.full path,
.part {
  fill: currentColor;
}

/* It ends with a straight edge, inside the outline of the whole star. */
.part {
  stroke: none;
}
</style>
