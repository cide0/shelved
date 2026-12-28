<script setup lang="ts">
// The name of a clicked decoration or of the dog bed, what else can be done with it, and the button that puts it away.
// It is not a part of the shelf, so it has the same size at every zoom.
import { computed, onMounted, useTemplateRef } from 'vue'
import AppButton from './AppButton.vue'

const { x, top, bottom, lowest, byKeyboard, height = 101 } = defineProps<{
  name: string
  /** The middle of it on the screen, its upper edge, and where the room below it starts. */
  x: number
  top: number
  bottom: number
  /** How far down the box may go. */
  lowest: number
  /** The first field or button gets the focus then. */
  byKeyboard: boolean
  /** How much room it needs. */
  height?: number
}>()
const emit = defineEmits<{
  putAway: []
  /** The Tab key on the last button, or backwards on the first field or button. */
  leave: [KeyboardEvent]
}>()

const place = computed(() => {
  const below = bottom + 8
  const isBelow = below + height + 8 <= lowest
  if (isBelow || top - 8 - height < 8) return { '--x': `${x}px`, top: `${isBelow ? below : 8}px` }
  // Held at its lower edge, so that it grows upwards if a text about a problem is added.
  return { '--x': `${x}px`, bottom: `${window.innerHeight - top + 8}px` }
})

const box = useTemplateRef('box')
const fields = () => [...box.value!.querySelectorAll<HTMLElement>('input, button:enabled')]
onMounted(() => byKeyboard && fields()[0]!.focus({ preventScroll: true }))

function tab(event: KeyboardEvent) {
  if (event.target === fields().at(event.shiftKey ? 0 : -1)) emit('leave', event)
}
</script>

<template>
  <Teleport to="body">
    <div
      ref="box"
      class="decoration"
      role="group"
      :aria-label="name"
      :style="place"
      @keydown.tab="tab"
      @wheel.prevent
    >
      <p aria-hidden="true">{{ name }}</p>
      <slot />
      <AppButton variant="outlined" @click="emit('putAway')">Put away</AppButton>
    </div>
  </Teleport>
</template>

<style scoped>
.decoration {
  position: fixed;
  left: var(--x);
  display: flex;
  box-sizing: border-box;
  flex-direction: column;
  gap: 10px;
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  touch-action: none;
  /* In the middle of what was clicked, but never outside of the screen. 100% is the size of the box. */
  translate: clamp(8px - var(--x), -50%, 100vw - 8px - var(--x) - 100%);
}

p {
  margin: 0;
  font-weight: 700;
  line-height: 1.4;
}

.decoration > button {
  min-height: 44px;
  padding-inline: 20px;
  white-space: nowrap;
}
</style>
