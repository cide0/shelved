<script setup lang="ts">
const { variant = 'accent' } = defineProps<{ variant?: 'accent' | 'raised' | 'outlined' | 'danger' }>()
</script>

<template>
  <button type="button" :class="variant"><slot /></button>
</template>

<style scoped>
button {
  min-height: 48px;
  padding: 8px 24px;
  border: 1px solid transparent;
  border-radius: 24px;
  background: none;
  color: var(--color-text);
  font-weight: 700;
  line-height: 1.2;
  cursor: pointer;
  transition:
    background-color 0.15s,
    border-color 0.15s,
    scale 0.15s;
}

.accent {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.raised {
  background: var(--color-surface-raised);
}

.outlined {
  border-color: var(--color-border);
}

.danger {
  border-color: var(--color-danger);
  color: var(--color-danger);
}

@media (hover: hover) {
  button:hover {
    scale: 1.03;
  }

  .accent:enabled:hover {
    border-color: color-mix(in srgb, var(--color-accent), var(--color-text) 20%);
    background: color-mix(in srgb, var(--color-accent), var(--color-text) 20%);
  }

  .raised:enabled:hover {
    background: var(--color-surface-hover);
  }

  .outlined:enabled:hover {
    border-color: var(--color-text);
  }

  .danger:enabled:hover {
    background: color-mix(in srgb, var(--color-danger) 12%, transparent);
  }
}

button:active {
  scale: 0.98;
}

.accent:enabled:active {
  border-color: color-mix(in srgb, var(--color-accent), var(--color-background) 15%);
  background: color-mix(in srgb, var(--color-accent), var(--color-background) 15%);
}

.raised:enabled:active,
.outlined:enabled:active {
  background: var(--color-surface-hover);
}

.danger:enabled:active {
  background: color-mix(in srgb, var(--color-danger) 20%, transparent);
}

button:disabled {
  border-color: var(--color-surface-hover);
  background: var(--color-surface-hover);
  color: var(--color-text-muted);
  cursor: not-allowed;
  scale: none;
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
