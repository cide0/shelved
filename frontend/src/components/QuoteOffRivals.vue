<script setup lang="ts">
// The friends of the user, each with what is possible right now: a challenge, an answer, or the next quote.
import { computed, reactive, ref } from 'vue'
import { quotesPerRound, rewards, secondsPerQuote, type QuoteOff, type Rival } from '../../../shared/quoteOffs.ts'
import { formatCoins } from '../coins.ts'
import { useLoadingAgain } from '../notifications.ts'
import { loadRivals } from '../quoteOffs.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import CoinIcon from './CoinIcon.vue'
import RivalRow from './RivalRow.vue'

defineProps<{ disabled?: boolean }>()
const emit = defineEmits<{ open: [id: number]; accepted: [round: QuoteOff]; challenge: [rival: Rival]; friends: [] }>()

const rivals = ref<Rival[]>([])
const load = () => loadRivals((loaded) => (rivals.value = loaded))
const loading = reactive(useSending(load))
void loading.send()
// Somebody may have answered or started a round.
useLoadingAgain(load)

/** Those that wait for the user come first. All others stay from A to Z. */
const sorted = computed(() => {
  const isWaiting = ({ round }: Rival) => round?.state === 'play' || round?.state === 'invited'
  return [...rivals.value.filter(isWaiting), ...rivals.value.filter((rival) => !isWaiting(rival))]
})

const prizes = [
  ['Win', rewards.win],
  ['Tie', rewards.tie],
  [`${quotesPerRound} of ${quotesPerRound}`, rewards.perfect],
] as const
</script>

<template>
  <div class="play">
    <section>
      <p>
        Challenge a friend: you both get the same {{ quotesPerRound }} quotes, half of them from each shelf, and
        {{ secondsPerQuote }} seconds to guess the book of each one.
      </p>
      <ul class="prizes">
        <li v-for="[name, coins] in prizes" :key="name">
          <span>{{ name }}</span>
          <b><CoinIcon class="coin" />{{ name.includes('of') ? '+' : '' }}{{ formatCoins(coins) }}<span class="hidden"> coins</span></b>
        </li>
      </ul>
      <p class="small">Your first finished round of the day with each friend pays coins.</p>
    </section>
    <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
    <div v-if="loading.done && !rivals.length" class="empty">
      <p>You need a friend to play against.</p>
      <AppButton @click="emit('friends')">Friends</AppButton>
    </div>
    <ul v-if="rivals.length" class="rivals">
      <RivalRow
        v-for="rival in sorted"
        :key="rival.person.id"
        :rival="rival"
        :disabled="disabled"
        @open="emit('open', $event)"
        @accepted="emit('accepted', $event)"
        @challenge="emit('challenge', rival)"
        @changed="load"
      />
    </ul>
  </div>
</template>

<style scoped>
.play,
section,
.rivals {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

.play {
  gap: 16px;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
}

.small,
.error {
  font-size: 0.875rem;
}

.error {
  color: var(--color-danger);
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.prizes {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.prizes li {
  display: grid;
  padding: 10px 4px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-weight: 600;
  gap: 4px;
  justify-items: center;
  line-height: 1.2;
}

b {
  display: flex;
  align-items: center;
  color: var(--color-text);
  font-size: 1rem;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  gap: 5px;
}

.coin {
  width: 18px;
  height: 18px;
}

.empty {
  display: grid;
  gap: 12px;
  justify-items: start;
}
</style>
