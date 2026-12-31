<script setup lang="ts">
// A book that is taken off the shelf. It flies to the middle of the screen, can be turned in every direction,
// opened and leafed through, and goes back to its spot. A recommended book comes from its tile in the list instead. If
// it isn't on the shelf of a friend, it is sealed: there is nothing in it, so it can only be turned.
import { computed, inject, nextTick, onBeforeUnmount, onMounted, onUnmounted, provide, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { AtGoogle, Book } from '../../../shared/books.ts'
import type { Entry, EntryForm, EntryKind, Quote } from '../../../shared/entries.ts'
import type { Rating } from '../../../shared/friends.ts'
import type { Suggestion, SuggestionDetails } from '../../../shared/recommendations.ts'
import { bookProgress, inBook, loadBookmarks, ownBookmarks } from '../bookmarks.ts'
import { loadAtGoogle } from '../books.ts'
import { loanNews, type BorrowingHere } from '../borrowing.ts'
import { colorsOf } from '../covers.ts'
import { isCalm, isPhone } from '../device.ts'
import { loadRatings } from '../entries.ts'
import { useAnimations } from '../opening/animate.ts'
import { changeCloseUp, roomOf, wholeBook, type CloseUp } from '../opening/closeUp.ts'
import { useEntries } from '../opening/entries.ts'
import type { Fit } from '../opening/firstPage.ts'
import { provideFoil } from '../opening/foil.ts'
import { useGestures } from '../opening/gestures.ts'
import { stepsOf, useGlide } from '../opening/glide.ts'
import { markFlight, useMarkFlight } from '../opening/markFlight.ts'
import {
  backRotation,
  closedPlacing,
  ease,
  flightAt,
  flightFrom,
  frontPlacing,
  layoutBetween,
  layoutFor,
  placingBetween,
  restRotation,
  spotOf,
  viewDistance,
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
import { loadPageSound, playPageSound } from '../opening/pageSound.ts'
import { useLoadedPicture } from '../opening/picture.ts'
import { between, combine, degreesBetween, turnAround, turnSideways } from '../opening/rotation.ts'
import { useDoubleClicks } from '../removing.ts'
import type { OnScreen } from '../shelf.ts'
import type { Standing } from '../standing.ts'
import { viewBetween, type Point } from '../zoom.ts'
import AppButton from './AppButton.vue'
import BookmarkOverlay from './BookmarkOverlay.vue'
import BookSpread from './BookSpread.vue'
import ClosedBook from './ClosedBook.vue'
import CommentOverlay from './CommentOverlay.vue'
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
import ReaderStars from './ReaderStars.vue'
import RequestButton from './RequestButton.vue'
import WishButton from './WishButton.vue'
import WriteEntryOverlay from './WriteEntryOverlay.vue'

const { item, screen, tile, highlighted, byKeyboard, brightness = 1, opacity = 1, readOnly, suggestion, details, gone } = defineProps<{
  item: Standing
  /** Where the shelf is right now. The user may turn the phone while the book is open. */
  screen?: OnScreen
  /** The picture of its cover in a list that it comes from, if that is not a shelf. */
  tile?: HTMLElement
  /** Whether the book was highlighted when it was clicked. */
  highlighted?: boolean
  /** Whether the book was opened with the keyboard. */
  byKeyboard: boolean
  /** How bright the book is on the shelf otherwise, where 1 is normal. */
  brightness?: number
  /** The same for how much of it can be seen. */
  opacity?: number
  /** The book of a friend: the user can only read it and like its quotes. */
  readOnly: boolean
  /** What can be borrowed on this shelf. */
  borrowing: BorrowingHere
  /** If the book is recommended. Only when it is on the shelf of a friend can it be opened. */
  suggestion?: Suggestion
  /** What a sealed book shows, as soon as it is known. */
  details?: SuggestionDetails
  /** The place it comes from is gone, so it just fades when it is closed. */
  gone?: boolean
}>()
const emit = defineEmits<{
  /** It is back at its spot. */
  close: []
  edited: [book: Book]
  /** It is deleted and can't be seen any longer. */
  deleted: []
}>()

const isSealed = Boolean(suggestion && !suggestion.onShelf)

const { animate, keepMoving } = useAnimations()
// Also below an unboxed cover, so that it is there at once when the user wants it back.
const { loaded: original, loading } = useLoadedPicture(() => item.book.coverUrl)
const picture = computed(() => (item.book.cover ? undefined : original.value))
const colors = computed(() => colorsOf(item.book))

/** The book has the shape of its original cover, as long as it shows that one. */
const fittingLayout = () =>
  layoutFor(window.innerWidth, window.innerHeight, item.book.cover ? undefined : item.book.coverSize, rowsBelow())
/**
 * The height of everything below a recommended book, see the styles of `.recommended`: the rating, the buttons, which
 * need two rows on phones, a line of text, and who has the book.
 */
function rowsBelow() {
  if (!suggestion) return 0
  return 26 + (window.innerWidth < 760 ? 106 : 48) + 27 + (item.book.loan ? 37 : 0)
}
const layout = shallowRef(fittingLayout())
/** How far the closed book has the width of its pages, which it needs before it opens. */
const widening = ref(0)
const closedLayout = computed(() => widened(layout.value, widening.value))
const openLayout = computed(() => widened(layout.value, 1))
const scale = computed(() => layout.value.height / item.book.height)
const thickness = computed(() => item.width * scale.value)

/** The book can be edited while something is still on its way for the old version. Then only the last answer counts. */
function lastOnly<Found>(load: (book: number, use: (found: Found) => void) => unknown, use: (found: Found) => void) {
  let loads = 0
  return () => {
    const own = ++loads
    void load(item.book.id, (found) => own === loads && use(found))
  }
}

// They are loaded while the book is on its way, which never waits for them.
const { entries, failed, load, save, remove, like } = useEntries(() => item.book.id)
// So are the summary and the preview. Without an answer, the back just stays empty.
const foundAtGoogle = shallowRef<AtGoogle>()
const findAtGoogle = lastOnly(loadAtGoogle, (found) => (foundAtGoogle.value = found))
if (!isSealed) {
  void load()
  findAtGoogle()
  void loadPageSound()
}
/** Finding out how all these texts fit takes so long that the book would not fly smoothly. Until then, nobody sees them. */
const hasLanded = ref(false)
/** Whether its cover has just been found, and it is getting the shape of it. */
const isReshaping = ref(false)
const hasSettled = computed(() => hasLanded.value && !isReshaping.value)
const atGoogle = computed(() => (hasSettled.value ? (details?.atGoogle ?? foundAtGoogle.value) : undefined))
const atHardcover = computed(() => (hasSettled.value ? details?.atHardcover : undefined))
const rights = computed(() => {
  const { loan, returnedFrom } = item.book
  // After giving a book back, the user first says whether it stays on their shelf.
  return readOnly || returnedFrom ? 'none' : loan?.kind === 'borrowed' ? 'own' : 'all'
})
// The bookmark in the real book, and not where the user is in this one. Only on the own shelf can it be pulled out.
const progress = inject(bookProgress, undefined)
const isMarkMine = computed(() => Boolean(progress && rights.value !== 'none' && inBook(item.book)))
// The window of the bookmark is arranged by them, and shall not change any more while the bookmark flies there.
watch(isMarkMine, (isMine) => isMine && !ownBookmarks.value && void loadBookmarks(), { immediate: true })
/** Also before the last change is saved. */
const markedPage = computed(() => (isMarkMine.value ? progress!.pageOf(item.book) : undefined))
/** It flies into its window. */
const flight = useMarkFlight()
provide(markFlight, flight)
/** Whether that is open. */
const marking = flight.isOpen
const mark = computed(() => ({
  page: markedPage.value,
  pullable: isMarkMine.value && state.value !== 'moving',
}))
function pullOut() {
  void (busy || state.value === 'moving' ? flight.slideBack() : flight.open())
}
/** The book goes down a bit then. */
const isMarkComing = computed(() => flight.out.value > 0.1)
async function putMarkBack() {
  if (await flight.leave()) await closeWindow()
}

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
/** While something moves by itself, or the mouse or a finger holds a page. */
let busy = true
let wantsToLeave = false

// The closed book.
const placing = shallowRef<Placing>(closedPlacing(layout.value, thickness.value))
/** How far it is pulled out, and how far it has come to the middle. */
const out = ref(0)
const arrived = ref(0)
provideFoil(() => state.value === 'closed', () => placing.value.rotation, out)
/** How the user has zoomed in on it. Everything else that moves the book knows nothing of this. */
const closeUp = shallowRef(wholeBook)
/**
 * The size for which it is drawn, always a whole number, so that everything stays at whole pixels. Drawing it takes
 * time, so while the user zooms, it is only stretched.
 */
const detail = ref(1)
let sharpening: ReturnType<typeof setTimeout> | undefined
watch(
  () => closeUp.value.scale,
  (scale) => {
    clearTimeout(sharpening)
    if (scale === 1) detail.value = 1
    else sharpening = setTimeout(() => (detail.value = Math.ceil(scale)), 200)
  },
)
onUnmounted(() => clearTimeout(sharpening))
const shelfBrightness = ref(highlighted ? 1.16 : brightness)
const shelfOpacity = ref(highlighted ? Math.max(0.6, opacity) : opacity)

// The open book.
const isSpread = ref(false)
const cover = ref(0)
const position = ref(0)
const textSize = shallowRef<Fit>()

// Usually they are there long before the book is open. If not, they wait until the first page can't be seen,
// as its texts would move while somebody reads them. Until then, and without an answer, it shows the book's own stars.
const loadedRatings = shallowRef<Rating[]>([])
const ratings = shallowRef<Rating[]>([])
const findRatings = lastOnly(loadRatings, (loaded) => (loadedRatings.value = loaded))
if (!isSealed) findRatings()
watch([loadedRatings, () => isSpread.value && position.value < 1], ([loaded, isFirstPage]) => {
  if (isFirstPage || ratings.value === loaded) return
  ratings.value = loaded
  textSize.value = undefined
})

const dialog = useTemplateRef('dialog')
const dark = useTemplateRef('dark')
const closedBook = useTemplateRef('closedBook')
/** On the edge of the page, if there is another one. */
const nextButton = () => dialog.value?.querySelector<HTMLElement>('.half .next')
let usesKeyboard = byKeyboard
/** With the mouse, the dialog itself gets the focus, as the frame for the keyboard would appear otherwise. */
const focusOn = async (element: () => HTMLElement | null | undefined) => {
  await nextTick()
  const target = (usesKeyboard && element()) || dialog.value
  target?.focus({ preventScroll: true })
}
const front = (): HTMLElement | undefined => (isSealed ? undefined : (closedBook.value?.front ?? undefined))

/** The way from the picture in the list. A shelf has its own. */
const fromTile = () => {
  const picture = tile!.getBoundingClientRect()
  return (part: number) => flightFrom(part, picture, layout.value, thickness.value)
}

function fly(part: number) {
  const flight = tile
    ? fromTile()(part)
    : flightAt(part, spotOf(item.pose, item.height, screen!), layout.value, thickness.value)
  placing.value = flight
  out.value = flight.out
  arrived.value = flight.arrived
}
fly(0)

const { isGliding, glide, stop: stopGliding, aim, land } = useGlide(900, () => {
  const way = stepsOf(fromTile())
  return [
    { element: dark.value!, frames: way.map(({ arrived }) => ({ opacity: arrived })) },
    ...closedBook.value!.moving(way),
  ]
})
// The cover may only be found or loaded on the way.
watch([layout, picture], aim, { flush: 'post' })

/** One thing at a time. What the user wants in the meantime is ignored, except for closing the book. */
async function act(action: () => Promise<void>) {
  if (busy) return
  busy = true
  zooming = undefined
  await action()
  busy = false
  measure()
  if (wantsToLeave) await leave()
}

async function takeOut() {
  let part = 0
  // Until the browser has drawn all of the book, it still looks like its picture in the list, so nobody sees that.
  if (tile && !isCalm()) {
    part = await glide(0, 1)
    if (!wantsToLeave) {
      fly(1)
      void land()
    }
  } else await animate(1150, (now) => fly((part = now)), () => wantsToLeave)
  if (wantsToLeave) return putBack(part)
  busy = false
  measure()
  state.value = 'closed'
  hasLanded.value = true
  await focusOn(front)
}

async function putBack(from = 1) {
  shelfBrightness.value = brightness
  shelfOpacity.value = opacity
  if (tile && !isCalm()) {
    // The start is the end now, for the time after the animations.
    fly(0)
    await glide(from, -1)
  } else await animate(900 * from, (part) => fly(from * (1 - part)))
  emit('close')
}

/**
 * Turns the closed book the shortest way, and gives it the width of its cover, or with 1 the one of its pages. All of
 * it can be seen again at the end.
 */
async function straighten(to: Placing, isOver?: () => boolean, width: 0 | 1 = 0) {
  const from = placing.value
  const before = widening.value
  const degrees = degreesBetween(from.rotation, to.rotation)
  const zoomOut = zoomTo(wholeBook)
  await animate(
    240 + degrees * 2.2 + Math.log2(closeUp.value.scale) * 160,
    (part) => {
      const eased = ease(part)
      placing.value = placingBetween(from, to, eased, between(from.rotation, to.rotation, eased))
      widening.value = before + (width - before) * eased
      zoomOut(eased)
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
  !isSealed &&
  state.value === 'closed' &&
  act(async () => {
    state.value = 'moving'
    spinning = undefined
    await straighten(frontPlacing(openLayout.value, thickness.value), () => wantsToLeave, 1)
    if (wantsToLeave) return
    position.value = 0
    isSpread.value = true
    await animate(900, (part) => (cover.value = ease(part)), () => wantsToLeave)
    if (wantsToLeave) return
    state.value = 'open'
    await focusOn(nextButton)
  })

/** Back to the closed cover. */
async function shut() {
  state.value = 'moving'
  const from = cover.value
  await animate(700 * from, (part) => (cover.value = from * (1 - ease(part))))
  isSpread.value = false
  const front = frontPlacing(openLayout.value, thickness.value)
  const rest = closedPlacing(layout.value, thickness.value)
  await animate(260, (part) => {
    const eased = ease(part)
    placing.value = placingBetween(front, rest, eased, between(front.rotation, rest.rotation, eased))
    widening.value = 1 - eased
  })
}

async function leave() {
  // On the way back, it is already going where it should.
  if (!wantsToLeave) stopGliding()
  wantsToLeave = true
  if (busy) return
  busy = true
  state.value = 'moving'
  spinning = zooming = undefined
  if (gone) {
    await fade()
    return emit('close')
  }
  if (isSpread.value) await shut()
  const isTurned = degreesBetween(placing.value.rotation, restRotation) > 1
  if (isTurned || placing.value.y !== layout.value.lift || closeUp.value !== wholeBook) {
    await straighten(closedPlacing(layout.value, thickness.value))
  }
  await putBack()
}

// Turning the closed book.

/** Belongs to the spinning after the book was let go. Another one, or none, ends it. */
let spinning: object | undefined

function spin(x: number, y: number) {
  // From close up, the same turn moves what is seen much further.
  const speed = (layout.value.single ? 0.55 : 0.42) / Math.sqrt(closeUp.value.scale)
  const rotation = combine(turnAround(-y, x, 0, Math.hypot(x, y) * speed), placing.value.rotation)
  placing.value = closedPlacing(layout.value, thickness.value, rotation)
  // Seen from the side, the book is slimmer, and must not get lost.
  showCloseUp(closeUp.value)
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

// Zooming in on the closed book.

/** Belongs to the zooming that goes on by itself, and knows where it ends. Another one, or none, ends it. */
let zooming: { to: CloseUp } | undefined

const changed = (view: CloseUp, from: Point, to: Point, factor?: number) => {
  const next = changeCloseUp(view, roomOf(layout.value, thickness.value, placing.value), from, to, factor)
  // Always the same one, so that everybody knows when nothing is zoomed.
  return next.scale > 1 ? next : wholeBook
}
const middle = { x: 0, y: 0 }
const showCloseUp = (view: CloseUp) => (closeUp.value = changed(view, middle, middle))

/** Draws every part of the way to another view, from 0 to 1. */
function zoomTo(to: CloseUp) {
  const from = closeUp.value
  return (part: number) => void showCloseUp(part < 1 ? viewBetween(from, to, part) : to)
}

function zoomByHand(from: Point, to: Point, factor: number) {
  zooming = undefined
  const onBook = ({ x, y }: Point) => ({
    x: x - layout.value.x - placing.value.x,
    y: y - layout.value.y - placing.value.y,
  })
  closeUp.value = changed(closeUp.value, onBook(from), onBook(to), factor)
}

/** Within a moment, while the user can go on turning the book. */
function zoomGently(to: CloseUp) {
  const own = (zooming = { to })
  const draw = zoomTo(to)
  const time = 260 + Math.abs(Math.log2(to.scale / closeUp.value.scale)) * 90
  void animate(time, (part) => draw(1 - (1 - part) ** 3), () => zooming !== own).then(() => {
    if (zooming === own) zooming = undefined
  })
}

const zoomKeys: Record<string, number> = { '+': 1.5, '=': 1.5, '-': 1 / 1.5, '0': 0 }

// Turning pages.

const canTurn = (direction: 1 | -1) =>
  direction > 0 ? position.value < lastSpread(pages.value, layout.value.single) : position.value > 0

/** Lets a sheet turn to a spread, also from where it was let go. */
async function turnTo(spread: number) {
  bookmark = undefined
  const from = position.value
  const way = spread - from
  const easing = Number.isInteger(from) ? ease : (part: number) => 1 - (1 - part) ** 2
  await animate(Math.max(180, 780 * Math.abs(way)), (part) => (position.value = from + way * easing(part)))
  position.value = spread
  await nextTick()
  // The button that was pressed is gone at the first and the last page.
  if (!dialog.value?.contains(document.activeElement)) dialog.value?.focus({ preventScroll: true })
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
      await focusOn(front)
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

/** The page that the mouse or a finger holds. */
const held = shallowRef<{ spread: number; direction: 1 | -1 }>()
const { listeners, filterClick } = useGestures({
  mode: () => {
    if (busy) return
    return state.value === 'closed' ? 'spin' : state.value === 'open' ? 'turn' : undefined
  },
  hold: () => (spinning = undefined),
  spin,
  throwAway: spinOn,
  zoom: zoomByHand,
  startTurn: (direction) => {
    if (!canTurn(direction)) {
      turn(direction)
      return false
    }
    busy = true
    held.value = { spread: position.value, direction }
    return true
  },
  turn: (part) => (position.value = held.value!.spread + held.value!.direction * part),
  endTurn: (isDone) => {
    const { spread, direction } = held.value!
    held.value = undefined
    if (isDone) playPageSound()
    busy = false
    void act(() => turnTo(spread + (isDone ? direction : 0)))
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
  if (editing.value || changingCover.value || writing.value || deleting.value || likers.value || reading.value || rating.value || commenting.value || marking.value) return
  usesKeyboard = true
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'Escape') {
    event.preventDefault()
    return void leave()
  }
  const factor = zoomKeys[event.key]
  if (factor !== undefined && state.value === 'closed' && !busy) {
    event.preventDefault()
    return zoomGently(changed(zooming?.to ?? closeUp.value, middle, middle, factor))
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
  if (busy || isReshaping.value || JSON.stringify(next) === JSON.stringify(layout.value)) return
  // This is only the keyboard of a phone.
  if ((writing.value || marking.value) && next.x === layout.value.x) return
  const { single } = layout.value
  bookmark ??= bookmarkAt(pages.value, position.value, single)
  layout.value = next
  textSize.value = undefined
  if (isSpread.value) {
    position.value = Math.min(lastSpread(pages.value, next.single), sameSpread(position.value, single, next.single))
    placing.value = frontPlacing(openLayout.value, thickness.value)
    // By then, the pages are filled for the new size.
    void nextTick(() => {
      const spread = bookmark && spreadWith(pages.value, bookmark, next.single)
      position.value = spread ?? Math.min(position.value, lastSpread(pages.value, next.single))
    })
  } else {
    spinning = undefined
    placing.value = closedPlacing(next, thickness.value)
    zoomGently(wholeBook)
  }
}

/** The cover of a recommended book may only be found while it is on its way or already in the middle. Nothing jumps then. */
async function reshape() {
  if (wantsToLeave) return
  const from = layout.value
  const to = fittingLayout()
  isReshaping.value = true
  await animate(
    360,
    (part) => {
      layout.value = part < 1 ? layoutBetween(from, to, ease(part)) : to
      if (state.value === 'closed') placing.value = closedPlacing(layout.value, thickness.value, placing.value.rotation)
    },
    () => wantsToLeave,
  )
  isReshaping.value = false
  measure()
}
if (isSealed) watch(() => item.book.coverSize, reshape)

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
    const zoomOut = zoomTo(wholeBook)
    const turned = (part: number) => combine(turnSideways(360 * (ease(part) - 1)), restRotation)
    await animate(
      900,
      (part) => {
        placing.value = closedPlacing(layout.value, thickness.value, turned(part))
        zoomOut(ease(part))
      },
      () => wantsToLeave,
    )
  })
}

// Editing and deleting.

const editing = ref(false)
const visible = ref(1)
const fade = () => animate(300, (part) => (visible.value = 1 - part))

/** The book stays in the middle, as the user has turned it, and shows what is new. */
async function showEdited(book: Book) {
  const { title, author, isbn, googleId } = item.book
  justChanged()
  emit('edited', book)
  // None of the old ones may be there when the book is opened, and the texts need another size.
  loadedRatings.value = []
  textSize.value = undefined
  findRatings()
  if (title !== book.title || author !== book.author || isbn !== book.isbn || googleId !== book.googleId) {
    foundAtGoogle.value = undefined
    findAtGoogle()
  }
  await closeWindow()
  // It may be thicker now, and with another cover it can have another shape.
  placing.value = closedPlacing(layout.value, thickness.value, placing.value.rotation)
  zoomGently(wholeBook)
  measure()
}

async function vanish() {
  editing.value = false
  state.value = 'moving'
  busy = true
  await fade()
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
  else await focusOn(front)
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
/** The same for the one with all of the comment. */
const commenting = ref(false)

/** The browser gives the focus back to the button that opened the window. */
async function closeWindow() {
  writing.value = deleting.value = likers.value = undefined
  reading.value = rating.value = commenting.value = changingCover.value = editing.value = false
  await nextTick()
  if (!usesKeyboard) dialog.value?.focus({ preventScroll: true })
  // The keyboard of a phone needs a moment to disappear.
  setTimeout(() => dialog.value && measure(), 500)
}

async function retry() {
  await load()
  // Its button is gone now.
  if (!dialog.value?.contains(document.activeElement)) await focusOn(nextButton)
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
    await focusOn(nextButton)
  }
  await goTo(Math.min(position.value, lastSpread(pages.value, layout.value.single)))
}

const origin = computed(() => {
  const at = (axis: 'x' | 'y') => `${layout.value[axis] + placing.value[axis] + closeUp.value[axis]}px`
  return `${at('x')} ${at('y')}`
})
</script>

<template>
  <!-- The browser closes a dialog by itself if somebody insists, for example with the back button of a phone. -->
  <dialog
    ref="dialog"
    class="stage"
    :class="{ holding: held }"
    tabindex="-1"
    :aria-label="`${item.book.title} by ${item.book.author}`"
    :style="{
      '--book': colors.ground,
      '--on-book': colors.ink,
      '--width': `${isSpread ? openLayout.width : closedLayout.width}px`,
      '--cover-width': `${layout.width}px`,
      '--height': `${layout.height}px`,
      '--x': `${layout.x}px`,
      '--y': `${layout.y}px`,
      '--title-lines': layout.titleLines,
      '--padding': `${layout.padding}px`,
      '--below': `${layout.below}px`,
      // Seen straight on, wherever it is, so that no side of it appears too early.
      perspectiveOrigin: origin,
      // While it glides, it has its own, as the browser can't move this one without drawing everything anew.
      perspective: isGliding ? 'none' : `${viewDistance * closeUp.scale}px`,
      opacity: visible,
    }"
    @cancel.self.prevent="leave"
    @close.self="emit('close')"
    v-on="listeners"
    @click.capture="click"
    @click.self="clickBeside"
    @dragstart.prevent
  >
    <EntriesFiller v-if="entries && hasLanded" :entries="entries" :layout="openLayout" :rights="rights" @filled="sections = $event" />
    <div ref="dark" class="dark" :class="{ darker: suggestion }" :style="{ opacity: arrived }" @click="clickBeside" />
    <BookSpread
      v-if="isSpread"
      v-model:text-size="textSize"
      :book="item.book"
      v-bind="{ pages, ratings, picture, loading, scale, cover, position, ...mark }"
      :layout="openLayout"
      :width="item.width"
      @turn="turn"
      @write="write"
      @remove="askToDelete"
      @like="like($event.id)"
      @likers="likers = $event"
      @raters="rating = !busy"
      @comment="commenting = !busy"
      @bookmark="pullOut"
      @retry="retry"
    />
    <!-- It is kept, as it would take too long to make it again while the open book turns into it. -->
    <KeepAlive>
      <ClosedBook
        v-if="!isSpread"
        ref="closedBook"
        :book="item.book"
        v-bind="{ picture, loading, atGoogle, atHardcover, scale, placing, out, closeUp, detail, tile, arrived, ...mark }"
        :sealed="isSealed"
        :layout="closedLayout"
        :width="item.width"
        :angle="item.pose.angle"
        :shelf-scale="screen?.scale"
        :brightness="shelfBrightness"
        :opacity="shelfOpacity"
        @open="open"
        @bookmark="pullOut"
        @show-back="showBack"
      />
    </KeepAlive>

    <div
      v-if="state === 'closed'"
      class="below"
      :class="{
        flat: layout.low,
        noted: item.book.loan,
        asking: item.book.returnedFrom,
        recommended: suggestion,
        covering: closeUp.scale > 1,
        beneath: isMarkComing,
      }"
    >
      <ReaderStars v-if="suggestion?.rating" class="readers" :rating="suggestion.rating" detailed />
      <LoanNote v-if="item.book.loan" class="loan" :loan="item.book.loan" />
      <div class="buttons">
        <AppButton v-if="!readOnly && !item.book.returnedFrom" @click="editing = true">Edit</AppButton>
        <AppButton v-if="rights === 'all'" variant="outlined" @click="changingCover = true">Change cover</AppButton>
        <GivingBack v-if="isGivingBack" :book="item.book" @changed="showReturned" @removed="vanish" />
        <WishButton v-if="suggestion" :book="suggestion" :quiet="borrowing.isAvailable(item.book.id)" />
        <RequestButton v-if="borrowing.isAvailable(item.book.id)" :book="item.book.id" :borrowing="borrowing" />
        <PreviewButton v-if="atGoogle?.previewId" @click="reading = true" />
        <GoogleNote v-if="item.book.googleId">
          <GoogleLink :id="item.book.googleId" :title="item.book.title" />
        </GoogleNote>
      </div>
      <p v-if="isSealed">{{ isPhone() ? 'Swipe to turn, pinch to zoom' : 'Drag to turn, scroll to zoom' }}</p>
      <p v-else>{{ isPhone() ? 'Swipe to turn, pinch to zoom, tap to open' : 'Drag to turn, scroll to zoom, click to open' }}</p>
      <p v-if="isMarkMine" class="tip">Pull out the bookmark to change your page</p>
    </div>
    <IconButton v-if="state !== 'moving'" class="close" label="Close the book" @click="leave">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </IconButton>
  </dialog>
  <EditBookOverlay
    v-if="editing"
    :book="item.book"
    @close="closeWindow"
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
  <CommentOverlay
    v-if="commenting"
    :title="readOnly ? 'Comment' : 'Your comment'"
    :comment="item.book.comment"
    @close="closeWindow"
  />
  <BookmarkOverlay v-if="marking" :book="item.book" @close="putMarkBack" />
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
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.stage::backdrop {
  background: none;
}

/* Not on phones, as the browser would work out the style of everything again for nothing when a page starts to turn. */
@media (any-pointer: fine) {
  .stage:active :deep(:is(.book, .page)),
  .stage.holding,
  .stage.holding :deep(*) {
    cursor: grabbing;
  }
}

.dark {
  position: absolute;
  background: color-mix(in srgb, color-mix(in srgb, var(--color-background), var(--color-shadow) 60%) var(--dark, 84%), transparent);
  inset: 0;
}

/* The texts of the list behind it must not mix with those below the book. */
.darker {
  --dark: 95%;
}

.close {
  position: absolute;
  top: 16px;
  right: 16px;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.below {
  --behind: transparent;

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

/* The book comes down here. */
.beneath {
  opacity: 0;
}

/* A zoomed book is behind the controls. Then everything without a background of its own gets a small one, so that it
   can be read on every cover, and the rest of the book stays as it is. */
.covering {
  --behind: var(--color-surface-raised);
}

.below > p,
.loan,
.readers,
.buttons :deep(:is(.note, p > span)) {
  border-radius: 14px;
  background: var(--behind);
  /* Around it, as nothing should move while the user zooms. */
  box-shadow:
    -8px 0 0 var(--around, 4px) var(--behind),
    8px 0 0 var(--around, 4px) var(--behind);
  transition:
    background-color 0.2s,
    box-shadow 0.2s;
}

/* It is already as high as the buttons, and the picture in it has corners. */
.buttons :deep(.note) {
  border-radius: 8px;
  --around: 0px;
}

.buttons :deep(.outlined:enabled:not(:active)) {
  background: var(--behind);
}

@media (prefers-reduced-motion: no-preference) {
  .below {
    transition: opacity 0.2s;
  }
}

@media (prefers-reduced-motion: reduce) {
  .below > p,
  .loan,
  .readers,
  .buttons :deep(:is(.note, p > span)) {
    transition: none;
  }
}

/* One more row, for the rating. The book makes room for all of them, see `rowsBelow`. */
.recommended:not(.flat) {
  gap: 5px;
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
  margin: 0 14px 0 8px;
}

.loan {
  margin-bottom: 4px;
  padding: 0 16px;
  color: var(--color-text);
}

.flat .loan {
  max-width: 40%;
  margin: 0 0 0 14px;
  padding: 0;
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
@media (max-width: 719px) {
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

/* What went wrong is in the place of the text at the bottom, or above the only row, so that no button moves. */
.recommended .buttons {
  position: relative;
}

.recommended .buttons :deep(.request) {
  position: static;
}

.recommended .buttons :deep(:is(.wish, .request) > [role='alert']) {
  position: absolute;
  top: calc(100% + 5px);
  left: 50%;
  width: max-content;
  max-width: calc(100vw - 16px);
  translate: -50%;
}

.flat.recommended .buttons :deep(:is(.wish, .request) > [role='alert']) {
  top: auto;
  bottom: calc(100% + 3px);
}

.recommended:is(.noted, :has([role='alert'])) > p,
.recommended .buttons:has(.wish [role='alert']) :deep(.request > [role='alert']) {
  display: none;
}

/* Two buttons with a text have to fit next to each other. */
@media (max-width: 759px), (max-height: 499px) {
  .recommended .buttons :deep(:is(.wish, .request) > button) {
    min-width: 162px;
    padding-inline: 10px;
    font-size: 0.9375rem;
  }

  /* As wide as its longest text. */
  .recommended .buttons :deep(.wish > button) {
    min-width: 176px;
  }
}

@media (max-width: 379px) {
  .recommended .buttons {
    padding: 0 8px;
  }

  .recommended .buttons :deep(:is(.wish, .request) > button) {
    min-width: 146px;
    padding-inline: 6px;
    font-size: 0.875rem;
  }

  .recommended .buttons :deep(.wish > button) {
    min-width: 146px;
    padding-inline: 2px;
    font-size: 0.8125rem;
  }
}

/* In the free corner across from the X, as the buttons need the whole row. */
.flat .readers {
  position: absolute;
  top: calc(20px - var(--below));
  left: 24px;
  max-width: 160px;
  text-align: left;
}

.flat .readers :deep(.count) {
  display: block;
}

.flat .readers :deep(.dot),
.flat.recommended:has(.request) > p {
  display: none;
}

@media (max-width: 759px) {
  .flat.recommended .buttons {
    padding: 0 8px;
    gap: 8px;
  }
}

@media (max-width: 659px) {
  .flat.recommended .buttons {
    padding: 0 4px;
    gap: 4px;
  }

  .flat.recommended .buttons :deep(:is(.wish, .request) > button) {
    min-width: 136px;
    padding-inline: 4px;
    font-size: 0.8125rem;
  }

  .flat.recommended .buttons :deep(.note) {
    gap: 6px;
  }

  .flat .readers {
    left: 14px;
    max-width: 130px;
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
