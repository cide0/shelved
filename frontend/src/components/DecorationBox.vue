<script setup lang="ts">
// The name of a clicked decoration or of the dog bed, and the button that puts it away. It is not a part of the shelf, so it has the same
// size at every zoom.
import { computed, onMounted, useTemplateRef } from 'vue'
import AppButton from './AppButton.vue'

const { x, top, bottom, byKeyboard } = defineProps<{
  name: string
  /** The middle of it on the screen, its upper edge, and where the room below it starts. */
  x: number
  top: number
  bottom: number
  /** The button gets the focus then. */
  byKeyboard: boolean
}>()
const emit = defineEmits<{
  putAway: []
  /** The Tab key on the button. */
  leave: [KeyboardEvent]
}>()

const height = 101
const place = computed(() => {
  const below = bottom + 8
  const above = top - 8 - height
  const isBelow = below + height + 8 <= window.innerHeight
  return { '--x': `${x}px`, top: `${isBelow ? below : Math.max(8, above)}px`, height: `${height}px` }
})

const box = useTemplateRef('box')
onMounted(() => byKeyboard && box.value!.querySelector('button')!.focus({ preventScroll: true }))
</script>

<template>
  <Teleport to="body">
    <div
      ref="box"
      class="decoration"
      role="group"
      :aria-label="name"
      :style="place"
      @keydown.tab="emit('leave', $event)"
      @wheel.prevent
    >
      <p aria-hidden="true">{{ name }}</p>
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
  justify-content: space-between;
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

.decoration button {
  min-height: 44px;
  padding-inline: 20px;
  white-space: nowrap;
}
</style>
