<script setup lang="ts">
// The stars that somebody gave a book. They are changed with StarRating.vue.
defineProps<{ stars: number }>()
</script>

<template>
  <div class="stars" role="img" :aria-label="`${stars} of 5 stars`">
    <svg v-for="star in 5" :key="star" viewBox="0 0 24 24" :class="{ full: star <= stars }">
      <path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z" />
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

.full path {
  fill: currentColor;
}
</style>
