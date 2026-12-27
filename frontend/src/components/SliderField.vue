<script setup lang="ts">
// A slider with its name next to it. Everything until it is let go is one change.
const value = defineModel<number>({ required: true })
defineProps<{ label: string; min: number; max: number; step: number }>()
const emit = defineEmits<{ begin: []; end: [] }>()

function slide(event: Event) {
  emit('begin')
  value.value = Number((event.target as HTMLInputElement).value)
}
</script>

<template>
  <label>
    <span>{{ label }}</span>
    <input type="range" :min="min" :max="max" :step="step" :value="value" @input="slide" @change="emit('end')" />
  </label>
</template>

<style scoped>
label {
  display: grid;
  align-items: center;
  font-weight: 600;
  gap: 12px;
  grid-template-columns: 52px minmax(0, 1fr);
}

input {
  width: 100%;
  height: 44px;
  margin: 0;
  appearance: none;
  background: linear-gradient(var(--color-surface-hover) 0 0) center / 100% 6px no-repeat;
  cursor: pointer;
}

/* A list of both would be left out by each browser, as it only knows one of them. */
input::-webkit-slider-thumb {
  width: 24px;
  height: 24px;
  appearance: none;
  background: var(--color-text);
  border-radius: 50%;
}

input::-moz-range-thumb {
  width: 24px;
  height: 24px;
  border: 0;
  background: var(--color-text);
  border-radius: 50%;
}

input:focus-visible {
  border-radius: 12px;
}
</style>
