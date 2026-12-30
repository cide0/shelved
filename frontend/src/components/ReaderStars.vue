<script setup lang="ts">
// What the readers at Hardcover think of a book on average.
import { computed } from 'vue'
import type { ReaderRating } from '../../../shared/recommendations.ts'
import StarIcon from './StarIcon.vue'

const { rating, detailed } = defineProps<{
  rating: ReaderRating
  /** Also says how many readers there are, and where. */
  detailed?: boolean
}>()

const average = computed(() => rating.average.toFixed(1))
const readers = computed(() => `${rating.count.toLocaleString('en')} ${rating.count === 1 ? 'reader' : 'readers'} at Hardcover`)
</script>

<template>
  <span class="rating">
    <StarIcon class="star" width="16" height="16" />
    <span class="hidden">{{ average }} of 5 stars{{ detailed ? ` from ${readers}` : ' at Hardcover' }}</span>
    <span aria-hidden="true">
      <strong>{{ average }}</strong>
      <span v-if="detailed" class="count"><span class="dot"> · </span>{{ readers }}</span>
    </span>
  </span>
</template>

<style scoped>
.rating {
  position: relative;
  display: inline-flex;
  align-items: baseline;
  font-variant-numeric: tabular-nums;
  gap: 4px;
  line-height: 1.3;
}

/*
 * The star looks level when most of its yellow is, and that is below the middle of its box, as it gets wider towards its
 * legs: 12.5 of 24 from the top is at half the height of the digits. The star stands on their baseline, and whole pixels
 * keep it from being rounded in another direction than the text. Its margin keeps it from making the line taller.
 */
.star {
  position: relative;
  top: round(16px * (24 - 12.5) / 24 - 0.5cap, 1px);
  flex: none;
  margin-top: -4px;
  color: var(--color-badge);
}

.star :deep(path) {
  fill: currentColor;
}

strong {
  color: var(--color-text);
  font-weight: 700;
}
</style>
