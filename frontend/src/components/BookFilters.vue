<script setup lang="ts">
// Buttons that decide which books of a list are shown. Without any of them, it is all books.
export type BookFilter = 'wanted' | 'read' | 'owned'

const chosen = defineModel<BookFilter[]>({ required: true })
const names: Record<BookFilter, string> = { wanted: 'Want to read', read: 'Read', owned: 'Owned' }

function toggle(filter: BookFilter) {
  const others = chosen.value.filter((other) => other !== filter)
  chosen.value = others.length < chosen.value.length ? others : [...others, filter]
}
</script>

<template>
  <div class="filters" role="group" aria-label="Show only">
    <button v-for="(name, filter) in names" :key="filter" type="button" :aria-pressed="chosen.includes(filter)" @click="toggle(filter)">
      {{ name }}
    </button>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

button {
  position: relative;
  height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: 20px;
  background: var(--color-surface-raised);
  color: var(--color-text-muted);
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 700;
  white-space: nowrap;
  transition:
    background-color 0.15s,
    color 0.15s;
}

/* A finger also hits it a little beside it. */
button::after {
  position: absolute;
  content: '';
  inset: -2px;
}

[aria-pressed='true'] {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

@media (hover: hover) {
  button:hover:not([aria-pressed='true']) {
    background: var(--color-surface-hover);
    color: var(--color-text);
  }

  [aria-pressed='true']:hover {
    background: color-mix(in srgb, var(--color-accent), var(--color-text) 20%);
  }
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
}
</style>
