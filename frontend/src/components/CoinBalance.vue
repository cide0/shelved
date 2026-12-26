<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { balance, formatCoins } from '../coins.ts'
import { isCalm } from '../device.ts'
import CoinIcon from './CoinIcon.vue'

const shown = useTemplateRef('shown')
let hop: Animation | undefined

// It hops when coins are earned, but not when it is shown for the first time. Many coins from the wheel land during
// one hop.
watch(balance, (now, before) => {
  if (now === undefined || before === undefined || now <= before || isCalm()) return
  if (hop?.playState === 'running') return
  hop = shown.value?.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: 220, easing: 'ease-out' })
})
</script>

<template>
  <!-- The coins from the wheel fly to it. -->
  <p v-if="balance !== undefined" ref="shown" data-balance>
    <CoinIcon />
    <span>{{ formatCoins(balance) }}<span class="hidden"> coins</span></span>
  </p>
</template>

<style scoped>
p {
  display: flex;
  height: 48px;
  flex: none;
  align-items: center;
  padding: 0 16px 0 11px;
  margin: 0;
  background: var(--color-surface-raised);
  border-radius: 24px;
  cursor: default;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  gap: 10px;
}

/* A balance with seven digits also fits next to the buttons. */
@media (max-width: 479px) {
  p {
    padding: 0 12px 0 8px;
    gap: 6px;
  }
}

@media (max-width: 379px) {
  p {
    height: 44px;
    padding: 0 10px 0 7px;
    font-size: 0.875rem;
    gap: 5px;
  }
}

@media (max-width: 349px) {
  p {
    height: 40px;
    padding: 0 8px 0 5px;
    gap: 4px;
  }
}
</style>
