<script setup lang="ts" generic="Value extends string">
// A choice between two things, where both can always be seen.
import { useId } from 'vue'

defineProps<{
  /** Says what is chosen here. */
  label: string
  options: Readonly<Record<Value, string>>
}>()
const chosen = defineModel<Value>({ required: true })
const name = useId()
</script>

<template>
  <div class="switch" role="radiogroup" :aria-label="label">
    <label v-for="(text, value) in options" :key="value">
      <input v-model="chosen" type="radio" :name="name" :value="value" />{{ text }}
    </label>
  </div>
</template>

<style scoped>
.switch {
  display: grid;
  padding: 4px;
  border-radius: 26px;
  background: var(--color-background);
  gap: 4px;
  grid-template-columns: 1fr 1fr;
}

label {
  position: relative;
  display: grid;
  min-height: 44px;
  border-radius: 22px;
  color: var(--color-text-muted);
  cursor: pointer;
  font-weight: 700;
  place-items: center;
  transition:
    background-color 0.15s,
    color 0.15s;
}

label:has(:checked) {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

label:has(:focus-visible) {
  outline: 2px solid var(--color-accent);
}

@media (hover: hover) {
  label:hover {
    color: var(--color-text);
  }
}

/* The whole half stands for it. */
input {
  position: absolute;
  margin: 0;
  cursor: pointer;
  inset: 0;
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  label {
    transition: none;
  }
}
</style>
