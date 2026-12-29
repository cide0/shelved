<script setup lang="ts">
// The button in the menu bar on computers, and the wheel itself. On phones, only the shop opens it.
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

/* An inner shadow as the border, so that the button keeps its size and the focus frame stays free. */
.ready {
  box-shadow: inset 0 0 0 2px var(--color-accent);
}

@media (prefers-reduced-motion: no-preference) {
  g {
    transition: transform 0.4s cubic-bezier(0.2, 0.8, 0.3, 1.2);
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

/* The shop has the wheel here, and ShopButton.vue shows that a spin is waiting. When the wheel closes, the focus goes back
   to that button. */
@media (max-width: 759px), (max-height: 500px) {
  .wheel {
    display: none;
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
