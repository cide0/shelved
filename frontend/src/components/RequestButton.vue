<script setup lang="ts">
// Asks a friend for a book, or takes the request back.
import { computed, reactive } from 'vue'
import { shelfFull } from '../../../shared/books.ts'
import type { BorrowingHere } from '../borrowing.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'

const { book, borrowing } = defineProps<{ book: number; borrowing: BorrowingHere }>()

const isAsked = computed(() => borrowing.isAsked(book))
/** A full shelf only stops new requests. */
const isBlocked = computed(() => !isAsked.value && borrowing.isShelfFull())
const sending = reactive(useSending(() => borrowing.ask(book, !isAsked.value)))
const error = computed(() => (isBlocked.value ? shelfFull : sending.errors.form))

let doneAt = -Infinity
/** The second click of a double click does not take the request back at once. */
async function send() {
  if (performance.now() - doneAt < 500) return
  await sending.send()
  if (sending.done) doneAt = performance.now()
}
</script>

<template>
  <div class="request">
    <AppButton :variant="isAsked ? 'outlined' : 'accent'" :disabled="isBlocked" @click="send">
      {{ isAsked ? 'Take back request' : 'Request to borrow' }}
    </AppButton>
    <p v-if="error" class="error" role="alert"><span>{{ error }}</span></p>
  </div>
</template>

<style scoped>
.request {
  position: relative;
  display: grid;
  width: max-content;
  max-width: 100%;
  gap: 8px;
}

/* Both texts have the same space, so that nothing moves with a click. */
button {
  min-width: 187px;
  justify-self: var(--button-place, start);
}

p {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
  text-align: center;
}

/* Only as wide as the text, for the background that it gets on a zoomed book. */
p > span {
  display: inline-block;
}
</style>
