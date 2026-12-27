<script setup lang="ts">
// A book that is taken off the shelf. It flies to the middle of the screen, can be turned in every direction,
// opened and leafed through, and goes back to its spot.
import { computed, nextTick, onBeforeUnmount, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { AtGoogle, Book } from '../../../shared/books.ts'
import type { Entry, EntryForm, EntryKind, Quote } from '../../../shared/entries.ts'
import type { Rating } from '../../../shared/friends.ts'
import { loadAtGoogle } from '../books.ts'
import { loanNews, type BorrowingHere } from '../borrowing.ts'
import { colorsOf } from '../covers.ts'
import { isCalm, isPhone } from '../device.ts'
import { loadRatings } from '../entries.ts'
import { useAnimations } from '../opening/animate.ts'
import { useEntries } from '../opening/entries.ts'
import { useGestures } from '../opening/gestures.ts'
import {
  backRotation,
  closedPlacing,
  ease,
  flightAt,
  frontPlacing,
  layoutFor,
  placingBetween,
  restRotation,
  spotOf,
  widened,
  type Placing,
} from '../opening/layout.ts'
import {
  bookmarkAt,
  lastSpread,
  pagesOf,
  sameSpread,
  spreadWith,
  type Bookmark,
  type EntriesPage,
} from '../opening/pages.ts'
import { playPageSound } from '../opening/pageSound.ts'
import { useLoadedPicture } from '../opening/picture.ts'
import { between, combine, degreesBetween, turnAround, turnSideways } from '../opening/rotation.ts'
import { useDoubleClicks } from '../removing.ts'
import type { OnScreen } from '../shelf.ts'
import type { Standing } from '../standing.ts'
import AppButton from './AppButton.vue'
import BookSpread from './BookSpread.vue'
import ClosedBook from './ClosedBook.vue'
import CoverWindows from './CoverWindows.vue'
import DeleteEntryOverlay from './DeleteEntryOverlay.vue'
import EditBookOverlay from './EditBookOverlay.vue'
import EntriesFiller from './EntriesFiller.vue'
import ExcerptOverlay from './ExcerptOverlay.vue'
import GivingBack from './GivingBack.vue'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'
import IconButton from './IconButton.vue'
import LikesOverlay from './LikesOverlay.vue'
import LoanNote from './LoanNote.vue'
import PreviewButton from './PreviewButton.vue'
import RatingsOverlay from './RatingsOverlay.vue'
import RequestButton from './RequestButton.vue'
import WriteEntryOverlay from './WriteEntryOverlay.vue'

const { item, screen, titleSize, highlighted, byKeyboard, brightness, opacity, readOnly } = defineProps<{
  item: Standing
  /** Where the shelf is right now. The user may turn the phone while the book is open. */
  screen: OnScreen
  /** Of the title on the spine, as it is on the shelf. */
  titleSize: number
  /** Whether the book was highlighted when it was clicked. */
  highlighted: boolean
  /** Whether the book was opened with the keyboard. */
  byKeyboard: boolean
  /** How bright the book is on the shelf otherwise, where 1 is normal. */
  brightness: number
  /** The same for how much of it can be seen. */
  opacity: number
  /** The book of a friend: the user can only read it and like its quotes. */
  readOnly: boolean
  /** What can be borrowed on this shelf. */
  borrowing: BorrowingHere
}>()
const emit = defineEmits<{
  /** It is back at its spot. */
  close: []
  edited: [book: Book]
  /** It is deleted and can't be seen any longer. */
  deleted: []
}>()

const { animate, keepMoving } = useAnimations()
// Also below an unboxed cover, so that it is there at once when the user wants it back.
const { loaded: original, loading } = useLoadedPicture(() => item.book.coverUrl)
const picture = computed(() => (item.book.cover ? undefined : original.value))
const colors = computed(() => colorsOf(item.book))

/** The book has the shape of its original cover, as long as it shows that one. */
const fittingLayout = () =>
  layoutFor(window.innerWidth, window.innerHeight, item.book.cover ? undefined : item.book.coverSize)
const layout = shallowRef(fittingLayout())
/** How far the closed book has the width of its pages, which it needs before it opens. */
const widening = ref(0)
const closedLayout = computed(() => widened(layout.value, widening.value))
const openLayout = computed(() => widened(layout.value, 1))
const scale = computed(() => layout.value.height / item.book.height)
const thickness = computed(() => item.width * scale.value)

// They are loaded while the book is on its way, which never waits for them.
const { entries, failed, load, save, remove, like } = useEntries(() => item.book.id)
// So are the summary and the preview. Without an answer, the back just stays empty.
const atGoogle = shallowRef<AtGoogle>()
void loadAtGoogle(item.book.id, (found) => (atGoogle.value = found))
const rights = computed(() => {
  const { loan, returnedFrom } = item.book
  // After giving a book back, the user first says whether it stays on their shelf.
  return readOnly || returnedFrom ? 'none' : loan?.kind === 'borrowed' ? 'own' : 'all'
})
/** The pages with quotes and notes, as soon as it is known what fits on them. */
const sections = shallowRef<EntriesPage[]>()
const pages = computed(() => pagesOf(sections.value ?? (failed.value ? 'failed' : 'loading')))

// There is something else in a book after it was given back, and again if it stays on the shelf.
watch([() => item.book.id, rights], () => {
  sections.value = undefined
  // The page with the notes may be gone.
  if (!busy) position.value = Math.min(position.value, lastSpread(pages.value, layout.value.single))
  void load()
})

/** "moving" is everything between the shelf, the closed book in the middle and the open one. */
const state = ref<'moving' | 'closed' | 'open'>('moving')
/** While something moves by itself or a finger holds a page. */
let busy = true
let wantsToLeave = false

// The closed book.
const placing = shallowRef<Placing>(closedPlacing(layout.value, thickness.value))
/** How far it is pulled out, and how far it has come to the middle. */
const out = ref(0)
const arrived = ref(0)
const shelfBrightness = ref(highlighted ? 1.16 : brightness)
const shelfOpacity = ref(highlighted ? Math.max(0.6, opacity) : opacity)

// The open book.
const isSpread = ref(false)
const cover = ref(0)
const position = ref(0)
const textSize = ref<number>()

// Usually they are there long before the book is open. If not, they wait until the first page can't be seen,
// as its texts would move while somebody reads them. Without an answer, they are just missing.
const loadedRatings = shallowRef<Rating[]>([])
const ratings = shallowRef<Rating[]>([])
void loadRatings(item.book.id, (loaded) => (loadedRatings.value = loaded))
watch([loadedRatings, () => isSpread.value && position.value < 1], ([loaded, isFirstPage]) => {
  if (isFirstPage || ratings.value === loaded) return
  ratings.value = loaded
  textSize.value = undefined
})

const dialog = useTemplateRef('dialog')
const closedBook = useTemplateRef('closedBook')
const nextButton = useTemplateRef('nextButton')
let usesKeyboard = byKeyboard
/** With the mouse, the dialog itself gets the focus, as the frame for the keyboard would appear otherwise. */
const focusOn = async (element: () => { $el: HTMLElement } | null) => {
  await nextTick()
  const target = usesKeyboard ? element()?.$el : dialog.value
  target?.focus({ preventScroll: true })
}

function fly(part: number) {
  const spot = spotOf(item.pose, item.height, screen)
  const flight = flightAt(part, spot, layout.value, thickness.value)
  placing.value = flight
  out.value = flight.out
  arrived.value = flight.arrived
}
fly(0)

/** One thing at a time. What the user wants in the meantime is ignored, except for closing the book. */
async function act(action: () => Promise<void>) {
  if (busy) return
  busy = true
  await action()
  busy = false
  measure()
  if (wantsToLeave) await leave()
}

async function takeOut() {
  let part = 0
  await animate(1150, (now) => fly((part = now)), () => wantsToLeave)
  if (wantsToLeave) return putBack(part)
  busy = false
  measure()
  state.value = 'closed'
  await focusOn(() => closedBook.value?.front ?? null)
}

async function putBack(from = 1) {
  shelfBrightness.value = brightness
  shelfOpacity.value = opacity
  await animate(900 * from, (part) => fly(from * (1 - part)))
  emit('close')
}

/** Turns the closed book the shortest way, and gives it the width of its cover, or with 1 the one of its pages. */
async function straighten(to: Placing, isOver?: () => boolean, width: 0 | 1 = 0) {
  const from = placing.value
  const before = widening.value
  const degrees = degreesBetween(from.rotation, to.rotation)
  await animate(
    240 + degrees * 2.2,
    (part) => {
      const eased = ease(part)
      placing.value = placingBetween(from, to, eased, between(from.rotation, to.rotation, eased))
      widening.value = before + (width - before) * eased
    },
    isOver,
  )
}

const showBack = () =>
  act(() => {
    spinning = undefined
    return straighten(closedPlacing(layout.value, thickness.value, backRotation), () => wantsToLeave)
  })

const open = () =>
  state.value === 'closed' &&
  act(async () => {
    state.value = 'moving'
    spinning = undefined
    await straighten(frontPlacing(layout.value, thickness.value), () => wantsToLeave, 1)
    if (wantsToLeave) return
    position.value = 0
    isSpread.value = true
    await animate(900, (part) => (cover.value = ease(part)), () => wantsToLeave)
    if (wantsToLeave) return
    state.value = 'open'
    await focusOn(() => nextButton.value)
  })

/** Back to the closed cover. */
async function shut() {
  state.value = 'moving'
  const from = cover.value
  await animate(700 * from, (part) => (cover.value = from * (1 - ease(part))))
  isSpread.value = false
  const front = frontPlacing(layout.value, thickness.value)
  const rest = closedPlacing(layout.value, thickness.value)
  await animate(260, (part) => {
    const eased = ease(part)
    placing.value = placingBetween(front, rest, eased, between(front.rotation, rest.rotation, eased))
    widening.value = 1 - eased
  })
}

async function leave() {
  wantsToLeave = true
  if (busy) return
  busy = true
  state.value = 'moving'
  spinning = undefined
  if (isSpread.value) await shut()
  if (degreesBetween(placing.value.rotation, restRotation) > 1 || placing.value.y !== layout.value.lift) {
    await straighten(closedPlacing(layout.value, thickness.value))
  }
  await putBack()
}

// Turning the closed book.

/** Belongs to the spinning after the book was let go. Another one, or none, ends it. */
let spinning: object | undefined

function spin(x: number, y: number) {
  const speed = layout.value.single ? 0.55 : 0.42
  const rotation = combine(turnAround(-y, x, 0, Math.hypot(x, y) * speed), placing.value.rotation)
  placing.value = closedPlacing(layout.value, thickness.value, rotation)
}

/** It keeps spinning for a moment and slows down. */
function spinOn(x: number, y: number) {
  if (isCalm()) return
  const own = (spinning = {})
  keepMoving((time) => {
    if (spinning !== own) return false
    spin(x * time, y * time)
    x *= Math.exp(-time / 420)
    y *= Math.exp(-time / 420)
    return Math.hypot(x, y) > 0.02
  })
}

// Turning pages.

const canTurn = (direction: 1 | -1) =>
  direction > 0 ? position.value < lastSpread(pages.value, layout.value.single) : position.value > 0

/** Lets a sheet turn to a spread, also from where a finger has let it go. */
async function turnTo(spread: number) {
  bookmark = undefined
  const from = position.value
  const way = spread - from
  const easing = Number.isInteger(from) ? ease : (part: number) => 1 - (1 - part) ** 2
  await animate(Math.max(180, 780 * Math.abs(way)), (part) => (position.value = from + way * easing(part)))
  position.value = spread
}

function turn(direction: 1 | -1) {
  if (state.value !== 'open' || busy) return
  if (canTurn(direction)) {
    playPageSound()
    void act(() => turnTo(position.value + direction))
  } else if (direction < 0) {
    void act(async () => {
      await shut()
      state.value = 'closed'
      await focusOn(() => closedBook.value?.front ?? null)
    })
  }
}

/** Turns to any spread like to the next one, however many pages are in between. */
async function goTo(spread: number) {
  if (state.value !== 'open' || busy || spread === position.value) return
  playPageSound()
  await act(() => {
    position.value = spread - Math.sign(spread - position.value)
    return turnTo(spread)
  })
}

let held = { spread: 0, direction: 1 }
const { listeners, filterClick } = useGestures({
  mode: () => {
    if (busy) return
    return state.value === 'closed' ? 'spin' : state.value === 'open' ? 'turn' : undefined
  },
  hold: () => (spinning = undefined),
  spin,
  throwAway: spinOn,
  startTurn: (direction) => {
    if (!canTurn(direction)) {
      turn(direction)
      return false
    }
    busy = true
    held = { spread: position.value, direction }
    return true
  },
  turn: (part) => (position.value = held.spread + held.direction * part),
  endTurn: (isDone) => {
    if (isDone) playPageSound()
    busy = false
    void act(() => turnTo(held.spread + (isDone ? held.direction : 0)))
  },
  width: () => openLayout.value.width,
})

/** The second click of a double click on the shelf does not send the book back. */
const start = performance.now()
const clickBeside = () => performance.now() - start > 500 && leave()

const arrows: Record<string, [x: number, y: number]> = {
  ArrowLeft: [-40, 0],
  ArrowRight: [40, 0],
  ArrowUp: [0, -40],
  ArrowDown: [0, 40],
}

const touch = () => (usesKeyboard = false)

function press(event: KeyboardEvent) {
  // What is typed in a window does not mean that the user finds the way with the keyboard.
  if (editing.value || changingCover.value || writing.value || deleting.value || likers.value || reading.value || rating.value) return
  usesKeyboard = true
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'Escape') {
    event.preventDefault()
    return void leave()
  }
  const arrow = arrows[event.key]
  if (!arrow) return
  if (state.value === 'closed' && !busy) {
    event.preventDefault()
    spinning = undefined
    spin(...arrow)
  } else if (arrow[0]) {
    turn(arrow[0] > 0 ? 1 : -1)
  }
}

/** What the user is reading, until they turn the page. It stays open when the pages are filled anew. */
let bookmark: Bookmark | undefined

/** The window or the cover has another size. While something moves, this has to wait. */
function measure() {
  const next = fittingLayout()
  if (busy || JSON.stringify(next) === JSON.stringify(layout.value)) return
  // This is only the keyboard of a phone.
  if (writing.value && next.x === layout.value.x) return
  const { single } = layout.value
  bookmark ??= bookmarkAt(pages.value, position.value, single)
  layout.value = next
  textSize.value = undefined
  if (isSpread.value) {
    position.value = Math.min(lastSpread(pages.value, next.single), sameSpread(position.value, single, next.single))
    placing.value = frontPlacing(next, thickness.value)
    // By then, the pages are filled for the new size.
    void nextTick(() => {
      const spread = bookmark && spreadWith(pages.value, bookmark, next.single)
      position.value = spread ?? Math.min(position.value, lastSpread(pages.value, next.single))
    })
  } else {
    spinning = undefined
    placing.value = closedPlacing(next, thickness.value)
  }
}

onMounted(() => {
  // From here on, the browser keeps the focus out of the page behind it.
  dialog.value!.showModal()
  if (!usesKeyboard) dialog.value!.focus()
  window.addEventListener('pointerdown', touch)
  window.addEventListener('keydown', press)
  window.addEventListener('resize', measure)
  void takeOut()
})
onBeforeUnmount(() => dialog.value!.close())
onUnmounted(() => {
  window.removeEventListener('pointerdown', touch)
  window.removeEventListener('keydown', press)
  window.removeEventListener('resize', measure)
})

// Changing the cover.

const changingCover = ref(false)

/** Turns around once, so that all of the new cover can be seen. */
async function showCovered(book: Book) {
  await closeWindow()
  emit('edited', book)
  await nextTick()
  measure()
  spinning = undefined
  await act(async () => {
    const turned = (part: number) => combine(turnSideways(360 * (ease(part) - 1)), restRotation)
    await animate(900, (part) => (placing.value = closedPlacing(layout.value, thickness.value, turned(part))), () => wantsToLeave)
  })
}

// Editing and deleting.

const editing = ref(false)
const visible = ref(1)

function showEdited(book: Book) {
  emit('edited', book)
  editing.value = false
  void leave()
}

async function vanish() {
  editing.value = false
  state.value = 'moving'
  busy = true
  await animate(300, (part) => (visible.value = 1 - part))
  emit('deleted')
}

// Giving back.

const isGivingBack = computed(() => !readOnly && Boolean(item.book.loan || item.book.returnedFrom))
const { justChanged, skipDoubleClick } = useDoubleClicks()

/** The book stays where it is, only what is below it changes. */
async function showReturned(book: Book) {
  justChanged()
  emit('edited', book)
  await nextTick()
  const answer = usesKeyboard && dialog.value?.querySelector<HTMLElement>('.question button')
  if (answer) answer.focus()
  else await focusOn(() => closedBook.value?.front ?? null)
}

function click(event: MouseEvent) {
  filterClick(event)
  skipDoubleClick(event)
}

/** Whether the window with the preview is open. */
const reading = ref(false)

// Writing and deleting quotes and notes.

const writing = shallowRef<{ kind: EntryKind; entry?: Entry }>()
const deleting = shallowRef<{ kind: EntryKind; entry: Entry }>()
/** The quote whose likes are shown. */
const likers = shallowRef<Quote>()

function write(kind: EntryKind, entry?: Entry) {
  if (!busy) writing.value = { kind, entry }
}

function askToDelete(kind: EntryKind, entry: Entry) {
  if (!busy) deleting.value = { kind, entry }
}

/** Whether the window with the ratings is open. */
const rating = ref(false)

/** The browser gives the focus back to the button that opened the window. */
async function closeWindow() {
  writing.value = deleting.value = likers.value = undefined
  reading.value = rating.value = changingCover.value = false
  await nextTick()
  if (!usesKeyboard) dialog.value?.focus({ preventScroll: true })
  // The keyboard of a phone needs a moment to disappear.
  setTimeout(() => dialog.value && measure(), 500)
}

async function retry() {
  await load()
  // Its button is gone now.
  if (!dialog.value?.contains(document.activeElement)) await focusOn(() => nextButton.value)
}

/** The owner may have marked the book as given back in the meantime. The shelf then loads its books again. */
function checkLoan() {
  if (item.book.loan) loanNews.value++
}

async function saveWritten(form: EntryForm) {
  const written = writing.value!
  const { kind, entry } = written
  let id = 0
  const errors = await save(kind, entry?.id, form, (saved) => (id = saved.id))
  if (errors) checkLoan()
  // The user may have closed the window in the meantime.
  if (errors || writing.value !== written) return errors
  await closeWindow()
  await goTo(spreadWith(pages.value, { kind, id }, layout.value.single) ?? position.value)
  bookmark = { kind, id }
  if (usesKeyboard) dialog.value?.querySelector<HTMLElement>(`.half [data-entry="${kind}-${id}"] button`)?.focus()
}

async function removeAsked() {
  const asked = deleting.value!
  const errors = await remove(asked.kind, asked.entry.id)
  if (errors) {
    checkLoan()
    return errors
  }
  bookmark = undefined
  if (deleting.value === asked) {
    await closeWindow()
    // The button that opened the window is gone.
    await focusOn(() => nextButton.value)
  }
  await goTo(Math.min(position.value, lastSpread(pages.value, layout.value.single)))
}

const origin = computed(() => `${layout.value.x + placing.value.x}px ${layout.value.y + placing.value.y}px`)
</script>

<template>
  <!-- The browser closes a dialog by itself if somebody insists, for example with the back button of a phone. -->
  <dialog
    ref="dialog"
    class="stage"
    tabindex="-1"
    :aria-label="`${item.book.title} by ${item.book.author}`"
    :style="{
      '--book': colors.ground,
      '--on-book': colors.ink,
      '--width': `${isSpread ? openLayout.width : closedLayout.width}px`,
      '--height': `${layout.height}px`,
      '--x': `${layout.x}px`,
      '--y': `${layout.y}px`,
      '--title-lines': layout.titleLines,
      '--span': `${layout.span}px`,
      '--padding': `${layout.padding}px`,
      '--below': `${layout.below}px`,
      // Seen straight on, wherever it is, so that no side of it appears too early.
      perspectiveOrigin: origin,
      opacity: visible,
    }"
    @cancel.self.prevent="leave"
    @close.self="emit('close')"
    v-on="listeners"
    @click.capture="click"
    @click.self="clickBeside"
    @dragstart.prevent
  >
    <EntriesFiller v-if="entries" :entries="entries" :layout="openLayout" :rights="rights" @filled="sections = $event" />
    <div class="dark" :style="{ opacity: arrived }" @click="clickBeside" />
    <BookSpread
      v-if="isSpread"
      v-model:text-size="textSize"
      :book="item.book"
      v-bind="{ pages, ratings, picture, loading, titleSize, scale, cover, position }"
      :layout="openLayout"
      :width="item.width"
      @turn="turn"
      @write="write"
      @remove="askToDelete"
      @like="like($event.id)"
      @likers="likers = $event"
      @raters="rating = !busy"
      @retry="retry"
    />
    <ClosedBook
      v-else
      ref="closedBook"
      :book="item.book"
      v-bind="{ picture, loading, atGoogle, titleSize, scale, placing, out }"
      :layout="closedLayout"
      :width="item.width"
      :brightness="shelfBrightness"
      :opacity="shelfOpacity"
      @open="open"
      @show-back="showBack"
    />

    <template v-if="state === 'open'">
      <IconButton class="previous" :class="{ low: layout.single && !layout.low }" label="Previous page" @click="turn(-1)">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
      </IconButton>
      <!-- Not disabled at the end, as a disabled button loses the focus. -->
      <IconButton
        ref="nextButton"
        class="next"
        :class="{ low: layout.single && !layout.low }"
        label="Next page"
        :aria-disabled="!canTurn(1) && Number.isInteger(position)"
        @click="turn(1)"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
      </IconButton>
    </template>
    <div v-if="state === 'closed'" class="below" :class="{ flat: layout.low, noted: item.book.loan, asking: item.book.returnedFrom }">
      <LoanNote v-if="item.book.loan" class="loan" :loan="item.book.loan" />
      <div class="buttons">
        <AppButton v-if="!readOnly && !item.book.returnedFrom" variant="raised" @click="editing = true">Edit</AppButton>
        <AppButton v-if="rights === 'all'" variant="outlined" @click="changingCover = true">Change cover</AppButton>
        <GivingBack v-if="isGivingBack" :book="item.book" @changed="showReturned" @removed="vanish" />
        <RequestButton v-if="borrowing.isAvailable(item.book.id)" :book="item.book.id" :borrowing="borrowing" />
        <PreviewButton v-if="atGoogle?.previewId" @click="reading = true" />
        <GoogleNote v-if="item.book.googleId">
          <GoogleLink :id="item.book.googleId" :title="item.book.title" />
        </GoogleNote>
      </div>
      <p>{{ isPhone() ? 'Swipe to turn the book, tap to open it' : 'Drag to turn the book, click to open it' }}</p>
    </div>
    <IconButton v-if="state !== 'moving'" class="close" label="Close the book" @click="leave">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </IconButton>
  </dialog>
  <EditBookOverlay
    v-if="editing"
    :book="item.book"
    @close="editing = false"
    @saved="showEdited"
    @deleted="vanish"
  />
  <CoverWindows v-if="changingCover" :book="item.book" :changed="showCovered" @close="closeWindow" />
  <ExcerptOverlay
    v-if="reading && atGoogle?.previewId"
    :google-id="atGoogle.previewId"
    :title="item.book.title"
    @close="closeWindow"
  />
  <WriteEntryOverlay v-if="writing" v-bind="writing" :save="saveWritten" @close="closeWindow" />
  <DeleteEntryOverlay v-if="deleting" :kind="deleting.kind" :remove="removeAsked" @close="closeWindow" />
  <RatingsOverlay v-if="rating" :ratings="ratings" @close="closeWindow" />
  <LikesOverlay v-if="likers" :likes="likers.likes" @close="closeWindow" />
</template>

<style scoped>
/* Not all dialogs, as this would also change the windows that open on top of this one. */
.stage {
  --left: calc(var(--x) - var(--width) / 2);
  --top: calc(var(--y) - var(--height) / 2);

  position: fixed;
  overflow: hidden;
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  inset: 0;
  outline: none;
  perspective: 2400px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.stage::backdrop {
  background: none;
}

.stage:active :deep(.book) {
  cursor: grabbing;
}

.dark {
  position: absolute;
  background: color-mix(in srgb, color-mix(in srgb, var(--color-background), var(--color-shadow) 60%) 84%, transparent);
  inset: 0;
}

.close,
.previous,
.next {
  position: absolute;
}

.close {
  top: 16px;
  right: 16px;
}

.previous,
.next {
  top: calc(var(--y) - 24px);
}

.previous {
  left: calc(var(--x) - var(--span) - 76px);
}

.next {
  left: calc(var(--x) + var(--span) + 28px);
}

/* On phones, they are below the page. */
.low {
  top: auto;
  bottom: 18px;
}

.low.previous {
  left: calc(50% - 68px);
}

.low.next {
  left: calc(50% + 20px);
}

[aria-disabled='true'] {
  cursor: default;
  opacity: 0.3;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.below {
  position: absolute;
  top: var(--below);
  right: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  color: var(--color-text-muted);
  gap: 8px;
  line-height: 1.4;
  pointer-events: none;
  text-align: center;
}

/* There is only room for one row. */
.flat {
  flex-direction: row;
  justify-content: center;
  gap: 16px;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  /* The text below the button for a request moves nothing next to it. */
  align-items: start;
  justify-content: center;
  padding: 0 12px;
  gap: 10px 16px;
}

.buttons:empty {
  display: none;
}

.below .buttons > * {
  --button-place: center;

  min-height: 48px;
}

.below .buttons > *,
.buttons :deep(.giving button) {
  pointer-events: auto;
}

.buttons :deep(.giving p) {
  pointer-events: none;
}

.flat .buttons {
  flex: none;
  flex-wrap: nowrap;
  padding: 0 0 0 12px;
}

.flat > p {
  padding-right: 12px;
}

.loan {
  margin-bottom: 4px;
  padding: 0 16px;
  color: var(--color-text);
}

.flat .loan {
  max-width: 40%;
  margin: 0;
  padding: 0 0 0 12px;
}

/* Who has the book is more important than this text, if there is little room. So are a question and what went wrong. */
.flat:is(.noted, .asking) > p,
.below:has(.giving [role='alert']) > p {
  display: none;
}

.flat:is(.noted, .asking) .buttons {
  padding-right: 12px;
}

.flat.asking .buttons {
  flex: 0 1 auto;
  align-items: center;
}

.flat :deep(.question p) {
  min-width: 0;
  flex: 0 1 190px;
}

/* There is no second row for the text below the button. */
.flat .buttons {
  position: relative;
}

.flat :deep(:is(.request, .giving) > [role='alert']) {
  position: absolute;
  top: calc(100% + 3px);
  left: 50%;
  translate: -50%;
  white-space: nowrap;
}

@media (max-width: 759px) {
  .flat:is(.noted, .asking) .buttons {
    gap: 8px;
  }

  /* Not the picture of Google. */
  .flat .buttons :deep(button:not(:has(img))) {
    flex: none;
    padding-inline: 14px;
  }

  .flat :deep(.question p) {
    font-size: 0.875rem;
  }
}

/* The buttons are more important than the text next to them. */
@media (max-width: 640px) {
  .flat > p {
    display: none;
  }
}

/* One line, as there is no room for more on phones. The first page has the whole name. */
@media (max-width: 759px) and (min-height: 500px) {
  .loan {
    white-space: nowrap;
  }

  .loan :deep(:last-child) {
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

/* On phones, there can be a second row of buttons, and only the longest ones have enough room for it. */
@media (max-width: 759px) and (min-height: 500px) and (max-height: 839px) {
  .below {
    gap: 4px;
  }

  .buttons {
    gap: 4px 10px;
  }

  .buttons :deep(.request) {
    gap: 4px;
  }

  .loan {
    margin: 0;
  }

  /* Then the buttons need the space. */
  .below:is(.noted, .asking, :has([role='alert'])) > p {
    display: none;
  }

  .asking {
    margin-top: -12px;
  }

  .buttons :deep(.question p) {
    font-size: 0.875rem;
    line-height: 1.2;
  }

  /* So does the text about what went wrong. */
  .below:has(.giving [role='alert']) :is(.loan, :deep(.question p)) {
    display: none;
  }
}

p {
  margin: 0;
}
</style>
