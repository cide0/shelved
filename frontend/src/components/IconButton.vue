<script setup lang="ts">
const { variant = 'neutral' } = defineProps<{
  /** Read out by screen readers, as the icon alone says nothing to them. */
  label: string
  variant?: 'neutral' | 'accent' | 'danger'
}>()
</script>

<template>
  <button type="button" :class="variant" :aria-label="label"><slot /></button>
</template>

<style scoped>
button {
  display: grid;
  width: 48px;
  height: 48px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  place-items: center;
  transition:
    background-color 0.15s,
    scale 0.15s;
}

/* The red icon says enough, so the button itself looks like the others. */
.danger {
  background: var(--color-surface-raised);
  color: var(--color-danger);
}

.neutral {
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.accent {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

@media (hover: hover) {
  button:hover {
    scale: 1.04;
  }

  .neutral:hover,
  .danger:hover {
    background: var(--color-surface-hover);
  }

  .accent:hover {
    background: color-mix(in srgb, var(--color-accent), var(--color-text) 20%);
  }
}

button:active {
  scale: 0.96;
}

.neutral:active,
.danger:active {
  background: var(--color-surface-hover);
}

.accent:active {
  background: color-mix(in srgb, var(--color-accent), var(--color-background) 15%);
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }

  button:hover,
  button:active {
    scale: none;
  }
}
</style>
