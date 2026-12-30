<script setup lang="ts">
// The quote offs: the friends one can play against, the leaderboard, and the round that is open.
import { computed, nextTick, reactive, ref, shallowRef, useTemplateRef } from 'vue'
import type { Person } from '../../../shared/friends.ts'
import type { QuoteOff } from '../../../shared/quoteOffs.ts'
import { loadRound } from '../quoteOffs.ts'
import { useSending } from '../sending.ts'
import AppOverlay from './AppOverlay.vue'
import ChoiceSwitch from './ChoiceSwitch.vue'
import QuoteOffGame from './QuoteOffGame.vue'
import QuoteOffInfo from './QuoteOffInfo.vue'
import QuoteOffLeaders from './QuoteOffLeaders.vue'
import QuoteOffRivals from './QuoteOffRivals.vue'

const { round = undefined } = defineProps<{
  /** The id of the round to begin with. */
  round?: number
}>()
const emit = defineEmits<{ close: []; friends: [] }>()

const tabs = { play: 'Play', leaders: 'Leaderboard' }
const tab = ref<keyof typeof tabs>('play')

/** The game that is open. Without a round, it is a new challenge that hasn't started yet. */
const game = shallowRef<{ friend: Person | null; round?: QuoteOff; isPaidToday?: boolean }>()
const isAsking = ref(false)
/** Whether the open game shows its start page. */
const isReady = ref(false)

const overlay = useTemplateRef('overlay')
const footer = useTemplateRef('footer')
async function show(next: typeof game.value) {
  game.value = next
  isAsking.value = false
  loading.errors = {}
  await nextTick()
  overlay.value?.startAgain()
}

const showRound = (loaded: QuoteOff) => show({ friend: loaded.friend, round: loaded, isPaidToday: loaded.isPaidToday })

const wanted = ref(round)
const loading = reactive(
  useSending(() => loadRound(wanted.value!, (loaded) => void showRound(loaded))),
)
function open(id: number) {
  wanted.value = id
  void loading.send()
}
if (round !== undefined) open(round)

const title = computed(() => {
  if (!game.value) return 'Quote Offs'
  return game.value.friend ? `You and ${game.value.friend.username}` : 'Quote Off'
})
</script>

<template>
  <!-- A click beside it would cost time while a quote can be seen. -->
  <AppOverlay
    ref="overlay"
    :title="title"
    steady
    :can-go-back="Boolean(game)"
    :kept="isAsking"
    @close="emit('close')"
    @back="show(undefined)"
  >
    <template v-if="!game || isReady" #beside-title><QuoteOffInfo /></template>
    <QuoteOffGame
      v-if="game"
      :friend="game.friend"
      :round="game.round"
      :is-paid-today="game.isPaidToday"
      :footer="footer"
      @asking="isAsking = $event"
      @ready="isReady = $event"
      @close="show(undefined)"
    />
    <div v-else class="lists">
      <ChoiceSwitch v-model="tab" label="What to show" :options="tabs" />
      <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
      <QuoteOffRivals
        v-if="tab === 'play'"
        :disabled="loading.sending"
        @open="open"
        @accepted="showRound"
        @challenge="show({ friend: $event.person, isPaidToday: $event.isPaidToday })"
        @friends="emit('friends')"
      />
      <QuoteOffLeaders v-else />
    </div>
    <template #footer>
      <!-- The game puts its buttons here. -->
      <div ref="footer" class="footer" />
    </template>
  </AppOverlay>
</template>

<style scoped>
.lists {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}

/* At the bottom, also below a short text. When everything scrolls together, it stays there too. */
.footer {
  position: sticky;
  z-index: 1;
  bottom: 0;
  margin-top: auto;
  background: var(--color-surface);
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
