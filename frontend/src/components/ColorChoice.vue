<script setup lang="ts">
// A color of a part or a shape on a cover: one of the ready ones, or any other.
import { computed, useId } from 'vue'
import { coverColors } from '../../../shared/designs.ts'
import ColorField from './ColorField.vue'

const color = defineModel<string>({ required: true })
/** Whether the color field is open. */
const mixing = defineModel<boolean>('mixing')
defineProps<{ title: string }>()

const isOwn = computed(() => !coverColors.some((ready) => ready.color === color.value))
const titleId = useId()

function choose(ready: string) {
  mixing.value = false
  if (ready !== color.value) color.value = ready
}
</script>

<template>
  <h2 :id="titleId">{{ title }}</h2>
  <div class="colors" role="group" :aria-labelledby="titleId">
    <button
      v-for="ready in coverColors"
      :key="ready.name"
      type="button"
      :aria-label="ready.name"
      :title="ready.name"
      :aria-pressed="ready.color === color"
      @click="choose(ready.color)"
    >
      <i :style="{ background: ready.color }" />
    </button>
    <button
      type="button"
      class="any"
      aria-label="Any other color"
      title="Any other color"
      :aria-pressed="isOwn"
      :aria-expanded="mixing"
      @click="mixing = !mixing"
    >
      <i />
    </button>
  </div>
  <ColorField v-if="mixing" v-model="color" />
</template>

<style scoped>
h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}

.colors {
  display: grid;
  margin: 0 -5px;
  gap: 2px;
  grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
}

button {
  display: grid;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  border-radius: 22px;
  cursor: pointer;
  place-items: center;
}

i {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-text) 20%, transparent);
}

[aria-pressed='true'] i {
  box-shadow:
    0 0 0 3px var(--color-surface),
    0 0 0 6px var(--color-accent);
}

.any i {
  background: conic-gradient(in hsl longer hue, var(--color-hue), var(--color-hue));
}
</style>
