<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { coins } from '../coins.ts'
import { isCalm } from '../device.ts'
import CoinIcon from './CoinIcon.vue'

const balance = useTemplateRef('balance')

// It hops when coins are earned, but not when it is shown for the first time.
watch(coins, (now, before) => {
  if (now === undefined || before === undefined || now <= before || isCalm()) return
  balance.value?.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: 220, easing: 'ease-out' })
})
</script>

<template>
  <p v-if="coins !== undefined" ref="balance">
    <CoinIcon />
    <span>{{ coins.toLocaleString('en-US') }}<span class="hidden"> coins</span></span>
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
@media (max-width: 359px) {
  p {
    padding: 0 10px 0 8px;
    font-size: 0.875rem;
    gap: 5px;
  }
}
</style>
