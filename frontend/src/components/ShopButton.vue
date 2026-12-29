<script setup lang="ts">
// The balance in the menu bar, on phones only its coin. It opens the shop, and the box for a random cover from there. On
// phones, it also shows that a spin is waiting, as the wheel is only in the shop there.
import { ref, useTemplateRef, watch } from 'vue'
import { balance, coinsFlying } from '../coins.ts'
import { useCoinWiggle } from '../coinWiggle.ts'
import { spinsLeft } from '../spins.ts'
import CoinBalance from './CoinBalance.vue'
import ShopOverlay from './ShopOverlay.vue'
import UnboxOverlay from './UnboxOverlay.vue'

const emit = defineEmits<{
  /** Opens the wheel, for a spin that was waiting or was just bought. */
  spin: []
}>()

const shown = useTemplateRef('shown')
const { wiggling, wiggle } = useCoinWiggle(() => shown.value?.querySelector('svg'))

// Only the coin reacts when coins are earned, but not when the balance is shown for the first time.
watch(balance, (now, before) => {
  if (now !== undefined && before !== undefined && now > before) wiggle()
})

const open = ref<'shop' | 'box'>()
/** Each box is a new one. */
const boxes = ref(0)

function showSpin() {
  open.value = undefined
  emit('spin')
}
</script>

<template>
  <!-- New coins fly to it. -->
  <button
    v-if="balance !== undefined"
    ref="shown"
    type="button"
    data-balance
    :class="{ still: coinsFlying || wiggling, ready: spinsLeft > 0 }"
    @click="open = 'shop'"
  >
    <span class="hidden">Shop, you have </span>
    <CoinBalance class="content" />
    <span v-if="spinsLeft > 0" class="hidden waiting">, a spin is waiting</span>
  </button>
  <!-- Until the balance is loaded, so that the buttons beside it hardly move then. -->
  <span v-else class="space" />
  <ShopOverlay v-if="open === 'shop'" @close="open = undefined" @unbox="open = 'box'" @spin="showSpin" />
  <UnboxOverlay v-else-if="open === 'box'" :key="boxes" @close="open = undefined" @again="boxes++" />
</template>

<style scoped>
button {
  display: flex;
  height: 48px;
  flex: none;
  align-items: center;
  padding: 0 16px 0 11px;
  border: 0;
  /* As light as the other gray buttons in MenuBar.vue. */
  background: var(--color-surface-hover);
  border-radius: 24px;
  color: inherit;
  cursor: pointer;
  transition: background-color 0.15s;
}

.content {
  gap: 10px;
}

/* On computers, the wheel has a button of its own that says this. */
.waiting {
  display: none;
}

/* About as wide as a balance with four digits. */
.space {
  width: 96px;
}

/* While coins arrive, only the coin in it reacts. */
button:active:not(.still) {
  background: color-mix(in srgb, var(--color-surface-hover), var(--color-text) 10%);
}

@media (hover: hover) {
  button:hover:not(.still) {
    background: color-mix(in srgb, var(--color-surface-hover), var(--color-text) 10%);
  }
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
}

/* On phones, it is as round and as large as the other buttons in MenuBar.vue, and the number is only read aloud. The shop
   shows it. */
@media (max-width: 759px), (max-height: 500px) {
  button {
    width: var(--button, 48px);
    height: var(--button, 48px);
    justify-content: center;
    padding: 0;
    border-radius: 50%;
  }

  /* The same border as in WheelButton.vue. */
  .ready {
    box-shadow: inset 0 0 0 2px var(--color-accent);
  }

  .waiting {
    display: block;
  }

  .content > :deep(span) {
    position: absolute;
    overflow: hidden;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
  }

  .space {
    width: var(--button, 48px);
  }
}
</style>
