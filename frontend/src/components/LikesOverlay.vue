<script setup lang="ts">
// Who likes a quote.
import type { Person } from '../../../shared/friends.ts'
import AppOverlay from './AppOverlay.vue'
import UserPicture from './UserPicture.vue'

defineProps<{ likes: Person[] }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <AppOverlay :title="likes.length ? 'Liked by' : 'No likes yet'" size="small" @close="emit('close')">
    <ul v-if="likes.length">
      <li v-for="person in likes" :key="person.id">
        <UserPicture :user="person" :size="44" />
        <span>{{ person.username }}</span>
      </li>
    </ul>
  </AppOverlay>
</template>

<style scoped>
ul {
  display: grid;
  margin: 0;
  padding: 0;
  gap: 16px;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  font-weight: 600;
  gap: 14px;
  line-height: 1.25;
}

li > :last-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
