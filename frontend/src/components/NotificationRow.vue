<script setup lang="ts">
import { reactive, ref, useTemplateRef } from 'vue'
import type { AppNotification, NotificationKind } from '../../../shared/friends.ts'
import { answerBorrowRequest } from '../borrowing.ts'
import { answerRequest } from '../friends.ts'
import { acceptInvitation, declineInvitation, outcomeOf } from '../quoteOffs.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import UserPicture from './UserPicture.vue'

const { notification } = defineProps<{ notification: AppNotification }>()
const emit = defineEmits<{
  answered: []
  /** A quote off should be opened. */
  round: [id: number]
}>()

const row = useTemplateRef('row')
const answer = ref<'accept' | 'decline'>('accept')
const answering = reactive(
  useSending(() => {
    const { person, borrowRequest, quoteOff } = notification
    if (isInvitation) return answer.value === 'accept' ? acceptInvitation(quoteOff!.id) : declineInvitation(quoteOff!.id)
    return borrowRequest
      ? answerBorrowRequest(borrowRequest, answer.value === 'accept')
      : answerRequest(person!.id, answer.value)
  }),
)
const isInvitation = notification.kind === 'quote_off_invite'
const isOpen = isInvitation || notification.kind === 'friend_request' || notification.borrowRequest !== null

/** What comes after the username, and after the title of the book if it is about one. */
const texts: Partial<Record<NotificationKind, [before: string, after?: string]>> = {
  friend_request: ['would like to be your friend.'],
  friend_accepted: ['accepted your friend request.'],
  borrow_request: ['would like to borrow', '.'],
  borrow_declined: ['declined your request for', '.'],
  book_returned: ['gave back', '. It is on your shelf again.'],
  book_marked_returned: ['marked', ' as given back. Open it on your shelf to keep or remove it.'],
  quote_off_invite: ['challenges you to a quote off.'],
  quote_off_declined: ['declined your quote off.'],
  quote_off_expired: ['did not answer your quote off in time.'],
}
/** What comes after the title of the book when it is about nobody, or nobody in particular. */
const bookTexts: Partial<Record<NotificationKind, string>> = {
  borrow_missed: 'was lent to someone else.',
  borrower_deleted: 'is on your shelf again, as the account of its borrower was deleted.',
  owner_deleted: 'is gone from your shelf, as the account of its owner was deleted.',
}

/** Who has won a finished quote off, and how. */
function resultOf({ own, theirs }: NonNullable<AppNotification['quoteOff']>) {
  const score = { own: own ?? 0, theirs: theirs ?? 0 }
  const outcome = outcomeOf(score)
  return outcome === 'tied' ? `It is a tie, ${score.own} to ${score.theirs}.` : `You ${outcome} ${score.own} to ${score.theirs}.`
}

async function send(chosen: typeof answer.value) {
  answer.value = chosen
  await answering.send()
  if (answering.done) {
    if (isInvitation && chosen === 'accept') emit('round', notification.quoteOff!.id)
    else emit('answered')
  }
  // The buttons are gone.
  else if (document.activeElement === document.body) row.value!.focus()
}
</script>

<template>
  <li ref="row" tabindex="-1">
    <UserPicture v-if="notification.person" :user="notification.person" :size="40" />
    <span v-else class="book" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 4h11a1 1 0 0 1 1 1v15H7.500A1.500 1.500 0 0 1 6 18.500zM6 18.500A1.500 1.500 0 0 1 7.500 17H18" /></svg>
    </span>
    <div class="body">
      <div class="line">
        <p>
          <template v-if="notification.kind === 'borrow_accepted'">
            You received <strong>{{ notification.bookTitle }}</strong> from
            <strong>{{ notification.person?.username }}</strong>. It is on your shelf now.
          </template>
          <template v-else-if="notification.kind === 'quote_off_finished' && notification.quoteOff">
            Your quote off with <strong>{{ notification.person?.username }}</strong> is over. {{ resultOf(notification.quoteOff) }}
          </template>
          <template v-else-if="bookTexts[notification.kind]">
            <strong>{{ notification.bookTitle }}</strong> {{ bookTexts[notification.kind] }}
          </template>
          <template v-else>
            <strong>{{ notification.person?.username }}</strong> {{ texts[notification.kind]?.[0] }}
            <template v-if="notification.bookTitle !== null"><strong>{{ notification.bookTitle }}</strong>{{ texts[notification.kind]?.[1] }}</template>
          </template>
        </p>
        <span v-if="notification.isNew" class="new">New</span>
      </div>
      <!-- When the request is gone, there is nothing left to answer. -->
      <div v-if="isOpen && !answering.errors.request" class="buttons">
        <AppButton :disabled="answering.sending" @click="send('accept')">
          {{ notification.borrowRequest ? 'Lend it' : 'Accept' }}
        </AppButton>
        <AppButton variant="outlined" :disabled="answering.sending" @click="send('decline')">Decline</AppButton>
      </div>
      <div v-if="notification.kind === 'quote_off_finished' && notification.quoteOff" class="buttons">
        <AppButton variant="outlined" @click="emit('round', notification.quoteOff.id)">See result</AppButton>
      </div>
      <p v-if="answering.errors.request ?? answering.errors.form" class="error" role="alert">
        {{ answering.errors.request ?? answering.errors.form }}
      </p>
    </div>
  </li>
</template>

<style scoped>
li {
  display: flex;
  padding: 14px 8px;
  border-top: 1px solid var(--color-surface-hover);
  gap: 14px;
}

/* In the place of the picture, when it is about nobody. */
.book {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 50%;
  background: var(--color-surface-hover);
  color: var(--color-text-muted);
  place-items: center;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.body {
  display: grid;
  min-width: 0;
  flex: 1;
  align-self: center;
  gap: 12px;
}

.line {
  display: flex;
  align-items: start;
  gap: 12px;
}

p {
  min-width: 0;
  flex: 1;
  margin: 0;
  line-height: 1.375;
  overflow-wrap: anywhere;
}

strong {
  font-weight: 700;
}

.new {
  flex: none;
  margin-top: 1px;
  padding: 0 8px;
  border-radius: 10px;
  background: var(--color-badge);
  color: var(--color-background);
  font-size: 0.75rem;
  font-weight: 800;
  line-height: 20px;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.error {
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
