<script setup lang="ts">
// The user and their friends, those with the most wins first. A click shows how somebody did against each other person.
import { reactive, ref } from 'vue'
import { playedRounds, winRate, type Ranked, type Score } from '../../../shared/quoteOffs.ts'
import { useLoadingAgain } from '../notifications.ts'
import { loadLeaders } from '../quoteOffs.ts'
import { useSending } from '../sending.ts'
import { user } from '../session.ts'
import UserPicture from './UserPicture.vue'

const leaders = ref<Ranked[]>([])
const load = () => loadLeaders((loaded) => (leaders.value = loaded))
const loading = reactive(useSending(load))
void loading.send()
useLoadingAgain(load)

const opened = ref<number>()
const isSelf = (id: number) => id === user.value?.id
const percent = (score: Score) => (playedRounds(score) ? `${Math.round(winRate(score) * 100)}%` : '–')
const count = (number: number, one: string, more: string) => `${number} ${number === 1 ? one : more}`
const scoreText = ({ wins, losses, ties }: Score) =>
  [count(wins, 'win', 'wins'), count(losses, 'loss', 'losses'), count(ties, 'tie', 'ties')].join(', ')
</script>

<template>
  <div class="leaders">
    <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
    <template v-if="leaders.length">
      <div class="head" aria-hidden="true"><span class="number">Wins</span><span class="number rate">Win rate</span></div>
      <ol>
        <li v-for="(ranked, i) in leaders" :key="ranked.person.id" :class="{ self: isSelf(ranked.person.id) }">
          <button
            type="button"
            :aria-expanded="opened === ranked.person.id"
            @click="opened = opened === ranked.person.id ? undefined : ranked.person.id"
          >
            <span class="place">{{ playedRounds(ranked) ? i + 1 : '–' }}</span>
            <UserPicture class="picture" :user="ranked.person" :size="40" />
            <span class="name">{{ isSelf(ranked.person.id) ? 'You' : ranked.person.username }}</span>
            <span class="number">{{ ranked.wins }}<span class="hidden"> wins, win rate </span></span>
            <span class="number rate">{{ percent(ranked) }}</span>
          </button>
          <div v-if="opened === ranked.person.id" class="details">
            <p>{{ playedRounds(ranked) ? `All rounds: ${scoreText(ranked)}` : 'No finished round so far.' }}</p>
            <ul v-if="ranked.against.length">
              <li v-for="other in ranked.against" :key="other.person.id">
                <UserPicture class="picture" :user="other.person" :size="28" />
                <span class="name">Against {{ isSelf(other.person.id) ? 'you' : other.person.username }}</span>
                <span class="score">{{ scoreText(other) }}</span>
              </li>
            </ul>
          </div>
        </li>
      </ol>
      <p class="note">Ties count as played, but not as won. Rounds against people you don’t know count too.</p>
    </template>
  </div>
</template>

<style scoped>
.leaders,
ol,
ul {
  display: grid;
  margin: 0;
  padding: 0;
  gap: 8px;
  grid-template-columns: minmax(0, 1fr);
  list-style: none;
}

.head {
  display: flex;
  justify-content: flex-end;
  padding-right: 14px;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-weight: 600;
  gap: 12px;
  line-height: 1.2;
}

ol > li {
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 12px;
  background: var(--color-surface-raised);
}

ol > .self {
  border-color: var(--color-accent);
}

button {
  display: flex;
  width: 100%;
  min-height: 60px;
  align-items: center;
  padding: 10px 13px;
  border: 0;
  border-radius: 11px;
  background: none;
  color: inherit;
  cursor: pointer;
  gap: 12px;
  text-align: left;
}

button:active {
  background: var(--color-surface-hover);
}

@media (hover: hover) {
  button:hover {
    background: var(--color-surface-hover);
  }
}

button:focus-visible {
  outline-offset: -3px;
}

.place {
  width: 20px;
  flex: none;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  text-align: center;
}

.picture {
  background: var(--color-surface);
}

.name {
  min-width: 0;
  flex: 1;
  font-weight: 600;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.number {
  width: 40px;
  flex: none;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

button .number {
  font-weight: 700;
}

.rate {
  width: 64px;
  color: var(--color-text-muted);
}

.details {
  display: grid;
  padding: 4px 14px 14px;
  gap: 10px;
  grid-template-columns: minmax(0, 1fr);
}

.details li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  font-size: 0.875rem;
  gap: 4px 10px;
}

.details .name {
  flex: 1 1 130px;
}

.score {
  color: var(--color-text-muted);
}

p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  line-height: 1.4;
}

.error {
  color: var(--color-danger);
}

/* Small phones need the space for the names. */
@container (max-width: 380px) {
  button {
    gap: 8px;
  }
}

@container (max-width: 320px) {
  button .picture {
    display: none;
  }

  .number {
    width: 32px;
  }

  .rate {
    width: 54px;
  }
}
</style>
