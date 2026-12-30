<script setup lang="ts">
// The quote offs: the friends one can play against, the leaderboard, and the round that is open.
import { computed, nextTick, reactive, ref, shallowRef, useTemplateRef } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import type { Person } from '../../../shared/friends.ts'
import type { QuoteOff } from '../../../shared/quoteOffs.ts'
import { askNext, loadRound, type Opening } from '../quoteOffs.ts'
import { useDoubleClicks } from '../removing.ts'
import { useSending } from '../sending.ts'
import AppOverlay from './AppOverlay.vue'
import ChoiceSwitch from './ChoiceSwitch.vue'
import QuoteOffGame from './QuoteOffGame.vue'
import QuoteOffInfo from './QuoteOffInfo.vue'
import QuoteOffLeaders from './QuoteOffLeaders.vue'
import QuoteOffRivals from './QuoteOffRivals.vue'

const { round = undefined } = defineProps<{
  /** The round to begin with, which the user has just accepted or wants to see. */
  round?: { id: number; friend: Person | null }
}>()
const emit = defineEmits<{ close: []; friends: [] }>()

const tabs = { play: 'Play', leaders: 'Leaderboard' }
const tab = ref<keyof typeof tabs>('play')

/** The round that is open. */
const game = shallowRef<QuoteOff>()
/** Whether the round to begin with is still on its way. */
const isWaiting = ref(round !== undefined)
const isAsking = ref(false)

const overlay = useTemplateRef('overlay')
const footer = useTemplateRef('footer')
// A double click on what led to the list must not begin a round there.
const { justChanged, skipDoubleClick } = useDoubleClicks()
justChanged()

async function show(next: QuoteOff | undefined) {
  game.value = next
  isWaiting.value = false
  isAsking.value = false
  loading.errors = {}
  justChanged()
  await nextTick()
  // A quote takes the focus itself.
  if (!next?.current) overlay.value?.startAgain()
}

const isOpening = ref(false)
/** Every way into a round goes through here, one at a time. If it is the user's turn for the first quote, it begins at once. */
async function open(opening: Opening): Promise<FormErrors | undefined> {
  if (isOpening.value) return
  isOpening.value = true
  let found: QuoteOff | undefined
  let errors = await opening((loaded) => (found = loaded))
  // Without the overlay, the time would run and nobody could see the quote.
  if (found && overlay.value) {
    const { id, state, guessed, current } = found
    if (state !== 'play' || guessed.length || current) void show(found)
    else errors = await askNext(id, (progress) => void show({ ...found!, ...progress }))
  }
  isOpening.value = false
  return errors
}

const loading = reactive(useSending(() => open((use) => loadRound(round!.id, use))))
async function begin() {
  await loading.send()
  if (!isWaiting.value) return
  // It did not work, so the list appears, with what is wrong.
  isWaiting.value = false
  await nextTick()
  overlay.value?.startAgain()
}
if (round) void begin()

const isInside = computed(() => Boolean(game.value) || isWaiting.value)
const title = computed(() => {
  if (!isInside.value) return 'Quote Offs'
  const friend = game.value ? game.value.friend : round?.friend
  return friend ? `You and ${friend.username}` : 'Quote Off'
})
</script>

<template>
  <!-- A click beside it would cost time while a quote can be seen. -->
  <AppOverlay
    ref="overlay"
    :title="title"
    steady
    :can-go-back="isInside"
    :kept="isAsking || isWaiting"
    @close="emit('close')"
    @back="show(undefined)"
  >
    <template v-if="!isInside" #beside-title><QuoteOffInfo /></template>
    <QuoteOffGame
      v-if="game"
      :round="game"
      :footer="footer"
      @asking="isAsking = $event"
      @close="show(undefined)"
    />
    <div v-else-if="!isWaiting" class="lists" @click.capture="skipDoubleClick">
      <ChoiceSwitch v-model="tab" label="What to show" :options="tabs" />
      <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
      <QuoteOffRivals
        v-if="tab === 'play'"
        :disabled="isOpening"
        :open="open"
        @friends="emit('friends')"
      />
      <QuoteOffLeaders v-else />
    </div>
    <p v-else class="waiting" role="status">Loading…</p>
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

/* Mostly, the round is there before anybody could read this. */
.waiting {
  margin: 0;
  animation: appear 0s 0.5s backwards;
  color: var(--color-text-muted);
}

@keyframes appear {
  from {
    opacity: 0;
  }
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
