<script setup lang="ts">
// A button that costs coins, and shows how many. It is gray without enough of them.
import { balance, canPay, formatCoins } from '../coins.ts'
import AppButton from './AppButton.vue'
import CoinIcon from './CoinIcon.vue'

defineProps<{
  price: number
  variant?: 'accent' | 'outlined'
  /** For something else than too few coins. */
  disabled?: boolean
}>()
</script>

<template>
  <AppButton
    class="price"
    :variant="variant"
    :disabled="disabled || !canPay(price)"
    :title="balance === undefined || canPay(price) ? undefined : 'Not enough coins'"
  >
    <!-- The space is for screen readers. -->
    <slot />{{ ' ' }}
    <CoinIcon class="coin" />
    <span>{{ formatCoins(price) }}<span class="hidden"> coins</span></span>
  </AppButton>
</template>

<style scoped>
.price {
  display: flex;
  align-items: center;
  justify-content: center;
  font-variant-numeric: tabular-nums;
  gap: 8px;
}

.coin {
  width: 22px;
  height: 22px;
}

:disabled .coin {
  filter: grayscale(1);
  opacity: 0.55;
}
</style>
