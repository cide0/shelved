<script setup lang="ts">
// A friend in the list of the quote offs.
import { computed, reactive, useTemplateRef } from 'vue'
import type { QuoteOff, Rival } from '../../../shared/quoteOffs.ts'
import { acceptInvitation, deadlineOf, declineInvitation, outcomeOf } from '../quoteOffs.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import UserPicture from './UserPicture.vue'

const { rival } = defineProps<{ rival: Rival; disabled?: boolean }>()
const emit = defineEmits<{ open: [id: number]; accepted: [round: QuoteOff]; challenge: []; changed: [] }>()

const row = useTemplateRef('row')
/** There is a result that the user hasn't seen yet. They only get their coins with it. */
const isReady = computed(() => rival.last?.isSeen === false)
const isTheirTurn = computed(() => rival.round?.state === 'play' || rival.round?.state === 'invited')
const state = computed(() => {
  const { round, last, missing, person, isPaidToday } = rival
  if (round) {
    const until = deadlineOf(round.until)
    if (round.state === 'play') return `It is your turn, until ${until}.`
    if (round.state === 'invited') return `${person.username} challenges you. Answer until ${until}.`
    if (round.state === 'challenging') return `${person.username} is playing first. You are invited after that.`
    return `Waiting for ${person.username}, until ${until}.`
  }
  if (missing) return missing
  const results = { won: 'You won', lost: 'You lost', tied: 'A tie,' }
  const result = last ? `${results[outcomeOf(last)]} ${last.own} to ${last.theirs}.` : 'No round so far.'
  return isPaidToday ? `${result} No more coins today.` : result
})
const note = computed(() => {
  if (!isReady.value) return state.value
  // Without the score, which they are about to see.
  return `Your result is ready.${rival.round || rival.missing ? ` ${state.value}` : ''}`
})

const accepting = reactive(useSending(() => acceptInvitation(rival.round!.id, (round) => emit('accepted', round))))
const declining = reactive(useSending(() => declineInvitation(rival.round!.id)))
const error = computed(() => {
  const errors = { ...accepting.errors, ...declining.errors }
  return errors.request ?? errors.form
})
async function decline() {
  accepting.errors = {}
  await declining.send()
  // The buttons are gone.
  row.value?.focus()
  emit('changed')
}
function accept() {
  declining.errors = {}
  void accepting.send()
}
</script>

<template>
  <li ref="row" tabindex="-1">
    <UserPicture class="picture" :user="rival.person" :size="44" />
    <div class="text">
      <strong>{{ rival.person.username }}</strong>
      <p>{{ note }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>
    <div class="buttons">
      <template v-if="rival.round?.state === 'invited'">
        <AppButton :disabled="disabled || accepting.sending || declining.sending" @click="accept">
          Accept<span class="hidden"> the challenge of {{ rival.person.username }}</span>
        </AppButton>
        <AppButton variant="outlined" :disabled="disabled || accepting.sending || declining.sending" @click="decline">
          Decline<span class="hidden"> the challenge of {{ rival.person.username }}</span>
        </AppButton>
      </template>
      <AppButton v-else-if="rival.round?.state === 'play'" :disabled="disabled" @click="emit('open', rival.round.id)">
        Continue<span class="hidden"> with {{ rival.person.username }}</span>
      </AppButton>
      <AppButton v-if="isReady" :variant="isTheirTurn ? 'outlined' : undefined" :disabled="disabled" @click="emit('open', rival.last!.id)">
        See result<span class="hidden"> of the round with {{ rival.person.username }}</span>
      </AppButton>
      <template v-if="!rival.round">
        <AppButton :variant="isReady ? 'outlined' : undefined" :disabled="disabled || rival.missing !== null" @click="emit('challenge')">
          Challenge<span class="hidden"> {{ rival.person.username }}</span>
        </AppButton>
        <AppButton v-if="rival.last && !isReady" variant="outlined" :disabled="disabled" @click="emit('open', rival.last.id)">
          Last round<span class="hidden"> with {{ rival.person.username }}</span>
        </AppButton>
      </template>
    </div>
  </li>
</template>

<style scoped>
/* A card like in the list of friends. */
li {
  display: grid;
  align-items: center;
  padding: 14px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  gap: 12px 14px;
  grid-template-columns: auto minmax(0, 1fr);
  outline: none;
}

.picture {
  background: var(--color-surface);
}

strong {
  display: block;
  font-weight: 600;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

p {
  margin: 2px 0 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.error {
  color: var(--color-danger);
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  grid-column: 1 / -1;
  gap: 8px;
}

.buttons:empty {
  display: none;
}

.buttons button {
  min-height: 44px;
  flex: 1 1 auto;
  padding-inline: 8px;
  white-space: nowrap;
}
</style>
