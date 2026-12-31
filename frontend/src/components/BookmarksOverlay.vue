<script setup lang="ts">
// What the question mark of the wheel of fortune opens: all bookmarks that can be won there.
import { exclusiveBookmarks } from '../../../shared/bookmarks.ts'
import { allBookmarksCoins } from '../../../shared/wheel.ts'
import { ownBookmarks } from '../bookmarks.ts'
import { formatCoins } from '../coins.ts'
import AppOverlay from './AppOverlay.vue'
import BesideTitle from './BesideTitle.vue'
import StandardBookmark from './StandardBookmark.vue'

const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <AppOverlay title="Exclusive bookmarks" size="wide" @close="emit('close')">
    <template v-if="ownBookmarks" #beside-title>
      <BesideTitle>
        <span class="count">
          <span aria-hidden="true">{{ ownBookmarks.won.length }} / {{ exclusiveBookmarks.length }}</span>
          <span class="hidden">{{ ownBookmarks.won.length }} of {{ exclusiveBookmarks.length }} won</span>
        </span>
      </BesideTitle>
    </template>
    <div class="content">
      <p>
        They are the rarest prize of the wheel, on its shimmering “Exclusive” field. You never win the same one twice,
        and once you have all {{ exclusiveBookmarks.length }}, the field gives you {{ formatCoins(allBookmarksCoins) }} coins instead.
      </p>
      <h3>Choose your usual bookmark</h3>
      <StandardBookmark all />
      <p>It sticks out of every book you’re reading. Pull it out of an open book to choose another one just for that book.</p>
    </div>
  </AppOverlay>
</template>

<style scoped>
.content {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}

h3,
p {
  margin: 0;
}

h3 {
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
}

p {
  color: var(--color-text-muted);
  line-height: 1.4;
}

.count {
  padding: 4px 10px;
  border-radius: 13px;
  background: var(--color-surface-raised);
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  white-space: nowrap;
}
</style>
