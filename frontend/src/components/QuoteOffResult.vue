<script setup lang="ts">
// What came out of a quote off: the scores as soon as both have played, and every quote with its answers.
import { computed } from 'vue'
import { daysToAccept, daysToPlay, quotesPerRound, type ChoiceBook, type Progress } from '../../../shared/quoteOffs.ts'
import { formatCoins } from '../coins.ts'
import { outcomeOf } from '../quoteOffs.ts'
import AppButton from './AppButton.vue'
import CoinIcon from './CoinIcon.vue'

const { progress, name } = defineProps<{
  progress: Progress
  books: ChoiceBook[]
  /** Of the friend. */
  name: string
}>()
const emit = defineEmits<{ close: [] }>()

const result = computed(() => progress.result)
const own = computed(() => progress.guessed.filter(({ chosen, right }) => chosen === right).length)
const heading = computed(() => {
  if (!result.value) return `You got ${own.value} of ${quotesPerRound} right`
  return { won: 'You won!', lost: `${name} won`, tied: 'It’s a tie' }[outcomeOf(result.value)]
})
</script>

<template>
  <div class="result">
    <h3>{{ heading }}</h3>
    <template v-if="result">
      <div class="scores">
        <p><strong>{{ result.own }}</strong>You</p>
        <span aria-hidden="true">:</span>
        <p><strong>{{ result.theirs }}</strong>{{ name }}</p>
      </div>
      <p v-if="result.coins" class="coins"><CoinIcon />+{{ formatCoins(result.coins) }}<span class="hidden"> coins</span></p>
      <p v-else-if="!result.isPaid" class="note">You two had already earned your coins that day. This round counts for the leaderboard.</p>
    </template>
    <p v-else class="note">
      {{ name }} has {{ daysToAccept }} days to accept, and then {{ daysToPlay }} {{ daysToPlay === 1 ? 'day' : 'days' }} to play. You get a notification with the result.
    </p>
    <ol v-if="progress.guessed.length">
      <li v-for="(quote, i) in progress.guessed" :key="i">
        <blockquote>{{ quote.text }}</blockquote>
        <p class="book"><strong>{{ books[quote.right]?.title }}</strong> {{ books[quote.right]?.author }}</p>
        <p :class="quote.chosen === quote.right ? 'right' : 'wrong'">
          <b>You:</b> {{ quote.chosen === null ? 'no answer' : quote.chosen === quote.right ? 'right' : books[quote.chosen]?.title }}
        </p>
        <p v-if="quote.theirs !== undefined" :class="quote.theirs === quote.right ? 'right' : 'wrong'">
          <b>{{ name }}:</b> {{ quote.theirs === null ? 'no answer' : quote.theirs === quote.right ? 'right' : books[quote.theirs]?.title }}
        </p>
      </li>
    </ol>
    <AppButton @click="emit('close')">Done</AppButton>
  </div>
</template>

<style scoped>
.result {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}

h3 {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.2;
  overflow-wrap: anywhere;
  text-align: center;
}

p,
blockquote {
  margin: 0;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.scores {
  display: grid;
  align-items: start;
  color: var(--color-text-muted);
  font-weight: 600;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  text-align: center;
}

.scores strong,
.scores span {
  display: block;
  color: var(--color-text);
  font-size: 3rem;
  font-variant-numeric: tabular-nums;
  font-weight: 800;
  line-height: 1.1;
}

.coins {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-gold-bright);
  font-size: 1.25rem;
  font-weight: 800;
  gap: 8px;
}

.note {
  color: var(--color-text-muted);
  text-align: center;
}

ol {
  display: grid;
  margin: 0;
  padding: 0;
  gap: 10px;
  grid-template-columns: minmax(0, 1fr);
  list-style: none;
}

li {
  display: grid;
  padding: 14px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  font-size: 0.875rem;
  gap: 6px;
  grid-template-columns: minmax(0, 1fr);
}

blockquote {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  font-size: 1rem;
  white-space: pre-line;
}

.book {
  color: var(--color-text-muted);
}

.book strong {
  color: var(--color-text);
}

.right {
  color: var(--color-success);
}

.wrong {
  color: var(--color-danger);
}

b {
  color: var(--color-text-muted);
  font-weight: 600;
}
</style>
