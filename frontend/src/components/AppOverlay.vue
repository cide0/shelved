<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef, useId, useTemplateRef } from 'vue'
import { useDialog } from '../dialog.ts'
import IconButton from './IconButton.vue'

const { kept } = defineProps<{
  title: string
  /** Keeps its height, whatever is shown inside. */
  steady?: boolean
  /** "small" is for a few fields or a question. */
  size?: 'small' | 'wide'
  /** Shows a button that leads to what was open before. */
  canGoBack?: boolean
  /** A click beside the overlay doesn't close it. */
  kept?: boolean
}>()
const emit = defineEmits<{ close: []; back: [] }>()

const dialog = useTemplateRef('dialog')
const heading = useTemplateRef('heading')
const content = useTemplateRef('content')
const titleId = useId()

const events = useDialog(dialog, () => emit('close'), () => kept)

/** The part of the screen that the keyboard of a phone leaves free, if it covers the page. */
const free = shallowRef<{ top: string; bottom: string; height: string }>()
function makeRoom() {
  const { offsetTop, height, scale } = window.visualViewport!
  const isCovered = Math.abs(scale - 1) < 0.01 && height < document.documentElement.clientHeight - 1
  free.value = isCovered ? { top: `${offsetTop}px`, bottom: 'auto', height: `${height}px` } : undefined
}
const changes = ['resize', 'scroll'] as const
onMounted(() => changes.forEach((change) => window.visualViewport?.addEventListener(change, makeRoom)))
onBeforeUnmount(() => changes.forEach((change) => window.visualViewport?.removeEventListener(change, makeRoom)))

defineExpose({
  /** After the overlay has changed to something else: shows its beginning, and lets it be read out. */
  startAgain: () => {
    content.value!.scrollTop = 0
    heading.value!.focus()
  },
})
</script>

<template>
  <dialog
    ref="dialog"
    :style="free"
    :aria-labelledby="titleId"
    v-on="events"
  >
    <div class="panel" :class="[size, { steady }]">
      <header :class="{ back: canGoBack }">
        <IconButton v-if="canGoBack" label="Back" @click="emit('back')">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="m14 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" />
          </svg>
        </IconButton>
        <div class="title">
          <h2 :id="titleId" ref="heading" tabindex="-1">{{ title }}</h2>
          <slot name="beside-title" />
        </div>
        <IconButton label="Close" @click="emit('close')">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" />
          </svg>
        </IconButton>
      </header>
      <!-- Stays visible too, and can also be placed beside the rest. -->
      <slot name="beside" />
      <div ref="content" class="content"><slot /></div>
      <!-- Stays visible while the content scrolls. -->
      <slot name="footer" />
    </div>
    <!-- What flies over everything, also over the page beside the overlay. -->
    <slot name="above" />
  </dialog>
</template>

<style scoped>
dialog {
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  padding: 40px 16px;
  border: 0;
  background: none;
  color: inherit;
  container: overlay / size;
}

dialog[open] {
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Darkens the page to about a third of its brightness, whatever its colors are. */
dialog::backdrop {
  background: color-mix(in srgb, var(--color-shadow) 68%, transparent);
}

.panel {
  display: flex;
  width: 100%;
  max-width: 520px;
  max-height: 100%;
  flex-direction: column;
  overflow: hidden;
  border-radius: 12px;
  background: var(--color-surface);
  container-type: inline-size;
}

.steady {
  height: 640px;
}

.small {
  max-width: 460px;
}

.wide {
  max-width: 760px;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 16px 16px 24px;
}

.back {
  gap: 10px;
  padding-left: 16px;
}

.title {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 10px;
}

h2,
:slotted(.beside) {
  /* On very narrow phones, a long word such as "Recommendations" still fits into one line. */
  font-size: min(1.5rem, 7.2cqi);
  line-height: 1.2;
}

h2 {
  min-width: 0;
  margin: 0;
  overflow-wrap: break-word;
  font-weight: 800;
  letter-spacing: -0.02em;
  outline: none;
}

.content {
  /* Otherwise what is positioned inside, such as a text for screen readers, does not scroll with the
     rest and makes the whole dialog longer. */
  position: relative;
  display: grid;
  overflow-y: auto;
  align-content: start;
  overscroll-behavior: contain;
  padding: 4px 0 28px 24px;
  /* The scroll bar takes its place from the empty space on the right, so nothing moves with it. */
  grid-template-columns: calc(100cqi - 48px);
  scrollbar-color: var(--color-border) transparent;
  scrollbar-width: thin;
  /* When something gets the focus, the text below it can be seen too. */
  scroll-padding-block: 28px 72px;
}

@media (max-width: 600px), (max-height: 500px) {
  dialog {
    padding: 16px;
  }
}

/* Next to the keyboard of a phone that is held sideways, everything scrolls together. */
@container overlay (max-height: 300px) {
  .panel {
    overflow-y: auto;
  }

  .content {
    flex: none;
    overflow: visible;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .panel {
    animation: appear 0.15s ease-out;
  }

  dialog::backdrop {
    animation: fade 0.15s ease-out;
  }
}

@keyframes appear {
  from {
    opacity: 0;
    translate: 0 8px;
  }
}

@keyframes fade {
  from {
    opacity: 0;
  }
}
</style>
