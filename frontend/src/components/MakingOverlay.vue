<script setup lang="ts">
// The whole screen while a new cover is made. At the end, the finished book can be turned, and put on the shelf.
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch, watchEffect } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import type { Design } from '../../../shared/designs.ts'
import type { CoveredBook } from '../designs/designing.ts'
import { useDialog } from '../dialog.ts'
import type { makeBook, Making } from '../making/making.ts'
import AppButton from './AppButton.vue'
import NewCoverButtons from './NewCoverButtons.vue'

const { make, design, book } = defineProps<{
  /** It is loaded before, as it is large. */
  make: typeof makeBook
  design: Design
  book: CoveredBook
  use?: () => Promise<FormErrors | undefined>
}>()
const emit = defineEmits<{
  later: []
  /** The animation can't be shown, or not any more. */
  failed: []
}>()

const dialog = useTemplateRef('dialog')
const canvas = useTemplateRef('canvas')
const skipButton = useTemplateRef('skipButton')
const buttons = useTemplateRef('buttons')

const making = shallowRef<Making>()
const step = ref('')
const isReady = ref(false)
const isBroken = ref(false)
let isSkipped = false
let isGone = false

function skip() {
  isSkipped = true
  making.value?.skip()
}

const events = useDialog(dialog, () => {
  // The browser also tells when the dialog was closed together with this.
  if (isGone) return
  if (isReady.value) buttons.value!.keep()
  else skip()
  // When Esc is pressed twice, some browsers close it without asking.
  if (!dialog.value!.open) dialog.value!.showModal()
})

onMounted(async () => {
  focusFirst()
  try {
    const started = await make(canvas.value!, design, book, {
      step: (text) => (step.value = text),
      ready: (ready) => (isReady.value = ready),
      failed: () => (isBroken.value = true),
    })
    if (isGone) return started.stop()
    making.value = started
    if (isSkipped) started.skip()
  } catch (error) {
    console.error(error)
    isBroken.value = true
  }
})
onBeforeUnmount(() => {
  isGone = true
  making.value?.stop()
})

/** "Skip", or the first button at the end. */
function focusFirst() {
  if (isReady.value) buttons.value?.focus()
  else (skipButton.value?.$el as HTMLElement | undefined)?.focus({ preventScroll: true })
}
watch(isReady, () => nextTick(focusFirst))
// Not while the cover is being put on the book, as the answer would be lost.
watchEffect(() => isBroken.value && !buttons.value?.isSending() && emit('failed'))
</script>

<template>
  <dialog
    ref="dialog"
    :class="{ ready: isReady }"
    :aria-label="isReady ? 'Your new cover' : 'Making your cover'"
    @cancel="events.cancel"
    @close="events.close"
  >
    <canvas ref="canvas" role="img" :aria-label="isReady ? `The finished book ${book.title}` : `The book ${book.title} is being made`" />
    <div class="over">
      <p class="step" role="status">{{ step }}</p>
      <NewCoverButtons v-if="isReady" ref="buttons" v-slot="{ sending }" class="choice" :use="use" @later="emit('later')">
        <AppButton variant="raised" :disabled="sending" @click="making?.again()">Watch again</AppButton>
      </NewCoverButtons>
      <AppButton v-else ref="skipButton" variant="raised" @click="skip">Skip</AppButton>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  overflow: hidden;
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  padding: 0;
  border: 0;
  background: var(--color-background);
  color: inherit;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

canvas {
  position: absolute;
  display: block;
  width: 100%;
  height: 100%;
  inset: 0;
}

.ready canvas {
  cursor: grab;
}

.ready canvas:active {
  cursor: grabbing;
}

.over {
  position: absolute;
  right: 0;
  bottom: max(24px, env(safe-area-inset-bottom));
  left: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 16px;
  gap: 16px;
  pointer-events: none;
}

.over :deep(button) {
  pointer-events: auto;
}

.step {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: -0.01em;
  line-height: 1.5;
  text-align: center;
  text-shadow: 0 2px 14px color-mix(in srgb, var(--color-shadow) 80%, transparent);
}

.choice {
  max-width: min(100%, 520px);
}

@media (max-width: 860px) {
  .step {
    font-size: 1.25rem;
  }
}

/* Phones that are held sideways. */
@media (max-height: 500px) {
  .over {
    bottom: max(12px, env(safe-area-inset-bottom));
    gap: 8px;
  }
}
</style>
