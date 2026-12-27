<script setup lang="ts">
// Mixes a color for the plastic shelf, while the shelf next to it shows it. It is no window of its own: the shelf can
// still be moved and zoomed.
import { nextTick, onMounted, onUnmounted, useId, useTemplateRef } from 'vue'
import { readyColors } from '../../../shared/shelf.ts'
import AppButton from './AppButton.vue'
import ColorField from './ColorField.vue'
import IconButton from './IconButton.vue'

const color = defineModel<string>({ required: true })
const emit = defineEmits<{
  /** Keeps the color. */
  done: []
  /** The old color comes back. */
  close: []
}>()

/** Esc belongs to a window on top of the page or to the search first. */
function pressEsc(event: KeyboardEvent) {
  if (event.key !== 'Escape' || document.querySelector('dialog[open], .held')) return
  if (!(event.target as Element).closest?.('[role="search"]')) emit('close')
}

const titleId = useId()
const panel = useTemplateRef('panel')
onMounted(async () => {
  window.addEventListener('keydown', pressEsc)
  // The shop gives the focus back to its button first.
  await nextTick()
  panel.value?.focus({ preventScroll: true })
})
onUnmounted(() => {
  window.removeEventListener('keydown', pressEsc)
  if (document.activeElement === document.body) document.querySelector<HTMLElement>('[data-balance]')?.focus()
})
</script>

<template>
  <section
    ref="panel"
    role="dialog"
    :aria-labelledby="titleId"
    tabindex="-1"
  >
    <header>
      <h2 :id="titleId">Shelf color</h2>
      <IconButton label="Close" @click="emit('close')">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </IconButton>
    </header>
    <ColorField v-model="color" />
    <div class="ready" role="group" aria-label="Ready colors">
      <button
        v-for="ready in readyColors"
        :key="ready.name"
        type="button"
        :aria-label="ready.name"
        :aria-pressed="ready.color === color"
        :style="{ background: ready.color }"
        @click="color = ready.color"
      />
    </div>
    <AppButton class="done" @click="emit('done')">Done</AppButton>
  </section>
</template>

<style scoped>
section {
  display: flex;
  width: 342px;
  flex: none;
  flex-direction: column;
  padding: 12px 20px 20px;
  border: 1px solid var(--color-surface-hover);
  border-radius: 12px;
  background: var(--color-surface);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--color-shadow) 80%, transparent);
  gap: 16px;
  outline: none;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-right: -8px;
}

h2 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.ready {
  display: flex;
  justify-content: space-between;
}

.ready button {
  position: relative;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-text) 25%, transparent);
  cursor: pointer;
}

@media (max-width: 349px), (max-height: 500px) {
  .ready button {
    width: 28px;
    height: 28px;
  }
}

/* Fingers also hit the space between them. */
.ready button::after {
  position: absolute;
  content: '';
  inset: -6px -3px;
}

.ready [aria-pressed='true'] {
  box-shadow:
    0 0 0 3px var(--color-surface),
    0 0 0 5px var(--color-accent);
}

.ready button:focus-visible {
  outline: 2px solid var(--color-text);
  outline-offset: 4px;
}

@media (max-width: 759px) and (min-height: 501px) {
  section {
    width: auto;
    padding: 8px 16px 16px;
    gap: 14px;
  }
}

/* Small screens: the shelf needs its part of them too. */
@media (max-height: 660px) {
  section {
    padding: 6px 16px 12px;
    gap: 10px;
  }

  .done {
    min-height: 44px;
  }
}

@media (max-height: 500px) {
  section {
    width: 300px;
    justify-content: space-between;
  }
}
</style>
