<script setup lang="ts">
// How many coins the user has, in the menu bar and in the windows where they can spend them.
import { balance, formatCoins } from '../coins.ts'
import CoinIcon from './CoinIcon.vue'
</script>

<template>
  <span v-if="balance !== undefined" class="coins">
    <CoinIcon />
    <span>{{ formatCoins(balance) }}<span class="hidden"> coins</span></span>
  </span>
</template>

<style scoped>
.coins {
  display: flex;
  flex: none;
  align-items: center;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  gap: 8px;
}
</style>
