<script setup lang="ts">
// The balance in the menu bar. It opens the shop, and the box for a random cover from there.
import { ref, useTemplateRef, watch } from 'vue'
import { balance } from '../coins.ts'
import { isCalm } from '../device.ts'
import CoinBalance from './CoinBalance.vue'
import ShopOverlay from './ShopOverlay.vue'
import UnboxOverlay from './UnboxOverlay.vue'

const emit = defineEmits<{
  /** A spin on the wheel was bought. */
  spin: []
}>()

const shown = useTemplateRef('shown')
let hop: Animation | undefined

// It hops when coins are earned, but not when it is shown for the first time. Many coins from the wheel land during
// one hop.
watch(balance, (now, before) => {
  if (now === undefined || before === undefined || now <= before || isCalm()) return
  if (hop?.playState === 'running') return
  hop = shown.value?.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: 220, easing: 'ease-out' })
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
  <!-- The coins from the wheel fly to it. -->
  <button v-if="balance !== undefined" ref="shown" type="button" data-balance @click="open = 'shop'">
    <span class="hidden">Shop, you have </span>
    <CoinBalance class="content" />
  </button>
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
  background: var(--color-surface-raised);
  border-radius: 24px;
  color: inherit;
  cursor: pointer;
  transition:
    background-color 0.15s,
    scale 0.15s;
}

.content {
  gap: 10px;
}

button:active {
  background: var(--color-surface-hover);
  scale: 0.98;
}

@media (hover: hover) {
  button:hover {
    background: var(--color-surface-hover);
  }

  button:hover:not(:active) {
    scale: 1.03;
  }
}

@media (prefers-reduced-motion: reduce) {
  button {
    scale: none !important;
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
