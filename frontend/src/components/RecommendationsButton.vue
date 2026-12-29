<script setup lang="ts">
import { ref } from 'vue'
import { user } from '../session.ts'
import FriendsOverlay from './FriendsOverlay.vue'
import IconButton from './IconButton.vue'
import RecommendationsOverlay from './RecommendationsOverlay.vue'

const open = ref<'recommendations' | 'friends'>()
</script>

<template>
  <IconButton class="recommendations" label="Recommendations" @click="open = 'recommendations'">
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M12 6.8C10 5.2 7 4.6 3 4.8v13.4c4-.2 7 .4 9 2 2-1.6 5-2.2 9-2v-5.7M12 6.8v13.4" />
      <path
        d="M17.5 1.8c.5 2.9 1.3 3.7 4.2 4.2-2.9.5-3.7 1.3-4.2 4.2-.5-2.9-1.3-3.7-4.2-4.2 2.9-.5 3.7-1.3 4.2-4.2Z"
        fill="currentColor"
        stroke-width="1"
      />
    </svg>
  </IconButton>
  <template v-if="user">
    <RecommendationsOverlay v-if="open === 'recommendations'" @close="open = undefined" @friends="open = 'friends'" />
    <!-- Afterwards, the books of a new friend are there. -->
    <FriendsOverlay v-else-if="open === 'friends'" @close="open = 'recommendations'" />
  </template>
</template>

<style scoped>
svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}
</style>
