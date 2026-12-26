<script setup lang="ts">
// A quote or a note on a page.
import { computed } from 'vue'
import type { Entry, EntryKind, Quote } from '../../../shared/entries.ts'
import { user } from '../session.ts'
import UserPicture from './UserPicture.vue'

const { kind, entry } = defineProps<{
  kind: EntryKind
  entry: Entry
  /** Of the text, up to 1. */
  size: number
}>()
const emit = defineEmits<{ edit: []; remove: [] }>()

const writer = computed(() => (kind === 'quote' ? (entry as Quote).writer : null))
/** The owner of the book can delete the quotes of others, but not change them. */
const isOwn = computed(() => kind === 'note' || writer.value?.id === user.value?.id)
</script>

<template>
  <div class="entry" :style="{ '--size': size }" :data-entry="`${kind}-${entry.id}`">
    <p>{{ kind === 'quote' ? `“${entry.text}”` : entry.text }}</p>
    <div class="about">
      <UserPicture v-if="writer" class="picture" :user="writer" :size="26" />
      <span class="from"><template v-if="writer"><b>{{ writer.username }}</b> · page {{ entry.page }}</template><template v-else>Page {{ entry.page }}</template></span>
      <button v-if="isOwn" type="button" :aria-label="`Edit this ${kind}`" @click="emit('edit')">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m4 20 1-4L16.500 4.500l3 3L8 19z" /></svg>
      </button>
      <button type="button" :aria-label="`Delete this ${kind}`" @click="emit('remove')">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.entry {
  padding: 14px 0 6px;
  border-top: 1px solid var(--color-paper-line);
}

p {
  margin: 0;
  font-size: calc(1.0625rem * var(--size));
  line-height: 1.42;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.about {
  display: flex;
  min-height: 44px;
  align-items: center;
  color: var(--color-ink-muted);
  font-size: 0.875rem;
  gap: 8px;
  line-height: 1.4;
}

.picture {
  background: var(--color-ink);
  color: var(--color-paper);
}

.from {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}

b {
  color: var(--color-ink);
  font-weight: 600;
}

button {
  display: grid;
  width: 36px;
  height: 44px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--color-ink-muted);
  cursor: pointer;
  place-items: center;
}

/* The page cuts off everything outside of it. */
button:focus-visible {
  outline-offset: -2px;
}

@media (hover: hover) {
  button:hover {
    color: var(--color-ink);
  }
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}
</style>
