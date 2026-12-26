<script setup lang="ts">
// The books of a shelf, and everything the user does with them there. This goes into OakShelf.
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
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
import ShelfBook from './ShelfBook.vue'
import type ZoomArea from './ZoomArea.vue'

const { books, area } = defineProps<{
  books: Book[]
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
  const item = itemAt(start)
  if (!item || (!isHeld && start.pointerType !== 'mouse' && item.book.id !== picked.value)) return false
  pick(item)
  carry(item, isHeld ? now : start)
  follow(now)
  return true
}

function tap(event: PointerEvent) {
  const item = itemAt(event)
  const before = picked.value
  if (!item || before) letGo()
  if (item && item.book.id !== before && event.pointerType !== 'mouse') light(item)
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
  if (!way || held.value) return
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
    <!-- A click with the mouse does not focus a book, as the frame for the keyboard would then appear later. -->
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
      }"
      @pointerdown="$event.pointerType === 'mouse' && $event.preventDefault()"
      @pointermove="hover($event, item)"
      @pointerleave="leave($event, item)"
      @focusin="focus($event, item)"
      @focusout="item.book.id === lit && unlight()"
      @keydown="moveWithKey($event, item)"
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
