<script setup lang="ts">
// Says that a book is lent or borrowed. Only its owner and its borrower also see the other one here.
import type { Loan } from '../../../shared/books.ts'
import { loanText } from '../borrowing.ts'
import UserPicture from './UserPicture.vue'

const { size = 28 } = defineProps<{
  loan: Loan
  /** Of the profile picture, in pixels. */
  size?: number
}>()
</script>

<template>
  <span class="loan">
    <UserPicture v-if="loan.person" class="picture" :user="loan.person" :size="size" />
    <span>{{ loanText(loan) }}</span>
  </span>
</template>

<style scoped>
.loan {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  font-weight: 600;
  gap: 10px;
  line-height: 1.25;
  text-align: left;
}

.loan > :last-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
