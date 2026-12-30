<script setup lang="ts">
// Three dots at the end of a row in a list. They open its menu, see RowMenu.
defineProps<{
  /** Read out by screen readers. It says which row it belongs to. */
  label: string
}>()
</script>

<template>
  <button type="button" class="dots" :aria-label="label" aria-haspopup="dialog">
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M5 12h.01M12 12h.01M19 12h.01" />
    </svg>
  </button>
</template>

<style scoped>
button {
  display: grid;
  width: 44px;
  height: 44px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;
  place-items: center;
  transition: background-color 0.15s;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 3.5;
}

/* Also shows on rows that have a gray background themselves. */
button:active,
[aria-expanded='true'] {
  background: color-mix(in srgb, var(--color-text) 14%, transparent);
  color: var(--color-text);
}

/* Rows can cut off everything around them. */
button:focus-visible {
  outline-offset: -2px;
}

@media (hover: hover) {
  button:hover:not(:active) {
    background: color-mix(in srgb, var(--color-text) 9%, transparent);
    color: var(--color-text);
  }
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
}
</style>
