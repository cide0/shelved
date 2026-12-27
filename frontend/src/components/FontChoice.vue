<script setup lang="ts">
// The font of all texts on a cover. Each name is shown in its own font, so these are only loaded when the list is open.
import { computed, ref } from 'vue'
import { coverFonts, fontById } from '../../../shared/designs.ts'

const font = defineModel<string>({ required: true })
defineProps<{
  /** Without a button that opens the list first. */
  open?: boolean
}>()

const isOpen = ref(false)
const current = computed(() => fontById(font.value)!)
</script>

<template>
  <div class="row">
    <h2>Font</h2>
    <button
      v-if="!open"
      type="button"
      class="choice"
      :aria-expanded="isOpen"
      :aria-label="`Font: ${current.name}`"
      @click="isOpen = !isOpen"
    >
      <span :style="{ fontFamily: current.family, fontWeight: current.bold }">{{ current.name }}</span>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m6 9.5 6 6 6-6" /></svg>
    </button>
  </div>
  <div v-if="open || isOpen" class="fonts" role="group" aria-label="Font">
    <button
      v-for="{ id, name, family, bold, size } in coverFonts"
      :key="id"
      type="button"
      :aria-pressed="id === font"
      :style="{ fontFamily: family, fontSize: `${Math.round(18 * size)}px`, fontWeight: bold }"
      @click="font = id"
    >
      {{ name }}
    </button>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}

button {
  border: 0;
  background: var(--color-surface-raised);
  color: inherit;
  cursor: pointer;
}

.choice {
  display: flex;
  min-height: 44px;
  align-items: center;
  padding: 0 14px 0 18px;
  border-radius: 22px;
  font-size: 1.0625rem;
  font-weight: 700;
  gap: 8px;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.6;
}

[aria-expanded='true'] svg {
  rotate: 180deg;
}

.fonts {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.fonts button {
  overflow: hidden;
  height: 52px;
  padding: 0 10px;
  border-radius: 12px;
  line-height: 1.1;
  white-space: nowrap;
}

.fonts [aria-pressed='true'] {
  box-shadow: inset 0 0 0 3px var(--color-accent);
}

@media (hover: hover) {
  button:hover {
    background: var(--color-surface-hover);
  }
}
</style>
