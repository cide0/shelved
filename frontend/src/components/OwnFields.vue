<script setup lang="ts">
import { computed, useId } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import { maxComment, maxTimesRead, type OwnDetails, type PageForm, type Reading } from '../../../shared/books.ts'
import CountField from './CountField.vue'
import LongTextField from './LongTextField.vue'
import PageField from './PageField.vue'
import StarRating from './StarRating.vue'

defineProps<{
  errors: FormErrors
  /** The user can't say that they own a borrowed book. */
  isBorrowed?: boolean
  /** How many pages the book has, as it is typed in. */
  pages: string
}>()
const id = useId()
const book = defineModel<OwnDetails & PageForm>({ required: true })
const page = computed({ get: () => book.value.page ?? '', set: (page) => (book.value.page = page) })
/** A checkbox. As a book is only one of the two, checking one unchecks the other. */
const isMarked = (reading: Reading) =>
  computed({
    get: () => book.value.reading === reading,
    set: (isMarked) => (book.value.reading = isMarked ? reading : null),
  })
const isReading = isMarked('now')
const isWanted = isMarked('wanted')
/** Whoever has read it once more is done reading it, and nobody wants to read a book that they have already read. */
const timesRead = computed({
  get: () => book.value.timesRead,
  set: (times) => {
    if (times > book.value.timesRead) {
      book.value.reading = null
      // The next time starts at the beginning.
      book.value.page = ''
    }
    book.value.timesRead = times
  },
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
  <PageField v-if="isReading" v-model="page" class="page" :pages="Math.floor(Number(pages)) || null" :error="errors.page" />
  <label class="check">
    <input v-model="isWanted" type="checkbox" name="wanted" :disabled="timesRead > 0" />
    I want to read this book
  </label>
  <CountField v-model="timesRead" label="Times read" :max="maxTimesRead" />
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

.check:has(:disabled) {
  border-color: var(--color-surface-hover);
  color: var(--color-border);
  cursor: not-allowed;
}

/* It belongs to the checkbox above it. */
.page {
  padding-left: 16px;
  border-left: 3px solid var(--color-accent);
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
  cursor: inherit;
  outline: none;
}
</style>
