<script setup lang="ts">
// The round handle that tilts a picked book, and the button that lays it down. They are not a part of the
// shelf, so they have the same size at every zoom.
import { computed } from 'vue'
import type { Pose } from '../../../shared/shelf.ts'
import type { Size } from '../arrange/geometry.ts'
import { buttonTop, handleEnd, handlePlace, type End } from '../controls.ts'
import type { OnScreen } from '../shelf.ts'
import AppButton from './AppButton.vue'
import IconButton from './IconButton.vue'

const { size, pose, onScreen, top, bottom, turning } = defineProps<{
  size: Size
  pose: Pose
  onScreen: OnScreen
  /** The upper edge of the part of the screen with the shelf. */
  top: number
  /** How far down the button may go. */
  bottom: number
  /** While the handle is held. */
  turning: boolean
  /** Whether the title of another book is shown, which may be in the same place as the button. */
  covered: boolean
}>()

const emit = defineEmits<{ grab: [PointerEvent]; tilt: [degrees: number]; turnTo: [angle: number] }>()

const screen = computed(() => ({ width: window.innerWidth, height: bottom, top }))
// The handle stays at the same end of the book as long as it is held.
const end = computed<End>((before) =>
  turning && before ? before : handleEnd(size, pose, onScreen, screen.value),
)
const handle = computed(() => handlePlace(size, pose, onScreen, end.value))
const isFlat = computed(() => Math.abs(Math.abs(pose.angle) - 90) < 45)
const button = computed(() => ({
  '--x': `${onScreen.left + pose.x * onScreen.scale}px`,
  top: `${buttonTop(size, pose, onScreen, screen.value, end.value)}px`,
}))
</script>

<template>
  <Teleport to="body">
    <div
      class="stem"
      :style="{
        width: `${handle.stem.length}px`,
        translate: `${handle.stem.x}px ${handle.stem.y}px`,
        rotate: `${handle.stem.angle}rad`,
      }"
    />
    <IconButton
      class="handle"
      variant="accent"
      label="Tilt this book"
      :style="{ left: `${handle.x}px`, top: `${handle.y}px` }"
      @pointerdown.prevent="!$event.button && emit('grab', $event)"
      @keydown.left.prevent="emit('tilt', -5)"
      @keydown.right.prevent="emit('tilt', 5)"
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path d="M4.5 9.5A8 8 0 0 1 19 9M19.500 4.500V9H15M19.500 14.500A8 8 0 0 1 5 15M4.500 19.500V15H9" />
      </svg>
    </IconButton>
    <AppButton
      v-if="!turning"
      class="lay"
      :class="{ covered }"
      variant="raised"
      :style="button"
      @click="emit('turnTo', isFlat ? 0 : 90)"
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path v-if="isFlat" d="M10 3h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 7h6" />
        <path v-else d="M4 13h16a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM7 13v6" />
      </svg>
      {{ isFlat ? 'Stand up' : 'Lay down' }}
    </AppButton>
  </Teleport>
</template>

<style scoped>
.stem {
  position: fixed;
  top: -1px;
  left: 0;
  height: 2px;
  background: var(--color-accent);
  pointer-events: none;
  transform-origin: 0 50%;
}

.handle {
  position: fixed;
  margin: -24px 0 0 -24px;
  box-shadow: 0 6px 18px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  cursor: grab;
  touch-action: none;
}

.handle:active {
  cursor: grabbing;
}

.lay {
  position: fixed;
  left: var(--x);
  display: flex;
  height: 48px;
  align-items: center;
  padding: 0 22px 0 18px;
  box-shadow: 0 8px 24px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  gap: 10px;
  /* In the middle of the book, but never outside of the screen. 100% is the size of the button. */
  translate: clamp(12px - var(--x), -50%, 100vw - 12px - var(--x) - 100%);
  white-space: nowrap;
}

/* The keyboard can still reach it. */
.covered:not(:focus-visible) {
  opacity: 0;
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}
</style>
