<script setup lang="ts">
// A part of the recommendations with popular books, either of a genre or with a mood.
import { computed, ref, shallowReactive } from 'vue'
import { createPopular } from '../recommendations.ts'
import SuggestedBooks from './SuggestedBooks.vue'
import SuggestionSection from './SuggestionSection.vue'

const { kind } = defineProps<{
  title: string
  kind: 'genres' | 'moods'
  /** What the user can choose from, with the names they see. */
  choices: Record<string, string>
}>()

// Each choice loads on its own and only once, so quick clicks never mix them up.
const opened = shallowReactive(new Map<string, ReturnType<typeof createPopular>>())
const chosen = ref<string>()
const current = computed(() => (chosen.value ? opened.get(chosen.value) : undefined))
const idle = { sending: false, errors: {}, send: () => {} }

function choose(choice: string) {
  chosen.value = choice
  if (!opened.has(choice)) opened.set(choice, createPopular(kind, choice))
  const { loading, books } = opened.get(choice)!
  if (!books.value) void loading.send()
}
</script>

<template>
  <SuggestionSection :title :loading="current?.loading ?? idle">
    <template #top>
      <div class="choices" role="group" :aria-label="title">
        <button v-for="(name, choice) in choices" :key="choice" type="button" :aria-pressed="choice === chosen" @click="choose(choice)">
          {{ name }}
        </button>
      </div>
    </template>
    <template v-if="current?.books.value">
      <SuggestedBooks :key="chosen" :books="current.books.value"><slot /></SuggestedBooks>
    </template>
  </SuggestionSection>
</template>

<style scoped>
.choices {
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
