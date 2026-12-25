<script setup lang="ts">
// The captcha: ALTCHA's own widget, which lets the browser solve a small calculation in the
// background. It only talks to our backend.
import 'altcha/external'
import 'altcha/altcha.css'
import Worker from 'altcha/workers/pbkdf2?worker'
import type { AltchaWidgetElement } from 'altcha/types/generic'
import { useId, useTemplateRef, watch } from 'vue'

/** The solution for the backend, empty while there is none. */
const solution = defineModel<string>({ required: true })
const working = defineModel<boolean>('working', { required: true })
const error = defineModel<string>('error')

globalThis.$altcha.algorithms.set('PBKDF2/SHA-256', () => new Worker())

// It neither needs the link to its website nor to watch how the mouse moves.
const settings = JSON.stringify({
  hideLogo: true,
  hideFooter: true,
  humanInteractionSignature: false,
})

const widget = useTemplateRef<AltchaWidgetElement>('widget')
defineExpose({ reset: () => widget.value?.reset() })

function change({ detail }: CustomEvent<{ state: string; payload: string | null }>) {
  solution.value = detail.payload ?? ''
  working.value = detail.state === 'verifying'
  if (detail.state === 'verifying') error.value = undefined
  if (detail.state === 'expired') error.value = 'This check is no longer valid. Tick the box again.'
  if (detail.state === 'error') error.value = 'The check did not work. Tick the box again.'
}

const id = useId()

// The checkbox belongs to the widget, so it gets by hand what an InputField has in its template.
watch(
  error,
  (text) => {
    const box = widget.value?.querySelector('input')
    if (text) {
      box?.setAttribute('aria-invalid', 'true')
      box?.setAttribute('aria-describedby', `${id}-text`)
    } else {
      box?.removeAttribute('aria-invalid')
      box?.removeAttribute('aria-describedby')
    }
  },
  { flush: 'post' },
)
</script>

<template>
  <div class="robot-check">
    <altcha-widget
      :id="id"
      ref="widget"
      challenge="/api/captcha"
      type="native"
      language="en"
      :configuration="settings"
      :class="{ wrong: error }"
      @statechange="change"
    />
    <p v-if="error" :id="`${id}-text`" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
altcha-widget {
  --altcha-max-width: none;
  --altcha-padding: 13px 16px;
  --altcha-border-radius: 8px;
  --altcha-border-color: var(--color-border);
  --altcha-color-base: var(--color-surface-raised);
  --altcha-color-base-content: var(--color-text);
  --altcha-checkbox-size: 20px;
  --altcha-checkbox-native-accent-color: var(--color-accent);
  --altcha-checkbox-border-width: 2px;
  --altcha-spinner-color: var(--color-accent);
}

@media (hover: hover) {
  altcha-widget:hover {
    --altcha-border-color: var(--color-text);
  }
}

altcha-widget.wrong {
  --altcha-border-color: var(--color-danger);
}

/* The row has the size of an input field. */
altcha-widget :deep(.altcha-main) {
  height: 48px;
}

altcha-widget :deep(.altcha-checkbox-wrap) {
  gap: 0;
}

altcha-widget :deep(label) {
  padding-left: 12px;
  cursor: pointer;
}

/* The label covers the whole row, so that a click anywhere on it ticks the box. */
altcha-widget :deep(label)::before {
  position: absolute;
  inset: 0;
  content: '';
}

altcha-widget :deep(.altcha-spinner) {
  opacity: 1;
}

/* The text below the row says what is wrong. */
altcha-widget :deep(.altcha-popover) {
  display: none;
}

p {
  margin: 8px 0 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
