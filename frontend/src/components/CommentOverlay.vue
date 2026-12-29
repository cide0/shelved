<script setup lang="ts">
// All of a comment that is too long for the first page of its book.
import AppOverlay from './AppOverlay.vue'

defineProps<{ title: string; comment: string }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <AppOverlay :title="title" size="small" @close="emit('close')">
    <p>{{ comment }}</p>
  </AppOverlay>
</template>

<style scoped>
p {
  margin: 0;
  font-size: 1.0625rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
</style>
