<script setup lang="ts">
// A book in a quote off: to choose it, or to show that it was the right or the wrong one.
import type { ChoiceBook } from '../../../shared/quoteOffs.ts'
import BookCover from './BookCover.vue'

defineProps<{
  book: ChoiceBook
  /** After the answer. Then it is no button any more. */
  mark?: 'right' | 'wrong'
  /** Said next to the mark. */
  note?: string
}>()
</script>

<template>
  <component :is="mark ? 'div' : 'button'" class="choice" :class="mark" :type="mark ? undefined : 'button'">
    <BookCover class="cover" :title="book.title" :url="book.coverUrl" lazy />
    <span class="text">
      <strong>{{ book.title }}</strong>
      <small>{{ book.author }}</small>
      <em v-if="note">{{ note }}</em>
    </span>
    <svg v-if="mark" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path :d="mark === 'right' ? 'm5 12.5 4.5 4.5L19 7.5' : 'm7 7 10 10M17 7 7 17'" />
    </svg>
  </component>
</template>

<style scoped src="./listRow.css"></style>
<style scoped>
.choice {
  display: flex;
  width: 100%;
  align-items: center;
  padding: 8px;
  border: 1px solid transparent;
  border-radius: 12px;
  background: none;
  color: inherit;
  gap: 16px;
  text-align: left;
}

button {
  cursor: pointer;
}

button:disabled {
  cursor: default;
}

button:enabled:active {
  background: var(--color-surface-hover);
}

@media (hover: hover) {
  button:enabled:hover:not(:active) {
    background: var(--color-surface-raised);
  }
}

button:focus-visible {
  outline-offset: -2px;
}

.right {
  --mark: var(--color-success);
}

.wrong {
  --mark: var(--color-danger);
}

.right,
.wrong {
  border-color: var(--mark);
  background: color-mix(in srgb, var(--mark) 14%, transparent);
}

em {
  display: block;
  margin-top: 4px;
  color: var(--mark);
  font-size: 0.875rem;
  font-style: normal;
  font-weight: 700;
}

svg {
  flex: none;
  margin-right: 6px;
  fill: none;
  stroke: var(--mark);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.5;
}
</style>
