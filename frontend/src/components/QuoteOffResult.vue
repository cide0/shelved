<script setup lang="ts">
// What came out of a quote off: the scores as soon as both have played, and every quote with its answers.
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import {
  daysToAccept,
  daysToPlay,
  quotesPerRound,
  type ChoiceBook,
  type GuessedQuote,
  type Progress,
} from '../../../shared/quoteOffs.ts'
import { formatCoins } from '../coins.ts'
import { isCalm } from '../device.ts'
import { outcomeOf } from '../quoteOffs.ts'
import BookCover from './BookCover.vue'
import CoinIcon from './CoinIcon.vue'
import QuoteOffDots from './QuoteOffDots.vue'

const { progress, name } = defineProps<{
  progress: Progress
  books: ChoiceBook[]
  /** Of the friend. */
  name: string
}>()

const result = computed(() => progress.result)
const own = computed(() => progress.guessed.filter(({ chosen, right }) => chosen === right).length)
const heading = computed(() => {
  if (!result.value) return `You got ${own.value} of ${quotesPerRound} right`
  return { won: 'You won!', lost: `${name} won`, tied: 'It’s a tie' }[outcomeOf(result.value)]
})

/** The one of the friend is only there when the round is finished. */
const answersTo = ({ chosen, theirs }: GuessedQuote) => [
  { who: 'You', book: chosen },
  ...(theirs === undefined ? [] : [{ who: name, book: theirs }]),
]

const ownAnswers = computed(() => progress.guessed.map(({ chosen, right }) => chosen === right))
const theirAnswers = computed(() => progress.guessed.map(({ theirs, right }) => theirs === right))

// ---- From a dot to its quote ----

const cards = useTemplateRef('cards')
/** The quote that stands out for a moment. */
const shown = ref<number>()
async function show(quote: number) {
  // Otherwise, a second click on the same dot would not start it again.
  shown.value = undefined
  await nextTick()
  shown.value = quote
  const card = cards.value![quote]!
  card.focus({ preventScroll: true })
  card.scrollIntoView({ block: 'start', behavior: isCalm() ? 'instant' : 'smooth' })
}
</script>

<template>
  <div class="result">
    <h3>{{ heading }}</h3>
    <QuoteOffDots v-if="!result && progress.guessed.length" label="Your answers" :answers="ownAnswers" @choose="show" />
    <template v-if="result">
      <div class="scores">
        <div>
          <strong>{{ result.own }}</strong>
          <QuoteOffDots label="Your answers" :answers="ownAnswers" @choose="show" />
          <p>You</p>
        </div>
        <span aria-hidden="true">:</span>
        <div>
          <strong>{{ result.theirs }}</strong>
          <QuoteOffDots :label="`Answers of ${name}`" :answers="theirAnswers" @choose="show" />
          <p>{{ name }}</p>
        </div>
      </div>
      <p v-if="result.coins" class="coins"><CoinIcon />+{{ formatCoins(result.coins) }}<span class="hidden"> coins</span></p>
      <p v-else-if="!result.isPaid" class="note">This round only counts for the leaderboard, as you can earn coins once a day with {{ name }}.</p>
    </template>
    <p v-else class="note">
      {{ name }} has {{ daysToAccept }} days to accept, and then {{ daysToPlay }} {{ daysToPlay === 1 ? 'day' : 'days' }} to play. You get a notification with the result.
    </p>
    <ol v-if="progress.guessed.length">
      <li
        v-for="(quote, i) in progress.guessed"
        :key="i"
        ref="cards"
        :class="{ solved: ownAnswers[i], shown: shown === i }"
        tabindex="-1"
        @animationend.self="shown = undefined"
      >
        <!-- Empty lines would leave no room for the text. -->
        <blockquote>{{ quote.text.replace(/\s*\n\s*/g, '\n') }}</blockquote>
        <div class="book">
          <BookCover class="cover" :title="books[quote.right]?.title ?? ''" :url="books[quote.right]?.coverUrl ?? null" lazy />
          <p>
            <strong>{{ books[quote.right]?.title }}</strong>
            <small>{{ books[quote.right]?.author }}</small>
          </p>
        </div>
        <div class="answers">
          <p v-for="({ who, book }, j) in answersTo(quote)" :key="j" :class="book === quote.right ? 'right' : 'wrong'">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path :d="book === quote.right ? 'm5 12.5 4.5 4.5L19 7.5' : 'm7 7 10 10M17 7 7 17'" />
            </svg>
            <span><b>{{ who }}:</b> {{ book === null ? 'no answer' : book === quote.right ? 'right' : books[book]?.title }}</span>
          </p>
        </div>
      </li>
    </ol>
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

.scores p {
  padding: 0 8px;
}

/* On a phone, twelve dots in one line would look like one group. So each side is a card, with two rows of bigger dots.
   The size is that of the overlay. */
@container (max-width: 440px) {
  .scores {
    align-items: stretch;
    gap: 10px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .scores > div {
    padding: 10px 6px 12px;
    border-radius: 12px;
    background: var(--color-surface-raised);
  }

  .scores > span {
    display: none;
  }

  .scores .dots {
    --dot-size: 20px;

    max-width: 126px;
    margin-block: 4px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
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
  padding: 12px;
  /* Can only be seen on those that the user got right. */
  border: 2px solid transparent;
  /* A bit of space above it, also where the whole overlay scrolls. */
  scroll-margin-top: 6px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  font-size: 0.875rem;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

.solved {
  border-color: var(--color-success);
}

.shown {
  animation: stand-out 2s;
}

/* Looks like the quote in the game, so that it can't be taken for the book. */
blockquote {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  padding-left: 12px;
  border-left: 3px solid var(--color-accent);
  font-size: 1rem;
  font-style: italic;
  white-space: pre-line;
}

.book {
  display: flex;
  align-items: center;
  gap: 12px;
}

.book p {
  flex: 1;
  min-width: 0;
}

.cover {
  width: 36px;
  flex: none;
}

.book strong,
.book small,
.answers span {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/* A long name may need a line of its own. */
.answers span {
  -webkit-line-clamp: 3;
}

.book strong {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.25;
}

.book small {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  -webkit-line-clamp: 1;
}

.answers {
  display: grid;
  padding-top: 10px;
  border-top: 1px solid var(--color-surface-hover);
  gap: 6px;
  grid-template-columns: minmax(0, 1fr);
}

.answers p {
  display: flex;
  gap: 8px;
}

.answers svg {
  flex: none;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 3;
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

/* Waits until the list has scrolled there. */
@keyframes stand-out {
  0%,
  50% {
    background: color-mix(in srgb, var(--color-surface-raised), var(--color-accent) 18%);
  }
}
</style>
