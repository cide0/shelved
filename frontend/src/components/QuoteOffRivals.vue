<script setup lang="ts">
// The friends of the user, each with what is possible right now: a challenge, an answer, or the next quote.
import { computed, reactive, ref, watch } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import { quotesPerRound, rewards, type Rival } from '../../../shared/quoteOffs.ts'
import { formatCoins } from '../coins.ts'
import { textMatches, wordsOf } from '../matching.ts'
import { useLoadingAgain } from '../notifications.ts'
import { loadRivals, type Opening } from '../quoteOffs.ts'
import { useKeptHeight } from '../searching.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import CoinIcon from './CoinIcon.vue'
import FriendSearch from './FriendSearch.vue'
import RivalRow from './RivalRow.vue'

const { disabled } = defineProps<{
  /** While a round is on its way. */
  disabled?: boolean
  open: (opening: Opening) => Promise<FormErrors | undefined>
}>()
const emit = defineEmits<{ friends: [] }>()

const rivals = ref<Rival[]>([])
// The buttons would change for a moment when a round is already accepted, but not shown yet.
const load = () => loadRivals((loaded) => disabled || (rivals.value = loaded))
const loading = reactive(useSending(load))
void loading.send()
// Somebody may have answered or started a round.
useLoadingAgain(load)
// It did not work, but something may have changed anyway, such as an invitation that is accepted now.
watch(() => disabled, (is) => is || void load())

/** Those that wait for the user come first. All others stay from A to Z. */
const sorted = computed(() => {
  const isWaiting = ({ round, last }: Rival) => round?.state === 'play' || round?.state === 'invited' || last?.isSeen === false
  return [...rivals.value.filter(isWaiting), ...rivals.value.filter((rival) => !isWaiting(rival))]
})

const search = ref('')
const found = computed(() => {
  const words = wordsOf(search.value)
  return sorted.value.filter(({ person }) => textMatches(person.username, words))
})
const { below, height } = useKeptHeight(search)

const prizes = [
  ['Win', rewards.win],
  ['Tie', rewards.tie],
  [`${quotesPerRound} of ${quotesPerRound}`, rewards.perfect],
] as const
</script>

<template>
  <div class="play">
    <section>
      <ul class="prizes">
        <li v-for="[name, coins] in prizes" :key="name">
          <span>{{ name }}</span>
          <b><CoinIcon class="coin" />{{ name.includes('of') ? '+' : '' }}{{ formatCoins(coins) }}<span class="hidden"> coins</span></b>
        </li>
      </ul>
      <p class="small">You can earn coins once a day with each friend.</p>
    </section>
    <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
    <div v-if="loading.done && !rivals.length" class="empty">
      <p>You need a friend to play against.</p>
      <AppButton @click="emit('friends')">Friends</AppButton>
    </div>
    <div v-if="rivals.length">
      <FriendSearch v-model="search" />
      <div ref="below" class="below" :style="{ minHeight: height }">
        <p class="none" role="status">{{ found.length ? '' : 'No matching friends' }}</p>
        <!-- The others are only hidden, as one of them may just be sending an answer. -->
        <ul v-show="found.length" class="rivals">
          <RivalRow
            v-for="rival in sorted"
            v-show="found.includes(rival)"
            :key="rival.person.id"
            :rival="rival"
            :disabled="disabled"
            :open="open"
            @changed="load"
          />
        </ul>
      </div>
    </div>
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

.below {
  padding-top: 12px;
}

.none:not(:empty) {
  padding-top: 4px;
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
