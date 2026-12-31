<script setup lang="ts">
// What the menu of a book in the list has: everything that can be done with it without taking it off the shelf.
import { computed, nextTick, reactive, useTemplateRef } from 'vue'
import { maxTimesRead, shelfFull, type Book, type Reading } from '../../../shared/books.ts'
import type { BookActions } from '../bookActions.ts'
import { useDoubleClicks } from '../removing.ts'
import { useSending } from '../sending.ts'
import CountField from './CountField.vue'
import DeleteQuestion from './DeleteQuestion.vue'
import GivingBack from './GivingBack.vue'
import MenuEntry from './MenuEntry.vue'

const { book, isVisit, actions } = defineProps<{
  book: Book
  /** It is on the shelf of a friend. */
  isVisit: boolean
  actions: BookActions
}>()
/** Whether the question about deleting the book is there instead of everything else. */
const asking = defineModel<boolean>('asking', { required: true })
const emit = defineEmits<{
  close: []
  edit: []
  /** The user is reading it from now on. */
  start: []
  /** The user has read it another time, or takes that back. */
  read: [times: number]
  /** A book that was given back stays on the own shelf. */
  changed: [book: Book]
  /** It is gone from there. */
  removed: []
}>()

/** The book that was given back, as long as the user has to say whether it stays on their shelf. */
const undecided = computed(() => {
  if (isVisit) return actions.returned.value
  return actions.canChange(book) ? undefined : book
})

function switchReading(reading: Reading) {
  if (reading === 'now' && book.reading !== 'now') return emit('start')
  void actions.setReading(book, book.reading === reading ? null : reading)
}

const isAsked = computed(() => actions.isAsked(book))
const isBlocked = computed(() => actions.isFree(book) && !isAsked.value && !actions.canAsk(book))
// Something else is where the mouse still is.
const { justChanged, skipDoubleClick } = useDoubleClicks()
async function ask() {
  if (!(await actions.ask(book, !isAsked.value))) justChanged()
}
async function giveBack() {
  if (await actions.giveBack(book)) return
  justChanged()
  // Otherwise, the question is there now.
  if (!actions.returned.value) emit('close')
}

const menu = useTemplateRef('menu')
function askToDelete() {
  asking.value = true
  justChanged()
}
async function cancelDeleting() {
  actions.forget(book.id)
  asking.value = false
  justChanged()
  await nextTick()
  menu.value!.querySelector<HTMLElement>('.danger')!.focus()
}
// The menu closes by itself as soon as the book is gone.
const deleting = reactive(useSending(() => actions.remove(book)))
</script>

<template>
  <div ref="menu" class="menu" @click.capture="skipDoubleClick">
    <div v-if="undecided" class="question">
      <!-- The book stays on the user's own shelf, or leaves it. On the shelf of a friend, nobody sees that. -->
      <GivingBack
        :book="undecided"
        @changed="(kept) => (isVisit ? emit('close') : emit('changed', kept))"
        @removed="isVisit ? emit('close') : emit('removed')"
      />
    </div>
    <DeleteQuestion
      v-else-if="asking"
      class="delete"
      question="Delete this book?"
      text="It will be gone from your shelf for good."
      :deleting="deleting.sending"
      @delete="deleting.send()"
      @cancel="cancelDeleting"
    />
    <template v-else-if="!isVisit">
      <MenuEntry
        v-if="book.loan?.kind !== 'borrowed'"
        text="I own this book"
        :note="book.loan && 'You can change this after it has been given back.'"
        :checked="book.owned"
        :disabled="!actions.canChangeOwned(book)"
        @choose="actions.setOwned(book, !book.owned)"
      >
        <path d="M19 17.5V3H7.5A2.5 2.5 0 0 0 5 5.5V19a2 2 0 0 0 2 2h12M5 19a1.5 1.5 0 0 1 2-1.5h12" />
      </MenuEntry>
      <MenuEntry text="Currently reading" :checked="book.reading === 'now'" @choose="switchReading('now')">
        <path d="M12 6.5C10 5 7 4.5 3 4.5v13.5c4 0 7 .5 9 2 2-1.5 5-2 9-2V4.5c-4 0-7 .5-9 2zm0 0V20" />
      </MenuEntry>
      <MenuEntry
        text="Want to read"
        :checked="book.reading === 'wanted'"
        :disabled="!actions.canWant(book)"
        @choose="switchReading('wanted')"
      >
        <path d="M6 3.5h12v17l-6-4.5-6 4.5z" />
      </MenuEntry>
      <div class="times">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="m8 12.5 2.7 2.7L16 9.5" />
        </svg>
        <CountField
          :model-value="book.timesRead"
          label="Times read"
          :max="maxTimesRead"
          @update:model-value="(times) => times !== book.timesRead && emit('read', times)"
        />
      </div>
      <MenuEntry text="Edit book" @choose="emit('edit')">
        <path d="m4 20 1-4.5L16 4.5a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5" />
      </MenuEntry>
      <MenuEntry
        v-if="book.loan?.kind !== 'borrowed'"
        text="Delete book"
        :note="book.loan && 'You can delete it after it has been given back.'"
        danger
        :disabled="!actions.canDelete(book)"
        @choose="askToDelete"
      >
        <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.25 11v5M13.75 11v5" />
      </MenuEntry>
    </template>
    <MenuEntry v-else-if="actions.canGiveBack(book)" text="Given back" @choose="giveBack">
      <path d="M9 14.5l-5-5 5-5M4 9.5h10.5a5.5 5.5 0 0 1 0 11H11" />
    </MenuEntry>
    <MenuEntry
      v-else-if="actions.isFree(book)"
      :text="isAsked ? 'Take back request' : 'Request to borrow'"
      :disabled="isBlocked"
      @choose="ask"
    >
      <path v-if="isAsked" d="M9 14.5l-5-5 5-5M4 9.5h10.5a5.5 5.5 0 0 1 0 11H11" />
      <path v-else d="M12 15V3.5M7.5 8 12 3.5 16.5 8M4 14.5v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
    </MenuEntry>
    <p v-else>{{ book.loan?.kind === 'lent' ? 'Lent out' : 'Not available to borrow' }}</p>
    <p v-if="actions.errors.value[book.id]" class="error" role="alert">{{ actions.errors.value[book.id] }}</p>
    <p v-else-if="isVisit && isBlocked && !undecided" class="error">{{ shelfFull }}</p>
  </div>
</template>

<style scoped>
.question {
  display: flex;
  flex-wrap: wrap;
  padding: 10px 14px 12px;
  gap: 12px;
}

/* In line with the entries. Next to the dots, the menu is narrow, also in a wide window. */
.menu > .delete {
  flex-wrap: wrap;
  margin: 0;
  padding: 10px 14px 12px;
}

.menu > .delete :deep(.text) {
  flex-basis: 100%;
  margin: 0 0 4px;
}

/* Like the entries. */
.times {
  display: flex;
  align-items: center;
  padding: 2px 6px 2px 14px;
  gap: 14px;
}

.times > :last-child {
  flex: 1;
}

.times :deep(.label) {
  font-size: 1rem;
}

.times :deep(button) {
  width: 44px;
  height: 44px;
  background: var(--color-surface-hover);
}

.times svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

p {
  margin: 0;
  padding: 12px 14px;
  color: var(--color-text-muted);
  line-height: 1.4;
}

.error {
  padding-block: 6px 10px;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.25;
}
</style>
