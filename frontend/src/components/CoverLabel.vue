<script setup lang="ts">
// The small plain label on the front of an unboxed cover. It fills its element, whatever size that has.
import { computed } from 'vue'

const { title } = defineProps<{ title: string; author: string }>()

/** In hundredths of the cover's width. Long titles and long words get smaller letters. */
const size = computed(() => {
  const longest = Math.max(...title.split(/[\s-]+/).map((word) => word.length))
  return Math.max(5.2, Math.min(9.5, 98 / longest, Math.sqrt(5000 / title.length)))
})
/** How many lines of it fit above the author. */
const lines = computed(() => Math.floor(72 / size.value))
</script>

<template>
  <div class="place">
    <div class="label" :style="{ '--size': size }">
      <strong :style="{ '-webkit-line-clamp': lines }">{{ title }}</strong>
      <small>{{ author }}</small>
    </div>
  </div>
</template>

<style scoped>
.place {
  position: absolute;
  container-type: size;
  inset: 0;
}

/* The unit is a hundredth of the width of a normal cover. A phone that is held sideways shows a very wide one. */
.label {
  --unit: min(1cqw, 0.667cqh);

  position: absolute;
  top: 13%;
  left: 50%;
  display: grid;
  width: calc(70 * var(--unit));
  padding: calc(9 * var(--unit)) calc(5 * var(--unit));
  border: max(1px, 0.7 * var(--unit)) solid var(--on-book);
  border-radius: calc(1.5 * var(--unit));
  background: var(--book);
  box-shadow: 0 0 0 calc(1.8 * var(--unit)) var(--book);
  color: var(--on-book);
  gap: calc(3 * var(--unit));
  text-align: center;
  translate: -50%;
}

strong,
small {
  display: -webkit-box;
  overflow: hidden;
  min-width: 0;
  -webkit-box-orient: vertical;
  overflow-wrap: anywhere;
}

strong {
  /* Otherwise the last line loses the lower ends of its letters. */
  padding-bottom: 0.12em;
  margin-bottom: -0.12em;
  font-size: calc(var(--size) * var(--unit));
  font-weight: 800;
  letter-spacing: -0.01em;
  line-height: 1.08;
}

small {
  font-size: calc(5.2 * var(--unit));
  font-weight: 600;
  line-height: 1.25;
  -webkit-line-clamp: 2;
}
</style>
