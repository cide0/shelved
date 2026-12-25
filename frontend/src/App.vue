<script setup lang="ts">
import { unreachable } from './session.ts'
</script>

<template>
  <p v-if="unreachable" role="status">shelved can’t be reached. Trying again…</p>
  <RouterView v-else />
</template>

<style scoped>
p {
  margin: 0;
  padding: 40px 24px;
  color: var(--color-text-muted);
  text-align: center;
}
</style>
