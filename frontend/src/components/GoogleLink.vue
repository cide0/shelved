<script setup lang="ts">
defineProps<{ id: string; title: string }>()
</script>

<template>
  <a :href="`https://books.google.com/books?id=${id}`" target="_blank" rel="noopener noreferrer">
    Google Books<span class="hidden">: {{ title }}</span>
  </a>
</template>

<style scoped>
a {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  color: var(--color-accent);
  font-size: 0.875rem;
  font-weight: 600;
  text-underline-offset: 3px;
}
</style>
