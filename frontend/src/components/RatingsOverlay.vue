<script setup lang="ts">
// How many stars the user and their friends gave a book.
import type { Rating } from '../../../shared/friends.ts'
import AppOverlay from './AppOverlay.vue'
import ShownStars from './ShownStars.vue'
import UserPicture from './UserPicture.vue'

defineProps<{ ratings: Rating[] }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <AppOverlay title="Ratings" size="small" @close="emit('close')">
    <ul>
      <li v-for="{ person, stars } in ratings" :key="person.id">
        <UserPicture :user="person" :size="44" />
        <div class="rating">
          <span>{{ person.username }}</span>
          <ShownStars class="stars" :stars="stars" />
        </div>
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

/* Next to a long name, there is no room for the stars, so they go below it. */
.rating {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
}

.rating > span {
  max-width: 100%;
  flex: 1 0 auto;
  overflow-wrap: anywhere;
}

.stars {
  color: var(--color-accent);
}
</style>
