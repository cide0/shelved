<script setup lang="ts">
import { useId } from 'vue'

const value = defineModel<number | null>({ required: true })

const id = useId()
const nameOf = (stars: number) => (stars === 1 ? '1 star' : `${stars} stars`)

/** Another click on the chosen star takes the rating back. For a new one, the change comes after this. */
function click(stars: number) {
  if (value.value === stars) value.value = null
}
</script>

<template>
  <div class="rating" role="radiogroup" :aria-labelledby="id">
    <span :id="id" class="label">Your rating</span>
    <!-- For the keyboard and for screen readers. The arrow keys go from here to the stars. -->
    <input
      type="radio"
      class="hidden"
      :name="id"
      value=""
      aria-label="No rating"
      :checked="value === null"
      @change="value = null"
    />
    <div class="stars">
      <label v-for="stars in 5" :key="stars" :class="{ full: stars <= (value ?? 0) }">
        <input
          type="radio"
          class="hidden"
          :name="id"
          :value="stars"
          :aria-label="nameOf(stars)"
          :checked="value === stars"
          @click="click(stars)"
          @change="value = stars"
        />
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="m12 2.5 2.9 6.2 6.800.8-5 4.700 1.300 6.700L12 17.600l-6 3.300 1.300-6.700-5-4.700 6.800-.8z" />
        </svg>
      </label>
    </div>
  </div>
</template>

<style scoped>
.rating {
  position: relative;
  display: flex;
  /* On very narrow screens, the stars are below the text. */
  flex-wrap: wrap;
  align-items: center;
  border-radius: 8px;
}

.label {
  flex: 1;
  white-space: nowrap;
  font-size: 0.875rem;
  font-weight: 600;
}

.stars {
  display: flex;
}

label {
  display: grid;
  width: 44px;
  height: 44px;
  border-radius: 8px;
  color: var(--color-border);
  cursor: pointer;
  place-items: center;
}

.full {
  color: var(--color-accent);
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.full path {
  fill: currentColor;
}

/* Without a rating, the focus is on all stars together. */
label:has(:focus-visible),
.rating:has(> :focus-visible) {
  outline: 2px solid var(--color-accent);
}

@media (hover: hover) {
  label:hover {
    color: var(--color-accent);
  }
}
</style>
