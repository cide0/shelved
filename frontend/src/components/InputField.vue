<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'

defineOptions({ inheritAttrs: false })

const { type = 'text', hint, error, describedBy } = defineProps<{
  label: string
  /** Only for screen readers, when an icon or a placeholder says enough. */
  labelHidden?: boolean
  type?: 'text' | 'password'
  multiline?: boolean
  /** Shows a button that empties the field. */
  clearable?: boolean
  hint?: string
  /** Shown in red in place of the hint. */
  error?: string
  /** The id of a further text about the field, which screen readers read after the hint or the error. */
  describedBy?: string
}>()
const value = defineModel<string>({ required: true })

const id = useId()
const descriptions = computed(() => [(error || hint) && `${id}-text`, describedBy].filter(Boolean).join(' ') || undefined)
const shown = ref(false)

// A shown password is a text for the browser, which must not correct it or send it to a spell checker.
const exactly = { autocapitalize: 'none', autocorrect: 'off', spellcheck: false } as const

const input = useTemplateRef('input')
function clear(event: MouseEvent) {
  value.value = ''
  // The button is gone now. After a tap beside the field, no keyboard opens.
  if (document.activeElement === event.currentTarget) input.value!.focus()
}
</script>

<template>
  <div class="field">
    <label v-if="!labelHidden" :for="id">{{ label }}</label>
    <div class="box" :class="{ icon: $slots.icon }">
      <slot name="icon" />
      <textarea
        v-if="multiline"
        rows="2"
        v-bind="$attrs"
        :id="id"
        v-model="value"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="descriptions"
      />
      <input
        v-else
        v-bind="{ ...(type === 'password' && exactly), ...$attrs }"
        :id="id"
        ref="input"
        v-model="value"
        :aria-label="labelHidden ? label : undefined"
        :type="shown ? 'text' : type"
        :class="{ short: type === 'password' || clearable }"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="descriptions"
      />
      <!-- Without the mousedown, a click leaves the cursor in the input. -->
      <button
        v-if="type === 'password'"
        type="button"
        :aria-label="shown ? 'Hide password' : 'Show password'"
        @mousedown.prevent
        @click="shown = !shown"
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <g fill="none" stroke="currentColor" stroke-width="2">
            <path d="M2.5 12C4.5 8 8 5.5 12 5.5s7.5 2.5 9.5 6.5c-2 4-5.5 6.5-9.5 6.5S4.5 16 2.5 12Z" />
            <circle cx="12" cy="12" r="3" />
            <path v-if="shown" d="M4 4l16 16" />
          </g>
        </svg>
      </button>
      <button v-if="clearable && value" type="button" aria-label="Clear" @mousedown.prevent @click="clear">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="m7 7 10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </button>
    </div>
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

.box {
  position: relative;
}

input,
textarea {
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

textarea {
  height: auto;
  min-height: 70px;
  padding-block: 10px;
  line-height: 1.4;
  resize: vertical;
}

@media (hover: hover) {
  input:hover,
  textarea:hover {
    border-color: var(--color-text);
  }
}

input:focus-visible,
textarea:focus-visible {
  border-color: var(--color-accent);
  outline-offset: -1px;
}

input[aria-invalid],
textarea[aria-invalid] {
  border-color: var(--color-danger);
}

input::placeholder {
  color: var(--color-text-muted);
  opacity: 1;
}

.icon input {
  padding-left: 44px;
}

.icon > :slotted(svg) {
  position: absolute;
  top: 14px;
  left: 14px;
  color: var(--color-text-muted);
  pointer-events: none;
}

/* Long texts end before the button. */
.short {
  padding-right: 48px;
}

/* Edge has a button of its own. */
input::-ms-reveal {
  display: none;
}

button {
  position: absolute;
  top: 0;
  right: 0;
  display: grid;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 0;
  border-radius: 16px;
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;
  place-items: center;
  transition: color 0.15s;
}

@media (hover: hover) {
  button:hover {
    color: var(--color-text);
  }
}

button:focus-visible {
  color: var(--color-text);
  outline-offset: -8px;
}

p {
  margin: 8px 0 0;
  color: var(--color-text-muted);
  /* Errors can contain a long username. */
  overflow-wrap: anywhere;
}

.error {
  color: var(--color-danger);
}
</style>
