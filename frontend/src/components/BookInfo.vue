<script setup lang="ts">
// Title and author of the highlighted book, if it is being read, who has it if it is lent, and on the shelf of a friend
// the button to borrow it, with a label once the user has asked for it. On the own shelf, the page that the user is on
// can be changed here. It is not a part of the shelf, so it has the
// same size at every zoom. x is its middle on the screen, or the edge next to the book if it is `beside` it. The rest
// comes from infoPlace.
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { sent } from '../bookSwipes.ts'
import type { Progress } from '../bookmarks.ts'
import type { BorrowingHere } from '../borrowing.ts'
import { isPhone } from '../device.ts'
import BookLabel from './BookLabel.vue'
import LoanNote from './LoanNote.vue'
import PageStepper from './PageStepper.vue'
import ReadingNote from './ReadingNote.vue'
import RequestButton from './RequestButton.vue'

const { book, room, borrowing, progress, tappable } = defineProps<{
  book: Book
  x: number
  y: number
  above: boolean
  room: number
  /** The side of the book on which it is, if not in its middle. */
  beside?: 'left' | 'right'
  /** Only if the user can ask for the book. */
  borrowing?: BorrowingHere
  /** Only if the user is reading the book. */
  progress?: Progress
  /** A finger has highlighted the book, so a tap on the box opens it. */
  tappable: boolean
}>()

const emit = defineEmits<{
  /** The mouse is over the box, which can only be with a button in it or after a tap. */
  enter: []
  leave: []
  /** The Tab key on the button. */
  tab: [KeyboardEvent]
  /** The button has lost the focus. */
  blur: []
  /** The page should be typed into a window. */
  askPage: []
  /** A tap on the box, but not on its buttons, with the event that started it. */
  open: [PointerEvent]
}>()

const box = useTemplateRef('box')

const isAsked = computed(() => Boolean(borrowing?.isAsked(book.id)))
/** The label keeps its place when the request is taken back, so that the button stays under the mouse or the finger. */
const hasPlace = ref(isAsked.value)
let askedAt = -Infinity
watch(isAsked, () => {
  hasPlace.value = true
  askedAt = performance.now()
})

/** Where a tap on the box has started. The tap that shows the box may also end with a click on it, but starts before. */
let start: PointerEvent | undefined
function press(event: PointerEvent) {
  start = event.isPrimary && event.pointerType !== 'mouse' ? event : undefined
}

/** Only the click is the end of the tap: nothing of it can hit the opened book then. */
function click({ target, clientX, clientY }: MouseEvent) {
  const from = start
  start = undefined
  if (!tappable || !from || (target as Element).closest('.request, .page')) return
  // The label has moved the button away from the second tap of a double tap.
  if (performance.now() - askedAt < 500) return
  // A pen also clicks after a swipe.
  if (Math.hypot(clientX - from.clientX, clientY - from.clientY) < 9) emit('open', from)
}

// If it is too high, it gets wider first. Only what still doesn't fit then is cut.
onMounted(() => {
  const { style } = box.value!
  // The button may get a text below it later.
  const hasText = !box.value!.querySelector('button') || box.value!.querySelector('[role="alert"]')
  // The same goes for the label of a request.
  const later = (hasText ? 0 : 25) + (borrowing && !hasPlace.value ? 32 : 0)
  const tooHigh = () => box.value!.offsetHeight + later > room
  for (let width = 320; tooHigh() && width < window.innerWidth + 40; width += 40) {
    style.setProperty('--width', `${width}px`)
  }
  for (let lines = 2; tooHigh() && lines; lines--) style.setProperty('--author-lines', `${lines}`)
  for (let lines = 4; tooHigh() && lines; lines--) style.setProperty('--title-lines', `${lines}`)
})

// What was changed is saved without waiting any longer.
onBeforeUnmount(() => void progress?.finish(book))

const buttons = () => [...box.value!.querySelectorAll<HTMLElement>('button:enabled, input')]
/** From one to the next, and only then out of the box. */
function tab(event: KeyboardEvent) {
  const all = buttons()
  const next = all[all.indexOf(event.target as HTMLElement) + (event.shiftKey ? -1 : 1)]
  if (!next) return emit('tab', event)
  event.preventDefault()
  next.focus({ preventScroll: true })
}
const leaves = ({ relatedTarget }: FocusEvent) => !box.value?.contains(relatedTarget as Node | null)

defineExpose({
  /** Whether the user is typing in it. */
  isTyping: () => Boolean(box.value?.querySelector('input:focus')),
  /** Where it is on the screen. */
  bounds: () => box.value!.getBoundingClientRect(),
  /** Returns false if there is no button, or none that can be clicked. */
  focusButton() {
    const [button] = buttons()
    button?.focus({ preventScroll: true })
    return Boolean(button)
  },
})
</script>

<template>
  <Teleport to="body">
    <!-- With the mouse, the button never gets the focus, which it would lose when the mouse leaves. -->
    <div
      ref="box"
      class="info"
      :class="[beside, { above, reachable: borrowing || progress || tappable, tappable }]"
      :style="{ '--x': `${x}px`, '--y': `${y}px` }"
      @pointerenter="$event.pointerType === 'mouse' && emit('enter')"
      @pointerleave="$event.pointerType === 'mouse' && emit('leave')"
      @pointerdown="press"
      @click="click"
      @mousedown="($event.target as Element).closest('input') || $event.preventDefault()"
      @wheel.prevent
      @keydown.tab="tab"
      @focusout="leaves($event) && emit('blur')"
    >
      <!-- Screen readers find all of it in the list of the books. -->
      <p class="title" aria-hidden="true">{{ book.title }}</p>
      <p class="author" aria-hidden="true">{{ book.author }}</p>
      <!-- In a line of their own, also next to a short note about the loan. -->
      <div v-if="book.reading === 'now' || hasPlace" class="labels" aria-hidden="true">
        <ReadingNote v-if="book.reading === 'now'" />
        <BookLabel v-if="hasPlace" :class="{ gone: !isAsked }" text="Requested" :icon="sent" />
      </div>
      <LoanNote v-if="book.loan" class="loan" aria-hidden="true" :loan="book.loan" />
      <div v-if="progress" class="page">
        <PageStepper
          :page="progress.pageOf(book)"
          :pages="book.pages"
          :window="isPhone()"
          @change="progress.turnTo(book, $event)"
          @ask="emit('askPage')"
        />
        <p v-if="progress.errors.value[book.id]" role="alert">{{ progress.errors.value[book.id] }}</p>
      </div>
      <RequestButton v-if="borrowing" class="request" :book="book.id" :borrowing="borrowing" />
    </div>
  </Teleport>
</template>

<style scoped>
.info {
  --gap: 8px;

  position: fixed;
  top: var(--y);
  left: var(--x);
  width: max-content;
  /* Both labels fit next to each other. */
  max-width: min(var(--width, 288px), 100vw - 2 * var(--gap));
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  line-height: 1.4;
  overflow-wrap: anywhere;
  pointer-events: none;
  /* In the middle of the book, but never outside of the screen. 100% is the size of the box. */
  translate: clamp(var(--gap) - var(--x), var(--from, -50%), 100vw - var(--gap) - var(--x) - 100%) var(--up, 0);
}

.above {
  --up: -100%;
}

.left {
  --from: -100%;
}

.right {
  --from: 0%;
}

.reachable {
  pointer-events: auto;
  touch-action: none;
}

.tappable {
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  -webkit-user-select: none;
}

.labels {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.gone {
  visibility: hidden;
}

.labels,
.loan,
.page,
.request {
  margin-top: 8px;
}

.page p {
  margin: 6px 0 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}

.title,
.author {
  display: -webkit-box;
  overflow: hidden;
  margin: 0;
  -webkit-box-orient: vertical;
}

.title {
  font-weight: 700;
  -webkit-line-clamp: var(--title-lines, 5);
}

.author {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  -webkit-line-clamp: var(--author-lines, 3);
}
</style>
