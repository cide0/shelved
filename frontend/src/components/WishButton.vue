<script setup lang="ts">
// Puts a recommended book on the wishlist.
import { inject } from 'vue'
import type { Suggestion } from '../../../shared/recommendations.ts'
import { wishingKey } from '../recommendations.ts'
import AppButton from './AppButton.vue'

const { book } = defineProps<{
  book: Suggestion
  /** Something else next to it is more important. */
  quiet?: boolean
}>()

const wish = inject(wishingKey)!(book)
/** Another click does nothing, but the button keeps the focus. */
const add = () => wish.done || wish.send()
</script>

<template>
  <div class="wish">
    <AppButton
      :variant="quiet || wish.done ? 'outlined' : 'accent'"
      :class="{ done: wish.done }"
      :aria-disabled="wish.sending || wish.done"
      @click="add"
    >
      <svg v-if="wish.done" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
      {{ wish.done ? 'On your wishlist' : wish.sending ? 'Adding…' : 'Add to wishlist' }}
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
  display: flex;
  min-width: 192px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  justify-self: var(--button-place, start);
}

.done {
  cursor: default;
}

svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.5;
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
