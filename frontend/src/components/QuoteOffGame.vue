<script setup lang="ts">
// One round of a quote off for the user: the start, each quote with its answer, and what came out.
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { Person } from '../../../shared/friends.ts'
import { quotesPerRound, secondsPerQuote, type Progress, type QuoteOff } from '../../../shared/quoteOffs.ts'
import { isPhone } from '../device.ts'
import { textMatches, wordsOf } from '../matching.ts'
import { answerQuote, askNext, challengeFriend, seeResult } from '../quoteOffs.ts'
import { useDoubleClicks } from '../removing.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import ChoiceRow from './ChoiceRow.vue'
import InputField from './InputField.vue'
import QuoteOffResult from './QuoteOffResult.vue'
import SearchIcon from './SearchIcon.vue'

const { friend, round, isPaidToday, footer } = defineProps<{
  /** Null if the account is gone. */
  friend: Person | null
  /** Without one, it is a new challenge. */
  round?: QuoteOff
  /** Whether the user has already earned their coins of today with this friend. */
  isPaidToday?: boolean
  /** Where the buttons go, so that they stay visible while the rest scrolls. */
  footer: HTMLElement | null
}>()
const emit = defineEmits<{
  /** Whether the time for a quote is running. */
  asking: [is: boolean]
  /** Whether the round has not started yet. */
  ready: [is: boolean]
  close: []
}>()

const name = computed(() => friend?.username ?? 'Your friend')
const books = shallowRef(round?.books ?? [])
const progress = shallowRef<Progress | undefined>(round)
/** After the last answer, it is still shown until the user goes on. */
const isOver = ref(round !== undefined && round.state !== 'play')

const guessed = computed(() => progress.value?.guessed ?? [])
const current = computed(() => progress.value?.current ?? null)
/** The quote that was just answered. */
const answered = computed(() => (current.value || isOver.value ? undefined : guessed.value.at(-1)))
const number = computed(() => guessed.value.length + (current.value ? 1 : 0))
const isRight = computed(() => answered.value?.chosen === answered.value?.right)
const verdict = computed(() => (isRight.value ? 'Right!' : answered.value?.chosen === null ? 'Time’s over' : 'Not this one'))

// ---- The time ----

const whole = secondsPerQuote * 1000
const left = ref(0)
const seconds = computed(() => Math.ceil(left.value / 1000))
/** For screen readers, which should not read out every second. */
const spokenTime = computed(() => (seconds.value <= 5 ? '5 seconds left' : seconds.value <= 10 ? '10 seconds left' : ''))
let end = 0
let timer: ReturnType<typeof setInterval> | undefined
function tick() {
  left.value = Math.max(0, end - performance.now())
  if (left.value > 0) return
  clearInterval(timer)
  // If an answer is on its way, that one counts.
  if (!answering.sending) void choose(null)
}
function startTime(progress: Progress) {
  clearInterval(timer)
  if (!progress.current) return
  end = performance.now() + progress.current.left
  left.value = progress.current.left
  timer = setInterval(tick, 100)
}
onBeforeUnmount(() => clearInterval(timer))

// ---- Going on ----

const root = useTemplateRef('root')
const actions = useTemplateRef('actions')
const { justChanged, skipDoubleClick } = useDoubleClicks()

async function use(next: Progress) {
  const isNew = next.guessed.length !== progress.value?.guessed.length || Boolean(next.current) !== Boolean(current.value)
  progress.value = next
  if (next.books) books.value = next.books
  startTime(next)
  if (!isNew) return
  search.value = ''
  // Something else is where the last click was.
  justChanged()
  await nextTick()
  root.value?.scrollIntoView?.({ block: 'start' })
  // On a phone, the keyboard would cover the books, so it only opens when the user wants it.
  const target = next.current ? root.value?.querySelector<HTMLElement>(isPhone() ? '.quote' : 'input') : actions.value?.querySelector('button')
  target?.focus({ preventScroll: true })
}

const going = reactive(
  useSending(() => {
    answering.errors = {}
    if (progress.value) return askNext(progress.value.id, use)
    return challengeFriend(friend!.id, (started) => {
      books.value = started.books
      void use(started)
    })
  }),
)

const chosen = ref<number | null>(null)
const answering = reactive(
  useSending(() => answerQuote(progress.value!.id, guessed.value.length, chosen.value, use)),
)
const problem = computed(() => answering.errors.form ?? going.errors.form)
function choose(book: number | null) {
  if (answering.sending || !current.value) return
  chosen.value = book
  return answering.send()
}

watch(current, (is) => emit('asking', Boolean(is)), { immediate: true })
watch(
  () => !isOver.value && !number.value,
  (is) => emit('ready', is),
  { immediate: true },
)
if (round) startTime(round)
// Not together with the last answer, after which the user still sees the right book.
watch(
  () => isOver.value && progress.value?.state === 'finished',
  (isShown) => isShown && void seeResult(progress.value!.id),
  { immediate: true },
)

async function finish() {
  isOver.value = true
  justChanged()
  await nextTick()
  root.value?.scrollIntoView?.({ block: 'start' })
  root.value?.focus({ preventScroll: true })
}

// ---- The list of books ----

const search = ref('')
const found = computed(() => {
  const words = wordsOf(search.value)
  return books.value
    .map((book, place) => ({ book, place }))
    .filter(({ book: { title, author } }) => textMatches(`${title} ${author}`, words))
})
function endSearch(event: KeyboardEvent) {
  if (!search.value) return
  event.preventDefault()
  search.value = ''
}
/** With the enter key, the only book that is left is chosen. Otherwise, it closes the keyboard of a phone. */
function submitSearch() {
  if (search.value.trim() && found.value.length === 1) void choose(found.value[0]!.place)
  else if (isPhone()) (document.activeElement as HTMLElement | null)?.blur()
}
</script>

<template>
  <div ref="root" class="game" tabindex="-1" @click.capture="skipDoubleClick">
    <QuoteOffResult v-if="isOver && progress" :progress="progress" :books="books" :name="name" />

    <div v-else-if="!current && !answered" class="start">
      <h3>Which book is it from?</h3>
      <p v-if="isPaidToday">
        You have already earned your coins with {{ name }} today. If this round ends today, you only play for the leaderboard.
      </p>
    </div>

    <template v-else>
      <div class="top" :class="{ kept: current }">
        <div class="line">
          <h3>Quote {{ number }} of {{ quotesPerRound }}</h3>
          <ol class="dots">
            <li
              v-for="i in quotesPerRound"
              :key="i"
              :class="guessed[i - 1] && (guessed[i - 1]!.chosen === guessed[i - 1]!.right ? 'right' : 'wrong')"
            >
              <span v-if="guessed[i - 1]" class="hidden">{{ guessed[i - 1]!.chosen === guessed[i - 1]!.right ? 'Right' : 'Wrong' }}</span>
            </li>
          </ol>
          <span v-if="current" class="seconds" :class="{ late: seconds <= 5 }" aria-hidden="true">{{ seconds }}</span>
          <span class="hidden" role="status">{{ current ? spokenTime : '' }}</span>
        </div>
        <div v-if="current" class="bar" :class="{ late: seconds <= 5 }" aria-hidden="true">
          <i :style="{ width: `${(left / whole) * 100}%` }" />
        </div>
        <blockquote class="quote" tabindex="-1">{{ current?.text ?? answered!.text }}</blockquote>
        <form v-if="current" role="search" @submit.prevent="submitSearch" @keydown.esc="endSearch">
          <InputField
            v-model="search"
            label="Search title or author"
            label-hidden
            clearable
            placeholder="Search title or author"
            name="quote-off-search"
            autocomplete="off"
            spellcheck="false"
            enterkeyhint="search"
            maxlength="200"
          >
            <template #icon><SearchIcon /></template>
          </InputField>
        </form>
      </div>

      <template v-if="current">
        <p v-if="!found.length" role="status">No matching books</p>
        <ul class="books">
          <li v-for="{ book, place } in found" :key="place">
            <ChoiceRow :book="book" :disabled="answering.sending || left === 0" @click="choose(place)" />
          </li>
        </ul>
      </template>
      <div v-else class="answer">
        <p class="verdict" :class="isRight ? 'right' : 'wrong'" role="status">
          {{ verdict }}<span class="hidden"> It is from {{ books[answered!.right]?.title }}.</span>
        </p>
        <ChoiceRow :book="books[answered!.right]!" mark="right" note="The right book" />
        <ChoiceRow v-if="answered!.chosen !== null && !isRight" :book="books[answered!.chosen]!" mark="wrong" note="Your answer" />
      </div>
    </template>

    <Teleport v-if="footer" :to="footer">
      <div v-if="!current || problem" ref="actions" class="actions" @click.capture="skipDoubleClick">
        <p v-if="problem" class="error" role="alert">{{ problem }}</p>
        <template v-if="current">
          <!-- The time is over, so there is nothing left to choose. -->
          <AppButton v-if="left === 0" variant="outlined" @click="choose(null)">Try again</AppButton>
        </template>
        <AppButton v-else-if="isOver" @click="emit('close')">Done</AppButton>
        <AppButton v-else-if="progress && progress.state !== 'play'" @click="finish">
          {{ progress.state === 'finished' ? 'See result' : 'Finish' }}
        </AppButton>
        <AppButton v-else :disabled="going.sending" @click="going.send()">{{ answered ? 'Next quote' : 'Start' }}</AppButton>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.game {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
  outline: none;
}

h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.2;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
}

ul,
ol {
  margin: 0;
  padding: 0;
  list-style: none;
}

.start,
.answer {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

.start {
  gap: 18px;
}

.start h3 {
  font-size: 1.25rem;
}

.actions {
  display: grid;
  padding: 14px 24px 20px;
  border-top: 1px solid var(--color-surface-hover);
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

/* A little wider than the content, like the rows. */
.top {
  display: grid;
  margin: -4px -8px 0;
  padding: 4px 8px 8px;
  background: var(--color-surface);
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

/* Stays at the top while the books scroll. After the answer, there is no need for it. */
.kept {
  position: sticky;
  z-index: 1;
  top: -4px;
}

.line {
  display: flex;
  min-height: 28px;
  align-items: center;
  gap: 12px;
}

.dots {
  display: flex;
  flex: 1;
  gap: 6px;
}

.dots li {
  position: relative;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--color-surface-hover);
}

.dots .right {
  background: var(--color-success);
}

.dots .wrong {
  background: var(--color-danger);
}

.seconds {
  font-size: 1.375rem;
  font-variant-numeric: tabular-nums;
  font-weight: 800;
  line-height: 1;
}

.seconds.late {
  color: var(--color-danger);
}

.bar {
  overflow: hidden;
  height: 8px;
  border-radius: 4px;
  background: var(--color-background);
}

.bar i {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: var(--color-accent);
}

.bar.late i {
  background: var(--color-danger);
}

/* A long quote scrolls by itself, so that there is always room for the books. */
.quote {
  overflow-y: auto;
  max-height: max(96px, 30cqh);
  margin: 0;
  padding: 12px 16px;
  border-left: 4px solid var(--color-accent);
  border-radius: 4px 12px 12px 4px;
  background: var(--color-surface-raised);
  line-height: 1.4;
  outline: none;
  overflow-wrap: anywhere;
  overscroll-behavior: contain;
  scrollbar-color: var(--color-border) transparent;
  scrollbar-width: thin;
  white-space: pre-line;
}

.books {
  display: grid;
  margin: 0 -8px -12px;
  gap: 2px;
  grid-template-columns: minmax(0, 1fr);
}

/* Those that can't be seen are not drawn yet. */
.books li {
  contain-intrinsic-size: auto 90px;
  content-visibility: auto;
}

.verdict {
  font-size: 1.25rem;
  font-weight: 800;
  line-height: 1.2;
}

.verdict.right {
  color: var(--color-success);
}

.verdict.wrong,
.error {
  color: var(--color-danger);
}

@media (prefers-reduced-motion: no-preference) {
  .bar i {
    transition: width 0.1s linear;
  }
}
</style>
