<script setup lang="ts">
// Decides where a new book goes.
import { useId } from 'vue'

const list = defineModel<'shelf' | 'wishlist'>({ required: true })
const name = useId()
</script>

<template>
  <div class="switch" role="radiogroup" aria-label="Where the book goes">
    <label><input v-model="list" type="radio" :name="name" value="shelf" />Shelf</label>
    <label><input v-model="list" type="radio" :name="name" value="wishlist" />Wishlist</label>
  </div>
</template>

<style scoped>
.switch {
  display: grid;
  padding: 4px;
  border-radius: 26px;
  background: var(--color-background);
  gap: 4px;
  grid-template-columns: 1fr 1fr;
}

label {
  position: relative;
  display: grid;
  min-height: 44px;
  border-radius: 22px;
  color: var(--color-text-muted);
  cursor: pointer;
  font-weight: 700;
  place-items: center;
  transition:
    background-color 0.15s,
    color 0.15s;
}

label:has(:checked) {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

label:has(:focus-visible) {
  outline: 2px solid var(--color-accent);
}

@media (hover: hover) {
  label:hover {
    color: var(--color-text);
  }
}

/* The whole half stands for it. */
input {
  position: absolute;
  margin: 0;
  cursor: pointer;
  inset: 0;
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  label {
    transition: none;
  }
}
</style>
