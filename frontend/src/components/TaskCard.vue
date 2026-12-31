<script setup lang="ts">
// One task: the form for its goal, or how far the user is with it.
import { computed, nextTick, reactive, ref, useId, useTemplateRef } from 'vue'
import { maxGoal, taskCoins, type Task, type TaskKind, type Tasks } from '../../../shared/tasks.ts'
import { useSending } from '../sending.ts'
import { saveGoal, tickOff } from '../tasks.ts'
import AppButton from './AppButton.vue'
import CoinIcon from './CoinIcon.vue'
import InputField from './InputField.vue'

const { kind, task, read = 0 } = defineProps<{
  kind: TaskKind
  task: Task
  /** How many pages the user has read today, or books this year. */
  read?: number
}>()
const emit = defineEmits<{ changed: [tasks: Tasks] }>()

const texts = {
  pages: {
    title: 'Pages per day',
    unit: 'page',
    question: 'How many pages would you like to read every day?',
    done: 'Done for today',
    again: 'Open again tomorrow.',
    paid: 'You already have the coins for today.',
  },
  books: {
    title: 'Books per year',
    unit: 'book',
    question: 'How many books would you like to read this year?',
    done: 'Reached',
    again: 'Starts again on January 1.',
    paid: 'You already have the coins for this year.',
  },
}[kind]
const amountOf = (count: number) => `${count} ${texts.unit}${count === 1 ? '' : 's'}`

const id = useId()
const card = useTemplateRef('card')
const state = useTemplateRef('state')

const editing = ref(false)
const typed = ref('')
const isForm = computed(() => editing.value || task.goal === null)
const progress = computed(() => `${Math.min(100, (read / (task.goal ?? 1)) * 100)}%`)

/** What had the focus may be gone now. */
async function keepFocus() {
  await nextTick()
  if (document.activeElement === document.body) state.value!.focus()
}

function show(tasks: Tasks) {
  editing.value = false
  typed.value = ''
  emit('changed', tasks)
}

let isRemoving = false
const saving = reactive(useSending(() => saveGoal(kind, isRemoving ? null : typed.value, show)))
async function save(event?: Event) {
  if (saving.sending || ticking.sending) return
  isRemoving = !event
  ticking.errors = {}
  await saving.send(event)
  await keepFocus()
}

const ticking = reactive(useSending(() => tickOff(show)))
async function tick() {
  if (saving.sending) return
  saving.errors = {}
  await ticking.send()
  await keepFocus()
}

async function edit() {
  typed.value = String(task.goal)
  saving.errors = {}
  ticking.errors = {}
  editing.value = true
  await nextTick()
  card.value!.querySelector('input')!.focus()
}
async function cancel() {
  editing.value = false
  typed.value = ''
  saving.errors = {}
  await nextTick()
  card.value!.querySelector<HTMLElement>('.change')!.focus()
}
</script>

<template>
  <section ref="card" :aria-labelledby="id">
    <header>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path v-if="kind === 'pages'" d="M12 6.5C10 5 7 4.5 3 4.5V18c4 0 7 .5 9 2 2-1.5 5-2 9-2V4.5c-4 0-7 .5-9 2ZM12 6.5V20" />
        <path v-else d="M4 4.5h4V20H4ZM8 7.5h4V20H8ZM13.2 6.3l3.8-1.1L21 19l-3.8 1.1Z" />
      </svg>
      <h3 :id="id">{{ texts.title }}</h3>
      <!-- What the user can earn, or has earned. -->
      <span class="coins" :class="{ earned: task.done }">
        <CoinIcon class="coin" />
        <span>{{ task.done ? '+' : '' }}{{ taskCoins }}<span class="hidden"> coins</span></span>
      </span>
    </header>

    <div ref="state" class="state" tabindex="-1" role="status">
      <template v-if="isForm">
        <p>{{ texts.question }}</p>
        <p v-if="task.done">{{ texts.paid }}</p>
      </template>
      <template v-else>
        <strong>
          {{ read }} <span>of {{ amountOf(task.goal!) }}{{ kind === 'pages' ? ' today' : '' }}</span>
        </strong>
        <div class="bar" aria-hidden="true"><i :style="{ width: progress }" /></div>
        <div v-if="task.done" class="done">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          <p><b>{{ texts.done }}.</b> {{ texts.again }}</p>
        </div>
      </template>
    </div>

    <form v-if="isForm" novalidate @submit.prevent="save">
      <InputField
        v-model="typed"
        :label="texts.title"
        label-hidden
        :name="kind"
        inputmode="numeric"
        autocomplete="off"
        :maxlength="String(maxGoal).length"
        :placeholder="kind === 'pages' ? 'Number of pages' : 'Number of books'"
        :error="saving.errors.goal"
      />
      <div class="buttons">
        <AppButton type="submit" :disabled="saving.sending">{{ editing ? 'Save goal' : 'Set goal' }}</AppButton>
        <AppButton v-if="editing" variant="outlined" :disabled="saving.sending" @click="cancel">Cancel</AppButton>
      </div>
    </form>
    <div v-else class="buttons">
      <AppButton v-if="kind === 'pages' && !task.done" class="tick" :disabled="ticking.sending || saving.sending" @click="tick">
        Done
      </AppButton>
      <AppButton class="change" variant="outlined" :disabled="ticking.sending || saving.sending" @click="edit">
        Change<span class="hidden"> goal, {{ texts.title }}</span>
      </AppButton>
      <AppButton variant="outlined" :disabled="ticking.sending || saving.sending" @click="save()">
        Remove<span class="hidden"> goal, {{ texts.title }}</span>
      </AppButton>
    </div>
    <p v-if="saving.errors.form ?? ticking.errors.form" class="error" role="alert">
      {{ saving.errors.form ?? ticking.errors.form }}
    </p>
    <p v-if="kind === 'pages'" class="note">
      Pages count by themselves when you change the page of a book you’re reading. For anything else you read, there is
      the “Done” button.
    </p>
    <p v-else class="note">
      A book counts when you raise its “Times read” on your shelf. Books that you add as already read don’t count.
    </p>
  </section>
</template>

<style scoped>
section {
  display: grid;
  padding: 18px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  gap: 14px;
  grid-template-columns: minmax(0, 1fr);
}

header {
  display: flex;
  align-items: center;
  gap: 12px;
}

header > svg {
  color: var(--color-accent);
}

h3 {
  min-width: 0;
  flex: 1;
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.coins {
  display: flex;
  flex: none;
  align-items: center;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  gap: 6px;
}

.earned {
  color: var(--color-gold-bright);
}

.coin {
  width: 22px;
  height: 22px;
}

.state {
  display: grid;
  gap: 12px;
  outline: none;
}

strong {
  font-size: 1.75rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.1;
}

strong span {
  color: var(--color-text-muted);
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: 0;
}

.bar {
  overflow: hidden;
  height: 10px;
  border-radius: 5px;
  background: var(--color-background);
}

.bar i {
  display: block;
  height: 100%;
  border-radius: 5px;
  background: var(--color-accent);
}

.done {
  display: flex;
  align-items: center;
  color: var(--color-accent);
  gap: 8px;
}

.done svg {
  flex: none;
}

b {
  color: var(--color-accent);
  font-weight: 700;
}

form {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.buttons button {
  min-height: 44px;
  flex: 1;
  padding-inline: 12px;
}

/* Alone in the first row. */
.buttons .tick {
  min-height: 48px;
  flex-basis: 100%;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
}

.note,
.error {
  font-size: 0.875rem;
}

.error {
  color: var(--color-danger);
  line-height: 1.2;
}

@media (prefers-reduced-motion: no-preference) {
  .bar i {
    transition: width 0.3s ease-out;
  }
}
</style>
