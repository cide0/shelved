<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { user } from '../session.ts'
import { spinsLeft, useClock } from '../spins.ts'
import AppOverlay from './AppOverlay.vue'
import IconButton from './IconButton.vue'

useClock()

const isOpen = ref(false)
/** Only loaded when it is needed, as it is large. */
const overlay = shallowRef<typeof import('./WheelOverlay.vue').default>()
const failed = ref(false)

async function open() {
  isOpen.value = true
  try {
    overlay.value ??= (await import('./WheelOverlay.vue')).default
  } catch {
    failed.value = true
  }
}

defineExpose({ open })
</script>

<template>
  <IconButton class="wheel" :class="{ ready: spinsLeft > 0 }" label="Wheel of Fortune" @click="open">
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <g>
        <circle cx="12" cy="13" r="8.5" />
        <circle cx="12" cy="13" r="1.6" />
        <path
          d="M12 4.5v6.9M12 14.6v6.9M3.5 13h6.9M13.6 13h6.9M6 7l4.9 4.9M13.1 14.1 18 19M18 7l-4.9 4.9M10.9 14.1 6 19"
        />
      </g>
      <path d="M9.6 1.4h4.8L12 5z" fill="currentColor" />
    </svg>
  </IconButton>
  <template v-if="user && isOpen">
    <component :is="overlay" v-if="overlay" @close="isOpen = false" />
    <AppOverlay v-else-if="failed" title="Wheel of Fortune" size="small" @close="isOpen = false">
      <p role="alert">The wheel can’t be loaded. Reload the page to try again.</p>
    </AppOverlay>
  </template>
</template>

<style scoped>
svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

g {
  transform-box: view-box;
  transform-origin: 12px 13px;
}

p {
  margin: 0;
  color: var(--color-danger);
}

/* Also without any movement, a spin that is waiting can be seen. */
.ready {
  box-shadow:
    0 0 0 1px var(--color-purple-300),
    0 0 6px color-mix(in srgb, var(--color-purple-400) 80%, transparent),
    0 0 14px color-mix(in srgb, var(--color-purple-500) 55%, transparent),
    inset 0 0 6px color-mix(in srgb, var(--color-purple-400) 45%, transparent);
}

@media (prefers-reduced-motion: no-preference) {
  g {
    transition: transform 0.4s cubic-bezier(0.2, 0.8, 0.3, 1.2);
  }

  .ready {
    animation: glow 2s ease-in-out infinite;
  }

  .ready g {
    animation: nudge 4s ease-in-out infinite;
  }
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .wheel:hover g {
    transform: rotate(60deg);
  }
}

@keyframes glow {
  50% {
    box-shadow:
      0 0 0 1px var(--color-purple-100),
      0 0 9px var(--color-purple-300),
      0 0 22px color-mix(in srgb, var(--color-purple-400) 75%, transparent),
      inset 0 0 8px color-mix(in srgb, var(--color-purple-300) 60%, transparent);
  }
}

@keyframes nudge {
  0%,
  70%,
  100% {
    transform: rotate(0deg);
  }
  80% {
    transform: rotate(75deg);
  }
  90% {
    transform: rotate(55deg);
  }
}
</style>
