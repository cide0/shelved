<script setup lang="ts">
// Stands where the quotes start until they are there.
import PageButton from './PageButton.vue'

defineProps<{ failed: boolean }>()
const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div>
    <h2>Favorite quotes</h2>
    <template v-if="failed">
      <p role="alert">Your quotes and notes can’t be loaded right now.</p>
      <PageButton @click="emit('retry')">
        <template #icon><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2-4.900L19 9M19 4v5h-5" /></svg></template>
        Try again
      </PageButton>
    </template>
    <p v-else role="status">Loading…</p>
  </div>
</template>

<style scoped>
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

p {
  padding: 4px 0 18px;
  color: var(--color-ink-muted);
  line-height: 1.4;
}
</style>
