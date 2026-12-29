<script setup lang="ts">
// Decides which books of a list are shown. Always exactly one of them is chosen.
import { useId } from 'vue'

export type BookFilter = 'all' | 'wanted' | 'read' | 'owned'

const chosen = defineModel<BookFilter>({ required: true })
const names: Record<BookFilter, string> = { all: 'All', wanted: 'Want to read', read: 'Read', owned: 'Owned' }
const group = useId()
</script>

<template>
  <div class="filters" role="radiogroup" aria-label="Which books to show">
    <label v-for="(name, filter) in names" :key="filter">
      <input v-model="chosen" type="radio" :name="group" :value="filter" />{{ name }}
    </label>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

label {
  position: relative;
  display: grid;
  min-width: 44px;
  height: 40px;
  padding: 0 14px;
  border-radius: 20px;
  background: var(--color-surface-raised);
  color: var(--color-text-muted);
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 700;
  place-items: center;
  white-space: nowrap;
  transition:
    background-color 0.15s,
    color 0.15s;
}

/* A finger also hits it a little beside it. */
label::after {
  position: absolute;
  content: '';
  inset: -2px;
}

label:has(:checked) {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

label:has(:focus-visible) {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

/* The whole button stands for it. */
input {
  position: absolute;
  margin: 0;
  opacity: 0;
  pointer-events: none;
}

/* On a phone, all of them fit next to each other and fill the row. */
@media (max-width: 440px) {
  .filters {
    gap: 6px;
  }

  label {
    flex: auto;
    padding: 0 8px;
  }
}

@media (hover: hover) {
  label:hover:not(:has(:checked)) {
    background: var(--color-surface-hover);
    color: var(--color-text);
  }

  label:has(:checked):hover {
    background: color-mix(in srgb, var(--color-accent), var(--color-text) 20%);
  }
}

@media (prefers-reduced-motion: reduce) {
  label {
    transition: none;
  }
}
</style>
