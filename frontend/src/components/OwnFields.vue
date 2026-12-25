<script setup lang="ts">
import { computed } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import { maxComment, maxTimesRead, type OwnDetails } from '../../../shared/books.ts'
import CountField from './CountField.vue'
import InputField from './InputField.vue'
import StarRating from './StarRating.vue'

defineProps<{ errors: FormErrors }>()
const book = defineModel<OwnDetails>({ required: true })

// These texts stay the same while typing, so that screen readers read each of them only once.
const hint = computed(() => {
  const { length } = book.value.comment
  if (length >= maxComment) return `Limit of ${maxComment} characters reached.`
  if (length >= maxComment - 50) return `Use at most ${maxComment} characters.`
})
</script>

<template>
  <label class="owned">
    <input v-model="book.owned" type="checkbox" name="owned" />
    I own this book
  </label>
  <CountField v-model="book.timesRead" label="Times read" :max="maxTimesRead" />
  <StarRating v-model="book.rating" />
  <InputField
    v-model="book.comment"
    label="Your comment"
    name="comment"
    multiline
    :maxlength="maxComment"
    :hint="hint"
    :error="errors.comment"
  />
  <p class="hidden" role="status">{{ hint }}</p>
</template>

<style scoped>
.owned {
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
  .owned:hover {
    border-color: var(--color-text);
  }
}

.owned:has(:focus-visible) {
  border-color: var(--color-accent);
  outline: 2px solid var(--color-accent);
  outline-offset: -1px;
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
