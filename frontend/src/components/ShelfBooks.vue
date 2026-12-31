<script setup lang="ts">
// The books and decorations of a shelf, and everything the user does with them there. This goes into ShelfFrame.
import { computed, inject, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { decorationNames, type Decoration } from '../../../shared/decorations.ts'
import type { Dog } from '../../../shared/dog.ts'
import { bayAt, bayInRow, bayOnShelf, bayWith, rowOf, shelfWidth, type Pose } from '../../../shared/shelf.ts'
import { landings } from '../arrange/carry.ts'
import { bounds, corners } from '../arrange/geometry.ts'
import { closest, place, turn } from '../arrange/place.ts'
import { settle } from '../arrange/settle.ts'
import { gap, type Moves, type Space } from '../arrange/space.ts'
import { bookProgress } from '../bookmarks.ts'
import type { BorrowingHere } from '../borrowing.ts'
import { gapsAround, nextPlace, placeIn, poseAt, standingDecorations, type DecorationPlaces, type StandingDecoration } from '../decorating.ts'
import { lowerEdge, onScreen, useMoving, type Thing } from '../moving.ts'
import { belowBoard, bookNear, headsFor, infoPlace, loanHeight, pageHeight, requestHeight } from '../shelf.ts'
import { posesOf, standingBooks, type Poses, type Standing } from '../standing.ts'
import BookControls from './BookControls.vue'
import BookInfo from './BookInfo.vue'
import DecorationBox from './DecorationBox.vue'
import OpenBook from './OpenBook.vue'
import PageOverlay from './PageOverlay.vue'
import ShelfBook from './ShelfBook.vue'
import ShelfDecoration from './ShelfDecoration.vue'
import ShelfDog from './ShelfDog.vue'
import type ZoomArea from './ZoomArea.vue'
import type { Point } from '../zoom.ts'

const { books, decorations, space, area, found, added, readOnly, borrowing } = defineProps<{
  books: Book[]
  decorations: Decoration[]
  /** The dog in front of the shelf, if there is one. */
  dog?: Dog
  /** What the shelf with its decorations is for the books, and how big it is. */
  space: Space
  /** The shelf of a friend: nothing can be moved or changed. */
  readOnly: boolean
  /** What can be borrowed here, which is nothing on the own shelf. */
  borrowing: BorrowingHere
  /** The ids of the books that were just added, as long as they have a frame. */
  added?: number[]
  /** The decoration that was just placed from the shop, by its id, or the dog. */
  arrived?: number | 'dog'
  /** The ids of the books that a search has found, during a search. */
  found?: Set<number>
  /** What shows the shelf. */
  area: InstanceType<typeof ZoomArea> | null
}>()

const emit = defineEmits<{
  /** Books have a new place. */
  move: [Poses]
  /** The same for decorations. */
  place: [DecorationPlaces]
  putAway: [decoration: number]
  moveDog: [Dog]
  putDogAway: []
  /** There is no room to turn a book. */
  full: []
  /** There is no gap for a decoration. */
  crowded: []
  edited: [book: Book]
  deleted: [id: number]
}>()

const list = useTemplateRef('list')
const decorationList = useTemplateRef('decorationList')
const items = computed(() => standingBooks(books))
const itemWith = (id: number | undefined) => items.value.find(({ book }) => book.id === id)

const placed = computed(() => standingDecorations(decorations))
const isDecoration = (item: Thing): item is StandingDecoration => 'decoration' in item

const move = (moves: Moves<Standing>) => emit('move', posesOf(moves))
const moveDecoration = ({ decoration: { id } }: StandingDecoration, { x, y }: Pose) =>
  emit('place', new Map([[id, { bay: bayAt({ x, y }), x }]]))

const { held, isClose, carry, tilt, follow, cancel, poseOf, landing } = useMoving(
  () => area,
  () => items.value,
  () => space,
  (item, moves) => {
    if (!isDecoration(item)) return move(moves as Moves<Standing>)
    if (moves.has(item)) moveDecoration(item, moves.get(item)!)
  },
  () => emit('crowded'),
)
/** Where a book ends up that is let go somewhere, together with all others that move. */
function landBook(item: Standing) {
  const land = computed(() => landings(item, items.value, space))
  return (pose: Pose) => land.value(pose)
}
/** A decoration moves nothing else, so it needs a gap. */
function landDecoration(item: StandingDecoration) {
  const gaps = gapsAround(item.decoration, decorations, items.value, space)
  return (pose: Pose) => {
    const place = placeIn(gaps, pose, space)
    return place && new Map([[item, poseAt(item.decoration.kind, place)]])
  }
}

/**
 * What is carried is on a layer of its own, and so is the outline of its place. So a step of the finger only moves them,
 * and the shelf below is not drawn again. This has to wait for the view, as a layer that gets bigger may be blurry.
 */
const isLayered = (item: Thing) => item === held.value?.item && !held.value.turning && isClose.value

const screen = computed(() => area?.view && onScreen(area))

// The highlighted book, whose title and author are shown.
const lit = ref<number>()
/** Whether a finger or a pen has highlighted it. */
const isLitByTap = ref(false)
let leaving: ReturnType<typeof setTimeout> | undefined
/** The last two places of the mouse on the highlighted book that are not close to each other. */
let trail: Point[] = []
const stay = () => clearTimeout(leaving)
function light(item?: Standing, byTap = false) {
  stay()
  trail = []
  isLitByTap.value = byTap
  lit.value = item?.book.id
}
const unlight = () => light()
/** If something next to the title can be clicked, the mouse needs a moment to get there before another book, or none, takes over. */
function lightSoon(item?: Standing) {
  stay()
  // Nor does the mouse take the title away while the user types.
  leaving = setTimeout(() => infoBox.value?.isTyping() || light(item), 300)
}
onUnmounted(stay)

const isAsked = ({ book: { id } }: Standing) => borrowing.isAvailable(id) && borrowing.isAsked(id)

// Only on the own shelf.
const progress = inject(bookProgress, undefined)
/** The book whose page the user types into a window. */
const turning = shallowRef<number>()
const turned = computed(() => itemWith(turning.value)?.book)

const info = computed(() => {
  const item = itemWith(lit.value)
  if (!item || !screen.value) return
  const { left, scale } = screen.value
  const { book, pose } = item
  const x = left + pose.x * scale
  const hasButton = borrowing.isAvailable(book.id)
  const hasPage = Boolean(progress) && !readOnly && book.reading === 'now' && !book.returnedFrom
  const more = hasButton ? requestHeight : (book.loan ? loanHeight : 0) + (hasPage ? pageHeight : 0)
  const { covers, ...spot } = infoPlace(item, items.value, screen.value, lowerEdge(area!), more)
  const box = { book, borrowing: hasButton ? borrowing : undefined, progress: hasPage ? progress : undefined, ...spot }
  if (!(hasButton || hasPage) || !covers) return { ...box, x }
  // Next to the book, as the buttons would otherwise be where the user clicks to open it.
  const sides = bounds(corners(item, pose))
  return x > window.innerWidth / 2
    ? { ...box, x: left + sides.left * scale - 8, beside: 'left' as const }
    : { ...box, x: left + sides.right * scale + 8, beside: 'right' as const }
})

// The picked book, which has a frame, a handle and a button.
const picked = ref<number>()
/** Whether there is something to click in the box with the title. */
const isReachable = computed(() => Boolean(info.value?.borrowing || info.value?.progress))
const controls = computed(() => {
  const item = itemWith(picked.value)
  // Not while the book is carried.
  if (!item || !screen.value || (held.value && !held.value.turning)) return
  return {
    size: item,
    pose: poseOf(item),
    onScreen: screen.value,
    top: area!.edges().top,
    bottom: lowerEdge(area!),
    turning: Boolean(held.value),
    covered: Boolean(info.value),
  }
})

const focused = ref<number>()
/**
 * For frames that are equally thick at every zoom. Only the books with a frame get this: browsers would update the
 * styles of all books with every step of the zoom if they inherited it.
 */
const scaleFor = ({ book: { id } }: Standing) =>
  id === picked.value || id === focused.value || added?.includes(id) ? { '--scale': screen.value?.scale } : undefined

const bed = useTemplateRef('bed')
/** The dog bed is carried by itself, and nothing else moves with it. */
const isBusy = computed(() => Boolean(held.value || bed.value?.isDragging))

// The decoration that was clicked, with the box that puts it away.
const asked = shallowRef<{ id: number; byKeyboard: boolean }>()
const askedItem = computed(() => placed.value.find(({ decoration }) => decoration.id === asked.value?.id))
const askedBox = computed(() => {
  const item = askedItem.value
  if (!item || !asked.value || !screen.value || held.value) return
  const { left, top, scale } = screen.value
  return {
    name: decorationNames[item.decoration.kind],
    byKeyboard: asked.value.byKeyboard,
    x: left + item.pose.x * scale,
    top: top + (item.pose.y - item.height / 2) * scale,
    bottom: belowBoard(item.pose, screen.value),
    lowest: lowerEdge(area!),
  }
})
/** Whatever it belongs to. */
function hideBox() {
  asked.value = undefined
  bed.value?.hideBox()
}

function ask({ decoration: { id } }: StandingDecoration, byKeyboard = false) {
  unlight()
  picked.value = undefined
  hideBox()
  asked.value = { id, byKeyboard }
}

const decorationButtons = () => decorationList.value?.querySelectorAll<HTMLElement>('button') ?? []

/** Closes the box. The focus goes back to the decoration. */
function closeBox() {
  const index = placed.value.indexOf(askedItem.value!)
  asked.value = undefined
  decorationButtons()[index]?.focus({ preventScroll: true })
}

/** From there, the browser goes on to the next one by itself. */
function leaveBox(event: KeyboardEvent) {
  if (event.shiftKey) event.preventDefault()
  closeBox()
}

/** On a keyboard, the focus goes on to the next decoration, or to the last thing on the shelf. */
async function putAway() {
  const { id, byKeyboard } = asked.value!
  const index = placed.value.indexOf(askedItem.value!)
  asked.value = undefined
  emit('putAway', id)
  if (byKeyboard) await focusDecorationAt(index)
}

function putDogAway(byKeyboard: boolean) {
  emit('putDogAway')
  if (byKeyboard) void focusDecorationAt(placed.value.length)
}

/** Or the one before it, if there is no more. */
async function focusDecorationAt(index: number) {
  await nextTick()
  const next = decorationButtons()[Math.min(index, placed.value.length - 1)] ?? list.value!.querySelector('li:last-child button')
  next?.focus({ preventScroll: true })
}

function pick({ book }: Standing) {
  unlight()
  hideBox()
  picked.value = book.id
}

function letGo() {
  unlight()
  cancel()
  bed.value?.cancel()
  hideBox()
  picked.value = undefined
  area?.goBack()
}

/** Fingers also hit a thin book next to them. */
function itemAt({ clientX, clientY, pointerType }: PointerEvent) {
  // The shelf may not have been measured yet.
  if (!screen.value) return
  const { left, top, scale } = screen.value
  const point = { x: (clientX - left) / scale, y: (clientY - top) / scale }
  // Visitors can do nothing with a decoration.
  const things: Thing[] = readOnly ? items.value : [...items.value, ...placed.value]
  return bookNear(things, point, pointerType === 'mouse' ? gap / 2 : 12 / scale)
}

/** The mouse carries something at once. A finger has to hold it first, so that a swipe can start on a book. */
function grab(start: PointerEvent, now: PointerEvent, isHeld: boolean) {
  if (bed.value?.isOn(start)) {
    attendDog()
    return bed.value.grab(start, now, isHeld)
  }
  if (readOnly) return false
  const item = itemAt(start)
  const isPicked = item && !isDecoration(item) && item.book.id === picked.value
  if (!item || (!isHeld && start.pointerType !== 'mouse' && !isPicked)) return false
  const from = isHeld ? now : start
  if (isDecoration(item)) {
    unlight()
    hideBox()
    picked.value = undefined
    carry(item, from, landDecoration(item))
  } else {
    pick(item)
    carry(item, from, landBook(item))
  }
  follow(now)
  return true
}

/** For the dog and its bed. */
function attendDog() {
  unlight()
  hideBox()
  picked.value = undefined
}

/** A finger first highlights a book, and only the second tap opens it. Two quick taps zoom instead. */
function tap(event: PointerEvent) {
  hideBox()
  if (bed.value?.isOn(event)) {
    attendDog()
    return bed.value.tap(event)
  }
  if (area?.zoomByTap(event)) return
  const item = itemAt(event)
  if (item && isDecoration(item)) return ask(item)
  const before = picked.value
  const highlighted = lit.value
  if (!item || before !== undefined) letGo()
  if (!item) return
  if (event.pointerType === 'mouse' || item.book.id === highlighted) takeOut(item)
  else if (item.book.id !== before) light(item, true)
}

/** Where there is little room, the title and author appear below the finger, so the second quick tap may be on them. */
function tapInfo(event: PointerEvent, id: number) {
  if (!area?.zoomByTap(event)) takeOut(itemWith(id)!)
}

// The book that is taken off the shelf. It is invisible here until it is back.
const taken = shallowRef<{ id: number; key: number; highlighted: boolean; byKeyboard: boolean }>()
const takenItem = computed(() => itemWith(taken.value?.id))

// When a borrowed book is given back, it gets another id, but stays open as it is.
watch(
  () => books,
  () => {
    if (!taken.value || takenItem.value) return
    const copy = books.filter(({ returnedFrom }) => returnedFrom === taken.value!.id).at(-1)
    if (copy) taken.value = { ...taken.value, id: copy.id }
  },
)

const elementOf = (id: number) => list.value!.children[items.value.findIndex(({ book }) => book.id === id)]!

function takeOut({ book: { id } }: Standing, byKeyboard = false) {
  if (!screen.value) return
  const highlighted = lit.value === id
  letGo()
  taken.value = { id, key: id, highlighted, byKeyboard }
}

/** How bright a book is during a search, see ShelfBook. */
const brightnessOf = (id: number) => (!found ? 1 : found.has(id) ? 1.16 : 0.3)

/** How much of a lent book can be seen, see ShelfBook too. */
const opacityOf = ({ id, loan }: Book) => (loan?.kind !== 'lent' ? 1 : found?.has(id) ? 0.6 : 0.34)

/**
 * On a keyboard, the focus goes back to the book, or to the one that is now in its place in the list. After
 * a click with the mouse, the frame of the focus would only be in the way.
 */
async function putBack(id: number) {
  const byKeyboard = taken.value?.byKeyboard
  const index = items.value.findIndex(({ book }) => book.id === id)
  taken.value = undefined
  if (!byKeyboard) return
  await nextTick()
  const element = list.value?.children[Math.min(index, items.value.length - 1)]
  element?.querySelector('button')!.focus({ preventScroll: true })
}

function removeTaken(id: number) {
  void putBack(id)
  emit('deleted', id)
}

/** Only for the mouse. While its button is pressed, it moves something. */
function hover(event: PointerEvent, item: Standing) {
  if (event.pointerType !== 'mouse' || event.buttons || item.book.id === picked.value || asked.value) return
  const point = { x: event.clientX, y: event.clientY }
  if (item.book.id !== lit.value) {
    // On the way to the button, the mouse may cross other books, for example in a pile.
    const box = isReachable.value && infoBox.value?.bounds()
    if (box && trail[0] && headsFor(box, trail[0], point)) return lightSoon(item)
    light(item)
  }
  stay()
  const last = trail.at(-1)
  if (!last || Math.hypot(point.x - last.x, point.y - last.y) >= 10) trail = [...trail.slice(-1), point]
}

function leave(event: PointerEvent, { book }: Standing) {
  if (event.pointerType !== 'mouse') return
  // The trail tells that the mouse has highlighted the book, and not the keyboard.
  if (isReachable.value && (trail.length || book.id === lit.value)) lightSoon()
  else if (book.id === lit.value) unlight()
}

function focus(event: FocusEvent, item: Standing) {
  if (!(event.target as Element).matches(':focus-visible')) return
  focused.value = item.book.id
  area?.reveal(item.pose)
  if (item.book.id !== picked.value) light(item)
}

const focusedDecoration = ref<number>()
function focusDecoration(event: FocusEvent, { decoration, pose, width }: StandingDecoration) {
  if (!(event.target as Element).matches(':focus-visible')) return
  focusedDecoration.value = decoration.id
  area?.reveal({ ...pose, width })
}

function blur(event: FocusEvent, { book }: Standing) {
  focused.value = undefined
  if (book.id === lit.value && !isInInfo(event.relatedTarget)) unlight()
}

const infoBox = useTemplateRef('infoBox')
/** Without a button in it, the box never stops the mouse, also if a finger has highlighted the book. */
function enterInfo() {
  isLitByTap.value = false
  stay()
}
const bookButton = (id: number) => elementOf(id).querySelector('button')!
const isInInfo = (target: EventTarget | null) => Boolean((target as Element | null)?.closest('.info'))

/** The button next to the title comes right after its book, although it is somewhere else on the page. */
function goToButton(event: KeyboardEvent, { book }: Standing) {
  if (!event.shiftKey && book.id === lit.value && infoBox.value?.focusButton()) event.preventDefault()
}

/** Back to the book. From there, the browser goes on to the next one by itself. */
function leaveButton(event: KeyboardEvent) {
  if (event.shiftKey) event.preventDefault()
  bookButton(lit.value!).focus({ preventScroll: true })
}

const ways: Record<string, { right: number; down: number }> = {
  ArrowLeft: { right: -1, down: 0 },
  ArrowRight: { right: 1, down: 0 },
  ArrowUp: { right: 0, down: -1 },
  ArrowDown: { right: 0, down: 1 },
}

/** The arrow keys move a book past the next one, or to the next board. */
function moveWithKey(event: KeyboardEvent, item: Standing) {
  const way = ways[event.key]
  if (!way || held.value || readOnly) return
  event.preventDefault()
  pick(item)
  const { pose } = item
  const row = rowOf(bayAt(pose))
  if (way.down) {
    const bay = bayInRow(row + way.down, pose.x, space)
    if (bay === undefined) return
    const { left, right, board } = bayWith(bay)
    const x = Math.min(right, Math.max(left, pose.x))
    return finish(closest(item, { ...pose, x, y: board - item.height / 2 }, items.value, space))
  }
  for (let distance = 12; distance < shelfWidth(space.sections); distance += 12) {
    const next = { ...pose, x: pose.x + way.right * distance }
    // A row on top can end before the shelf below it does.
    if (rowOf(bayOnShelf(next, space)) !== row) return
    const moves = place(item, next, items.value, space)
    const x = moves?.get(item)?.x ?? pose.x
    if ((x - pose.x) * way.right > 1) return finish(moves)
  }

  function finish(moves: Moves<Standing> | undefined) {
    if (!moves) return
    const settled = settle(items.value, space, moves)
    move(settled)
    area?.reveal(settled.get(item) ?? pose)
  }
}

/** The arrow keys move a decoration through the gaps. */
async function moveDecorationWithKey(event: KeyboardEvent, item: StandingDecoration) {
  const way = ways[event.key]
  if (!way || held.value) return
  event.preventDefault()
  asked.value = undefined
  const { decoration } = item
  const place = nextPlace(gapsAround(decoration, decorations, items.value, space), decoration.place, way)
  if (!place) return
  const button = event.currentTarget as HTMLElement
  const pose = poseAt(decoration.kind, place)
  moveDecoration(item, pose)
  area?.reveal({ ...pose, width: item.width })
  await nextTick()
  // It has lost the focus if it has another place in the list now.
  button.querySelector('button')?.focus({ preventScroll: true })
}

function turnTo(item: Standing, angle: number) {
  const moves = turn(item, angle, items.value, space)
  if (moves) move(settle(items.value, space, moves))
  else emit('full')
}

function pressEsc(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (held.value) return cancel()
  if (bed.value?.isAsking()) return bed.value.closeBox()
  if (document.activeElement?.closest('.decoration')) return closeBox()
  // The focus does not get lost together with the handle and the button.
  const isOnControls = document.activeElement?.closest('.handle, .lay, .info')
  const book = isOnControls && list.value!.querySelector<HTMLElement>('.picked button, .lit button')
  letGo()
  if (book) book.focus()
}

onMounted(() => window.addEventListener('keydown', pressEsc))
onUnmounted(() => window.removeEventListener('keydown', pressEsc))

/** The view is another one now. */
function changeView() {
  unlight()
  asked.value = undefined
  bed.value?.changeView()
}

defineExpose({
  grab,
  tap,
  changeView,
  letGo,
  /**
   * For a book that was chosen somewhere else. It may be on a part of the shelf that is not on the screen. Says
   * whether the book is there, as it may not have a place yet.
   */
  takeOutById(id: number, byKeyboard = false) {
    const item = itemWith(id)
    if (!item) return false
    area?.reveal(item.pose)
    takeOut(item, byKeyboard)
    return true
  },
  /** Whether something is in the user's hand. */
  held: isBusy,
  /** Whether a book is taken off the shelf. */
  isOpen: computed(() => Boolean(taken.value)),
})
</script>

<template>
  <ul ref="list" aria-label="Books">
    <!-- Only a click with the keyboard has no detail. The mouse and the fingers arrive as taps.
         A click with the mouse does not focus a book, as the frame for the keyboard would then appear later.
         While something is carried, only what moves is rendered again. So v-memo needs everything that a book shows. -->
    <ShelfBook
      v-for="item in items"
      :key="item.book.id"
      v-memo="[
        item,
        poseOf(item),
        item === held?.item,
        held?.turning,
        isLayered(item),
        scaleFor(item)?.['--scale'],
        found,
        added?.includes(item.book.id),
        item.book.id === lit,
        item.book.id === picked,
        item.book.id === taken?.id,
        isAsked(item),
      ]"
      :item="item"
      :pose="poseOf(item)"
      :held="item === held?.item"
      :asked="isAsked(item)"
      :style="scaleFor(item)"
      :class="{
        new: added?.includes(item.book.id),
        found: found?.has(item.book.id),
        missed: found && !found.has(item.book.id),
        lit: item.book.id === lit,
        picked: item.book.id === picked,
        carried: item === held?.item && !held.turning,
        layered: isLayered(item),
        taken: item.book.id === taken?.id,
      }"
      @pointerdown="$event.pointerType === 'mouse' && $event.preventDefault()"
      @pointermove="hover($event, item)"
      @pointerleave="leave($event, item)"
      @focusin="focus($event, item)"
      @focusout="blur($event, item)"
      @keydown.tab="goToButton($event, item)"
      @keydown="moveWithKey($event, item)"
      @click="!$event.detail && takeOut(item, true)"
    />
  </ul>
  <ul v-if="placed.length" ref="decorationList" aria-label="Decorations">
    <ShelfDecoration
      v-for="item in placed"
      :key="item.decoration.id"
      v-memo="[
        item,
        poseOf(item),
        readOnly,
        item === held?.item,
        item === held?.item && held.blocked,
        isLayered(item),
        item.decoration.id === focusedDecoration && screen?.scale,
        found,
        item.decoration.id === arrived,
      ]"
      :item="item"
      :pose="poseOf(item)"
      :read-only="readOnly"
      :style="item.decoration.id === focusedDecoration ? { '--scale': screen?.scale } : undefined"
      :class="{
        held: item === held?.item,
        blocked: item === held?.item && held.blocked,
        layered: isLayered(item),
        missed: found,
        arrived: item.decoration.id === arrived,
      }"
      @pointerdown="$event.pointerType === 'mouse' && $event.preventDefault()"
      @focusin="focusDecoration($event, item)"
      @focusout="focusedDecoration = undefined"
      @keydown="!readOnly && moveDecorationWithKey($event, item)"
      @click="!$event.detail && !readOnly && ask(item, true)"
    />
  </ul>
  <ShelfDog
    v-if="dog"
    ref="bed"
    :bed="dog"
    :sections="space.sections"
    :read-only="readOnly"
    :is-resting="Boolean(taken)"
    :arrived="arrived === 'dog'"
    :missed="Boolean(found)"
    :area="area"
    @move="emit('moveDog', $event)"
    @put-away="putDogAway"
  />
  <div
    v-if="landing"
    class="landing"
    :class="{ round: isDecoration(landing.item), layered: isLayered(landing.item) }"
    :style="{
      width: `${landing.item.width}px`,
      height: `${landing.item.height}px`,
      translate: `calc(${landing.pose.x}px - 50%) calc(${landing.pose.y}px - 50%)`,
      rotate: `${landing.pose.angle}deg`,
      '--scale': screen?.scale,
    }"
  />
  <BookControls
    v-if="controls"
    v-bind="controls"
    @grab="tilt(itemWith(picked)!, $event)"
    @tilt="turnTo(itemWith(picked)!, controls.pose.angle + $event)"
    @turn-to="turnTo(itemWith(picked)!, $event)"
  />
  <DecorationBox
    v-if="askedBox"
    :key="asked?.id"
    v-bind="askedBox"
    @put-away="putAway"
    @leave="leaveBox"
  />
  <BookInfo
    v-if="info"
    ref="infoBox"
    :key="`${info.book.id} ${info.room}`"
    v-bind="info"
    :tappable="isLitByTap"
    @enter="enterInfo"
    @leave="isReachable && lightSoon()"
    @tab="leaveButton"
    @blur="unlight"
    @open="tapInfo($event, info.book.id)"
    @ask-page="turning = info.book.id"
  />
  <PageOverlay v-if="turned" :book="turned" @close="turning = undefined" />
  <Teleport to="body">
    <OpenBook
      v-if="taken && takenItem && screen"
      :key="taken.key"
      :item="takenItem"
      :screen="screen"
      :highlighted="taken.highlighted"
      :by-keyboard="taken.byKeyboard"
      :brightness="brightnessOf(taken.id)"
      :opacity="opacityOf(takenItem.book)"
      :read-only="readOnly"
      :borrowing="borrowing"
      @close="putBack(taken.id)"
      @edited="emit('edited', $event)"
      @deleted="removeTaken(taken.id)"
    />
  </Teleport>
</template>

<style scoped>
/* The middle of everything is measured from the upper left corner of the shelf. */
ul {
  position: absolute;
  top: 0;
  left: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Where the carried book or decoration will land. */
.landing {
  position: absolute;
  z-index: 4;
  top: 0;
  left: 0;
  border: calc(2px / var(--scale, 1)) dashed var(--color-accent);
  background: color-mix(in srgb, var(--color-accent) 24%, transparent);
  pointer-events: none;
}

.round {
  border-radius: 6px;
}

.layered {
  will-change: translate;
}
</style>
