<script setup lang="ts">
import { provide, reactive, shallowReactive, shallowRef } from 'vue'
import { genres, moods, type ForYou, type FromFriends, type Suggestion } from '../../../shared/recommendations.ts'
import { askedKey, clickedKey, forgetWishes, loadForYou, loadFromFriends } from '../recommendations.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import PopularSection from './PopularSection.vue'
import SuggestedBooks from './SuggestedBooks.vue'
import SuggestionSection from './SuggestionSection.vue'

const emit = defineEmits<{
  close: []
  /** Opens the friends instead. */
  friends: []
}>()

forgetWishes()
provide(askedKey, shallowReactive(new Set<Suggestion>()))
provide(clickedKey, shallowRef<Suggestion>())

const forYou = shallowRef<ForYou>()
const loadingForYou = reactive(useSending(() => loadForYou((found) => (forYou.value = found))))
void loadingForYou.send()

const fromFriends = shallowRef<FromFriends>()
const loadingFriends = reactive(useSending(() => loadFromFriends((found) => (fromFriends.value = found))))
void loadingFriends.send()
</script>

<template>
  <AppOverlay title="Recommendations" size="wide" @close="emit('close')">
    <div class="sections">
      <SuggestionSection title="For you" :loading="loadingForYou">
        <template v-if="forYou">
          <SuggestedBooks v-if="forYou.hasRead" :books="forYou.books">
            There are no new books for you here yet. They will be similar to those you have read, apart from those you gave
            less than 3 stars.
          </SuggestedBooks>
          <p v-else>
            Books that are similar to those you have read will be here. For each book on your shelf, you can save how many
            times you have read it.
          </p>
        </template>
      </SuggestionSection>
      <SuggestionSection title="From friends" :loading="loadingFriends">
        <template v-if="fromFriends">
          <SuggestedBooks v-if="fromFriends.hasFriends" :books="fromFriends.books">
            Your friends have no new books for you yet. Books from their top 5 and those they give at least 4 stars will be here.
          </SuggestedBooks>
          <template v-else>
            <p>Add friends to get recommendations from them.</p>
            <AppButton variant="outlined" class="add" @click="emit('friends')">Add friends</AppButton>
          </template>
        </template>
      </SuggestionSection>
      <PopularSection title="Genres" kind="genres" :choices="genres">There are no new books for you in this genre.</PopularSection>
      <PopularSection title="Moods" kind="moods" :choices="moods">There are no new books for you with this mood.</PopularSection>
      <p class="source">
        The books under “For you”, “Genres” and “Moods” and all ratings come from <a href="https://hardcover.app" target="_blank" rel="noopener noreferrer">Hardcover</a>.
      </p>
    </div>
  </AppOverlay>
</template>

<style scoped>
.sections {
  display: grid;
  gap: 32px;
  grid-template-columns: minmax(0, 1fr);
}

.source {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.source a {
  color: var(--color-accent);
  font-weight: 600;
  text-underline-offset: 3px;
}

.add {
  margin-top: 14px;
}
</style>
