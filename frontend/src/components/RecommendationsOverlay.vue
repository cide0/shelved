<script setup lang="ts">
import { reactive, shallowRef } from 'vue'
import type { FromFriends } from '../../../shared/recommendations.ts'
import { loadFromFriends } from '../recommendations.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import SuggestedBooks from './SuggestedBooks.vue'
import SuggestionSection from './SuggestionSection.vue'

const emit = defineEmits<{
  close: []
  /** Opens the friends instead. */
  friends: []
}>()

const fromFriends = shallowRef<FromFriends>()
const loadingFriends = reactive(useSending(() => loadFromFriends((found) => (fromFriends.value = found))))
void loadingFriends.send()
</script>

<template>
  <AppOverlay title="Recommendations" size="wide" @close="emit('close')">
    <div class="sections">
      <SuggestionSection title="From friends" :loading="loadingFriends">
        <template v-if="fromFriends">
          <SuggestedBooks v-if="fromFriends.books.length" :books="fromFriends.books" />
          <p v-else-if="fromFriends.hasFriends">
            Your friends have no new books for you yet. Books from their top 5 and those they give 4 or 5 stars will be here.
          </p>
          <template v-else>
            <p>Add friends to get recommendations from them.</p>
            <AppButton variant="outlined" class="add" @click="emit('friends')">Add friends</AppButton>
          </template>
        </template>
      </SuggestionSection>
    </div>
  </AppOverlay>
</template>

<style scoped>
.sections {
  display: grid;
  gap: 32px;
  grid-template-columns: minmax(0, 1fr);
}

.add {
  margin-top: 14px;
}
</style>
