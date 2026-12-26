<script setup lang="ts">
// A button on the paper of a book: a round icon and a text next to it.
</script>

<template>
  <button type="button">
    <span><slot name="icon" /></span>
    <slot />
  </button>
</template>

<style scoped>
button {
  display: flex;
  min-height: 48px;
  align-items: center;
  padding: 0;
  border: 0;
  border-radius: 24px;
  background: none;
  color: var(--color-ink);
  cursor: pointer;
  font-weight: 700;
  gap: 12px;
  line-height: 1.4;
}

/* The page cuts off everything outside of it. */
button:focus-visible {
  outline-offset: -2px;
}

span {
  display: grid;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--color-ink-accent);
  color: var(--color-text);
  place-items: center;
  transition: background-color 0.15s;
}

@media (hover: hover) {
  button:hover span {
    background: color-mix(in srgb, var(--color-ink-accent), var(--color-text) 15%);
  }
}

span :slotted(svg) {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}
</style>
