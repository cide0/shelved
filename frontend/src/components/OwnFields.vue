<script setup lang="ts">
import { computed, useId } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import { maxComment, maxTimesRead, type OwnDetails } from '../../../shared/books.ts'
import CountField from './CountField.vue'
import LongTextField from './LongTextField.vue'
import StarRating from './StarRating.vue'

defineProps<{
  errors: FormErrors
  /** The user can't say that they own a borrowed book. */
  isBorrowed?: boolean
}>()
const id = useId()
const book = defineModel<OwnDetails>({ required: true })
const isReading = computed({
  get: () => book.value.reading === 'now',
  set: (isReading) => (book.value.reading = isReading ? 'now' : null),
})
</script>

<template>
  <div v-if="!isBorrowed">
    <label class="check">
      <input
        v-model="book.owned"
        type="checkbox"
        name="owned"
        :aria-invalid="errors.owned ? true : undefined"
        :aria-describedby="errors.owned && id"
      />
      I own this book
    </label>
    <p v-if="errors.owned" :id="id" class="error" role="alert">{{ errors.owned }}</p>
  </div>
  <label class="check">
    <input v-model="isReading" type="checkbox" name="reading" />
    I’m currently reading this book
  </label>
  <CountField v-model="book.timesRead" label="Times read" :max="maxTimesRead" />
  <StarRating v-model="book.rating" />
  <LongTextField v-model="book.comment" label="Your comment" name="comment" :max="maxComment" :error="errors.comment" />
</template>

<style scoped>
.check {
  display: flex;
  min-height: 48px;
  align-items: center;
  padding: 0 16px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface-raised);
  cursor: pointer;
  gap: 12px;
  transition: border-color 0.15s;
}

@media (hover: hover) {
  .check:hover {
    border-color: var(--color-text);
  }
}

.check:has(:focus-visible) {
  border-color: var(--color-accent);
  outline: 2px solid var(--color-accent);
  outline-offset: -1px;
}

.check:has([aria-invalid]) {
  border-color: var(--color-danger);
}

.error {
  margin: 8px 0 0;
  color: var(--color-danger);
  overflow-wrap: anywhere;
}

input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--color-accent);
  cursor: pointer;
  outline: none;
}
</style>
