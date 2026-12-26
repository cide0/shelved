<script setup lang="ts">
// A page with quotes or notes. EntriesFiller measures its parts, so all space between them has to be inside of them.
import type { Entry, EntryKind, Quote } from '../../../shared/entries.ts'
import type { EntriesPage } from '../opening/pages.ts'
import BookEntry from './BookEntry.vue'
import PageButton from './PageButton.vue'

defineProps<{ page: EntriesPage }>()
const emit = defineEmits<{
  write: [kind: EntryKind, entry?: Entry]
  remove: [kind: EntryKind, entry: Entry]
  like: [quote: Quote]
  likers: [quote: Quote]
}>()
</script>

<template>
  <div class="section">
    <div v-if="page.starts" class="heading">
      <h2>{{ page.kind === 'quote' ? 'Favorite quotes' : 'My notes' }}</h2>
      <p v-if="page.kind === 'note'" class="hint">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        Only you can see your notes.
      </p>
    </div>
    <BookEntry
      v-for="{ entry, size } in page.entries"
      :key="entry.id"
      :kind="page.kind"
      :entry="entry"
      :size="size"
      :rights="page.rights"
      @edit="emit('write', page.kind, entry)"
      @remove="emit('remove', page.kind, entry)"
      @like="emit('like', $event)"
      @likers="emit('likers', $event)"
    />
    <div v-if="page.ends" class="end">
      <p v-if="page.starts && !page.entries.length" class="none">No {{ page.kind }}s yet.</p>
      <PageButton v-if="page.rights !== 'none'" @click="emit('write', page.kind)">
        <template #icon><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></template>
        Add a {{ page.kind }}
      </PageButton>
    </div>
  </div>
</template>

<style scoped>
/* Only scrolls if a single entry is higher than the page even with smaller letters. */
.section {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-color: var(--color-ink-muted) transparent;
  scrollbar-width: thin;
  touch-action: pan-y;
}

h2,
p {
  margin: 0;
}

h2 {
  padding-bottom: 14px;
  font-size: 1.4375rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.15;
}

.hint {
  display: flex;
  align-items: center;
  margin-top: -8px;
  padding-bottom: 14px;
  color: var(--color-ink-muted);
  font-size: 0.875rem;
  gap: 7px;
  line-height: 1.4;
}

.hint svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.end {
  padding-top: 10px;
}

.end:empty {
  padding: 0;
}

.none {
  margin-top: -10px;
  padding: 4px 0 18px;
  color: var(--color-ink-muted);
  line-height: 1.4;
}
</style>
