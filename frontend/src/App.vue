<script setup lang="ts">
import { unreachable } from './session.ts'
</script>

<template>
  <p v-if="unreachable" role="status">shelved can’t be reached. Trying again…</p>
  <!-- With the key, a page never shows anything of the one before, such as the shelf of another friend. -->
  <RouterView v-else v-slot="{ Component, route }">
    <component :is="Component" :key="route.path" />
  </RouterView>
</template>

<style scoped>
p {
  margin: 0;
  padding: 40px 24px;
  color: var(--color-text-muted);
  text-align: center;
}
</style>
