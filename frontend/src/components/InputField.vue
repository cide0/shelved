<script setup lang="ts">
import { useId } from 'vue'

defineOptions({ inheritAttrs: false })

const { type = 'text' } = defineProps<{
  label: string
  type?: 'text' | 'password'
  hint?: string
  /** Shown in red in place of the hint. */
  error?: string
}>()
const value = defineModel<string>({ required: true })

const id = useId()
</script>

<template>
  <div class="field">
    <label :for="id">{{ label }}</label>
    <input
      v-bind="$attrs"
      :id="id"
      v-model="value"
      :type="type"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="error || hint ? `${id}-text` : undefined"
    />
    <p v-if="error" :id="`${id}-text`" class="error" role="alert">{{ error }}</p>
    <p v-else-if="hint" :id="`${id}-text`">{{ hint }}</p>
  </div>
</template>

<style scoped>
.field {
  font-size: 0.875rem;
  line-height: 1.2;
}

label {
  display: block;
  margin-bottom: 8px;
  font-weight: 600;
}

input {
  display: block;
  width: 100%;
  height: 48px;
  padding: 0 16px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface-raised);
  color: var(--color-text);
  /* Phones zoom in when the text of an input is smaller than this. */
  font-size: 1rem;
  transition: border-color 0.15s;
}

@media (hover: hover) {
  input:hover {
    border-color: var(--color-text);
  }
}

input:focus-visible {
  border-color: var(--color-accent);
  outline-offset: -1px;
}

input[aria-invalid] {
  border-color: var(--color-danger);
}

p {
  margin: 8px 0 0;
  color: var(--color-text-muted);
}

.error {
  color: var(--color-danger);
}
</style>
