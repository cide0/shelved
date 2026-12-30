<script setup lang="ts">
// A line in the menu of a row: something that it does, or that can be switched on and off. The icon is in the slot.
const { checked = undefined, disabled, danger } = defineProps<{
  text: string
  /** A short explanation below the text. */
  note?: string
  /** Only for something that can be switched on and off. */
  checked?: boolean
  disabled?: boolean
  /** It takes something away, so it is red. */
  danger?: boolean
}>()
const emit = defineEmits<{ choose: [] }>()
</script>

<template>
  <!-- Not really disabled, as a disabled button loses the focus. -->
  <button
    type="button"
    :class="{ danger }"
    :role="checked === undefined ? undefined : 'checkbox'"
    :aria-checked="checked"
    :aria-disabled="disabled || undefined"
    @click="disabled || emit('choose')"
  >
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><slot /></svg>
    <span class="text">
      {{ text }}
      <small v-if="note">{{ note }}</small>
    </span>
    <span v-if="checked !== undefined" class="box">
      <svg v-if="checked" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
    </span>
  </button>
</template>

<style scoped>
button {
  display: flex;
  width: 100%;
  min-height: 48px;
  align-items: center;
  padding: 6px 14px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--color-text);
  cursor: pointer;
  font-weight: 600;
  gap: 14px;
  text-align: left;
  transition: background-color 0.15s;
}

button:focus-visible {
  outline-offset: -2px;
}

button:not([aria-disabled]):active {
  background: var(--pressed, var(--color-surface-hover));
}

/* Like the red buttons. */
.danger {
  --pressed: color-mix(in srgb, var(--color-danger) 12%, transparent);

  color: var(--color-danger);
}

[aria-disabled] {
  color: var(--color-border);
  cursor: not-allowed;
}

.text {
  min-width: 0;
  flex: 1;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

small {
  display: block;
  margin-top: 2px;
  color: var(--color-text-muted);
  font-size: 0.8125rem;
  font-weight: 400;
}

.box {
  display: grid;
  width: 22px;
  height: 22px;
  flex: none;
  border: 2px solid var(--color-border);
  border-radius: 6px;
  place-items: center;
}

[aria-checked='true'] .box {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
}

[aria-disabled] .box {
  opacity: 0.5;
}

svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.box svg {
  stroke-width: 3.5;
}

@media (hover: hover) {
  button:not([aria-disabled]):hover {
    background: var(--pressed, var(--color-surface-hover));
  }
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
}
</style>
