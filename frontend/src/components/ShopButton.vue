<script setup lang="ts">
// The balance in the menu bar. It opens the shop, and the box for a random cover from there.
import { ref, useTemplateRef, watch } from 'vue'
import { balance, coinsFlying } from '../coins.ts'
import { useCoinWiggle } from '../coinWiggle.ts'
import CoinBalance from './CoinBalance.vue'
import ShopOverlay from './ShopOverlay.vue'
import UnboxOverlay from './UnboxOverlay.vue'

const emit = defineEmits<{
  /** A spin on the wheel was bought. */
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
    :class="{ still: coinsFlying || wiggling }"
    @click="open = 'shop'"
  >
    <span class="hidden">Shop, you have </span>
    <CoinBalance class="content" />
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

/* A balance with seven digits also fits next to the buttons. */
@media (max-width: 479px) {
  button {
    padding: 0 12px 0 8px;
  }

  .content {
    gap: 6px;
  }
}

@media (max-width: 379px) {
  button {
    height: 44px;
    padding: 0 10px 0 7px;
    font-size: 0.875rem;
  }

  .content {
    gap: 5px;
  }
}

@media (max-width: 349px) {
  button {
    height: 40px;
    padding: 0 8px 0 5px;
  }

  .content {
    gap: 4px;
  }
}
</style>
