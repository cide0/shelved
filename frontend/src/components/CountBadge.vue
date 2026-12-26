<script setup lang="ts">
// The small yellow number of new notifications.
defineProps<{ count: number }>()
</script>

<template>
  <span class="badge">{{ count > 99 ? '99+' : count }}</span>
</template>

<style scoped>
.badge {
  display: grid;
  min-width: 20px;
  height: 20px;
  flex: none;
  padding: 0 5px;
  border-radius: 10px;
  background: var(--color-badge);
  color: var(--color-background);
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0;
  line-height: 1;
  place-items: center;
}
</style>
