<script setup lang="ts">
// The name of a clicked decoration and the button that puts it away. It is not a part of the shelf, so it has the same
// size at every zoom.
import { computed, onMounted, useTemplateRef } from 'vue'
import { decorationNames } from '../../../shared/decorations.ts'
import type { StandingDecoration } from '../decorating.ts'
import { belowBoard, type OnScreen } from '../shelf.ts'
import AppButton from './AppButton.vue'

const { item, screen, byKeyboard } = defineProps<{
  item: StandingDecoration
  screen: OnScreen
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
  const { left, top, scale } = screen
  const below = belowBoard(item.pose, screen) + 8
  const above = top + (item.pose.y - item.height / 2) * scale - 8 - height
  const isBelow = below + height + 8 <= window.innerHeight
  return { '--x': `${left + item.pose.x * scale}px`, top: `${isBelow ? below : Math.max(8, above)}px`, height: `${height}px` }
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
      :aria-label="decorationNames[item.decoration.kind]"
      :style="place"
      @keydown.tab="emit('leave', $event)"
      @wheel.prevent
    >
      <p aria-hidden="true">{{ decorationNames[item.decoration.kind] }}</p>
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
  /* In the middle of the decoration, but never outside of the screen. 100% is the size of the box. */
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
