<script setup lang="ts">
// The books of a shelf, and everything the user does with them there. This goes into OakShelf.
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { shelf } from '../../../shared/shelf.ts'
import { closest, place, turn } from '../arrange/place.ts'
import { settle } from '../arrange/settle.ts'
import { bayAt, gap, type Moves } from '../arrange/space.ts'
import { onScreen, useMoving } from '../moving.ts'
import { bookNear, infoPlace } from '../shelf.ts'
import { posesOf, standingBooks, type Poses, type Standing } from '../standing.ts'
import BookControls from './BookControls.vue'
import BookInfo from './BookInfo.vue'
import OpenBook from './OpenBook.vue'
import ShelfBook from './ShelfBook.vue'
import type ZoomArea from './ZoomArea.vue'

const { books, area, found, readOnly } = defineProps<{
  books: Book[]
  /** The shelf of a friend: nothing can be moved or changed. */
  readOnly: boolean
  /** The id of the book that was just added. */
  added?: number
  /** The ids of the books that a search has found, during a search. */
  found?: Set<number>
  /** What shows the shelf. */
  area: InstanceType<typeof ZoomArea> | null
}>()

const emit = defineEmits<{
  /** Books have a new place. */
  move: [Poses]
  /** There is no room to turn a book. */
  full: []
  edited: [book: Book]
  deleted: [id: number]
}>()

const list = useTemplateRef('list')
const items = computed(() => standingBooks(books))
const itemWith = (id: number | undefined) => items.value.find(({ book }) => book.id === id)

const move = (moves: Moves<Standing>) => emit('move', posesOf(moves))
const { held, carry, tilt, follow, cancel, poseOf, landing } = useMoving(() => area, () => items.value, move)

const screen = computed(() => area?.view && onScreen(area))

// The highlighted book, whose title and author are shown.
const lit = ref<number>()
const light = ({ book }: Standing) => (lit.value = book.id)
const unlight = () => (lit.value = undefined)
const info = computed(() => {
  const item = itemWith(lit.value)
  if (!item || !screen.value) return
  const { left, scale } = screen.value
  const x = left + item.pose.x * scale
  return { book: item.book, x, ...infoPlace(item, items.value, screen.value, window.innerHeight) }
})

// The picked book, which has a frame, a handle and a button.
const picked = ref<number>()
const controls = computed(() => {
  const item = itemWith(picked.value)
  // Not while the book is carried.
  if (!item || !screen.value || (held.value && !held.value.turning)) return
  return {
    size: item,
    pose: poseOf(item),
    onScreen: screen.value,
    top: area!.edges().top,
    turning: Boolean(held.value),
    covered: Boolean(info.value),
  }
})

function pick({ book }: Standing) {
  unlight()
  picked.value = book.id
}

function letGo() {
  unlight()
  cancel()
  picked.value = undefined
  area?.goBack()
}

/** Fingers also hit a thin book next to them. */
function itemAt({ clientX, clientY, pointerType }: PointerEvent) {
  // The shelf may not have been measured yet.
  if (!screen.value) return
  const { left, top, scale } = screen.value
  const point = { x: (clientX - left) / scale, y: (clientY - top) / scale }
  return bookNear(items.value, point, pointerType === 'mouse' ? gap / 2 : 12 / scale)
}

/** The mouse carries a book at once. A finger has to hold it first, so that a swipe can start on a book. */
function grab(start: PointerEvent, now: PointerEvent, isHeld: boolean) {
  if (readOnly) return false
  const item = itemAt(start)
  if (!item || (!isHeld && start.pointerType !== 'mouse' && item.book.id !== picked.value)) return false
  pick(item)
  carry(item, isHeld ? now : start)
  follow(now)
  return true
}

/** A finger first highlights a book, and only the second tap opens it. */
function tap(event: PointerEvent) {
  const item = itemAt(event)
  const before = picked.value
  const highlighted = lit.value
  if (!item || before !== undefined) letGo()
  if (!item) return
  if (event.pointerType === 'mouse' || item.book.id === highlighted) takeOut(item)
  else if (item.book.id !== before) light(item)
}

// The book that is taken off the shelf. It is invisible here until it is back.
const taken = shallowRef<{ id: number; titleSize: number; highlighted: boolean; byKeyboard: boolean }>()
const takenItem = computed(() => itemWith(taken.value?.id))

const elementOf = (id: number) => list.value!.children[items.value.findIndex(({ book }) => book.id === id)]!
const titleSizeOf = (id: number) => parseFloat(getComputedStyle(elementOf(id).querySelector('.title')!).fontSize)

function takeOut({ book: { id } }: Standing, byKeyboard = false) {
  if (!screen.value) return
  const highlighted = lit.value === id
  letGo()
  taken.value = { id, titleSize: titleSizeOf(id), highlighted, byKeyboard }
}

/** How bright a book is during a search, see ShelfBook. */
const brightnessOf = (id: number) => (!found ? 1 : found.has(id) ? 1.16 : 0.3)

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

async function showEdited(book: Book) {
  emit('edited', book)
  await nextTick()
  if (taken.value) taken.value = { ...taken.value, titleSize: titleSizeOf(book.id) }
}

function removeTaken(id: number) {
  void putBack(id)
  emit('deleted', id)
}

// Only for the mouse. While its button is pressed, it moves something.
const hover = (event: PointerEvent, item: Standing) =>
  event.pointerType === 'mouse' && !event.buttons && item.book.id !== picked.value && light(item)
const leave = (event: PointerEvent, { book }: Standing) =>
  event.pointerType === 'mouse' && book.id === lit.value && unlight()

function focus(event: FocusEvent, item: Standing) {
  if (!(event.target as Element).matches(':focus-visible')) return
  area?.reveal(item.pose)
  if (item.book.id !== picked.value) light(item)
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
  if (way.down) {
    const bay = shelf.bays[bayAt(pose.y) + way.down]
    return bay && finish(closest(item, { ...pose, y: bay.board - item.height / 2 }, items.value))
  }
  for (let distance = 12; distance < shelf.width; distance += 12) {
    const moves = place(item, { ...pose, x: pose.x + way.right * distance }, items.value)
    const x = moves?.get(item)?.x ?? pose.x
    if ((x - pose.x) * way.right > 1) return finish(moves)
  }

  function finish(moves: Moves<Standing> | undefined) {
    if (!moves) return
    const settled = settle(items.value, moves)
    move(settled)
    area?.reveal(settled.get(item) ?? pose)
  }
}

function turnTo(item: Standing, angle: number) {
  const moves = turn(item, angle, items.value)
  if (moves) move(settle(items.value, moves))
  else emit('full')
}

function pressEsc(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (held.value) return cancel()
  // The focus does not get lost together with the handle and the button.
  const isOnControls = document.activeElement?.closest('.handle, .lay')
  const book = isOnControls && list.value!.querySelector<HTMLElement>('.picked button')
  letGo()
  if (book) book.focus()
}

onMounted(() => window.addEventListener('keydown', pressEsc))
onUnmounted(() => window.removeEventListener('keydown', pressEsc))

defineExpose({ grab, tap, unlight, letGo, held })
</script>

<template>
  <ul ref="list" aria-label="Books">
    <!-- Only a click with the keyboard has no detail. The mouse and the fingers arrive as taps.
         A click with the mouse does not focus a book, as the frame for the keyboard would then appear later. -->
    <ShelfBook
      v-for="item in items"
      :key="item.book.id"
      :item="item"
      :pose="poseOf(item)"
      :held="item === held?.item"
      :class="{
        new: item.book.id === added,
        found: found?.has(item.book.id),
        missed: found && !found.has(item.book.id),
        lit: item.book.id === lit,
        picked: item.book.id === picked,
        carried: item === held?.item && !held.turning,
        taken: item.book.id === taken?.id,
      }"
      @pointerdown="$event.pointerType === 'mouse' && $event.preventDefault()"
      @pointermove="hover($event, item)"
      @pointerleave="leave($event, item)"
      @focusin="focus($event, item)"
      @focusout="item.book.id === lit && unlight()"
      @keydown="moveWithKey($event, item)"
      @click="!$event.detail && takeOut(item, true)"
    />
  </ul>
  <div
    v-if="landing"
    class="landing"
    :style="{
      width: `${landing.item.width}px`,
      height: `${landing.item.height}px`,
      translate: `calc(${landing.pose.x}px - 50%) calc(${landing.pose.y}px - 50%)`,
      rotate: `${landing.pose.angle}deg`,
    }"
  />
  <BookControls
    v-if="controls"
    v-bind="controls"
    @grab="tilt(itemWith(picked)!, $event)"
    @tilt="turnTo(itemWith(picked)!, controls.pose.angle + $event)"
    @turn-to="turnTo(itemWith(picked)!, $event)"
  />
  <BookInfo v-if="info" :key="`${info.book.id} ${info.room}`" v-bind="info" />
  <Teleport to="body">
    <OpenBook
      v-if="taken && takenItem && screen"
      :key="taken.id"
      :item="takenItem"
      :screen="screen"
      :title-size="taken.titleSize"
      :highlighted="taken.highlighted"
      :by-keyboard="taken.byKeyboard"
      :brightness="brightnessOf(taken.id)"
      :read-only="readOnly"
      @close="putBack(taken.id)"
      @edited="showEdited"
      @deleted="removeTaken(taken.id)"
    />
  </Teleport>
</template>

<style scoped>
/* The middle of each book is measured from the upper left corner of the shelf. */
ul {
  position: absolute;
  top: 0;
  left: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Where the carried book will land. */
.landing {
  position: absolute;
  z-index: 4;
  top: 0;
  left: 0;
  border: calc(2px / var(--scale, 1)) dashed var(--color-accent);
  background: color-mix(in srgb, var(--color-accent) 24%, transparent);
  pointer-events: none;
}
</style>
