<script setup lang="ts">
// Puts a recommended book on the wishlist, or takes it off again.
import type { Suggestion } from '../../../shared/recommendations.ts'
import { wishOf } from '../recommendations.ts'
import AppButton from './AppButton.vue'

const { book } = defineProps<{
  book: Suggestion
  /** Something else next to it is more important. */
  quiet?: boolean
}>()

const wish = wishOf(book)

let doneAt = -Infinity
/** The second click of a double click does not take the book off again at once. */
async function send() {
  if (wish.sending || performance.now() - doneAt < 500) return
  await wish.send()
  doneAt = performance.now()
}
</script>

<template>
  <div class="wish">
    <AppButton
      :variant="quiet || wish.isAdded ? 'outlined' : 'accent'"
      :aria-disabled="wish.sending"
      @click="send"
    >
      <template v-if="wish.isAdded">{{ wish.sending ? 'Removing…' : 'Remove from wishlist' }}</template>
      <template v-else>{{ wish.sending ? 'Adding…' : 'Add to wishlist' }}</template>
    </AppButton>
    <p v-if="Object.keys(wish.errors).length" role="alert"><span>{{ Object.values(wish.errors)[0] }}</span></p>
  </div>
</template>

<style scoped>
.wish {
  display: grid;
  width: max-content;
  max-width: 100%;
  gap: 8px;
}

/* All texts have the same space, so that nothing moves with a click. */
button {
  min-width: 214px;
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
