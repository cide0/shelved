<script setup lang="ts">
// The part of the recommendations with popular books of a genre.
import { computed, ref, shallowReactive } from 'vue'
import { genres, type Genre } from '../../../shared/recommendations.ts'
import { createGenre } from '../recommendations.ts'
import SuggestedBooks from './SuggestedBooks.vue'
import SuggestionSection from './SuggestionSection.vue'

// Each genre loads on its own and only once, so quick clicks never mix them up.
const opened = shallowReactive(new Map<Genre, ReturnType<typeof createGenre>>())
const chosen = ref<Genre>()
const current = computed(() => (chosen.value ? opened.get(chosen.value) : undefined))
const idle = { sending: false, errors: {}, send: () => {} }

function choose(genre: Genre) {
  chosen.value = genre
  if (!opened.has(genre)) opened.set(genre, createGenre(genre))
  const { loading, books } = opened.get(genre)!
  if (!books.value) void loading.send()
}
</script>

<template>
  <SuggestionSection title="Genres" :loading="current?.loading ?? idle">
    <template #top>
      <div class="genres" role="group" aria-label="Genres">
        <button v-for="(name, genre) in genres" :key="genre" type="button" :aria-pressed="genre === chosen" @click="choose(genre)">
          {{ name }}
        </button>
      </div>
    </template>
    <template v-if="current?.books.value">
      <SuggestedBooks v-if="current.books.value.length" :key="chosen" :books="current.books.value" />
      <p v-else>There are no new books for you in this genre.</p>
    </template>
  </SuggestionSection>
</template>

<style scoped>
.genres {
  display: flex;
  flex-wrap: wrap;
  margin-bottom: 18px;
  gap: 8px;
}

button {
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid var(--color-border);
  border-radius: 22px;
  background: none;
  color: var(--color-text);
  cursor: pointer;
  font-size: 0.9375rem;
  font-weight: 600;
  transition:
    background-color 0.15s,
    border-color 0.15s;
}

[aria-pressed='true'] {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
}

@media (hover: hover) {
  button:not([aria-pressed='true']):hover {
    border-color: var(--color-text);
  }
}

@media (max-width: 700px) {
  button {
    padding: 0 13px;
    font-size: 0.875rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
}
</style>
