// Sorting the top 5 books by dragging them with the mouse or a finger. The places with their numbers stay where they
// are, only what is in them moves.
import { nextTick, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import { isCalm } from './device.ts'

/** This close to the upper or lower edge, the list scrolls along. */
const edge = 48

const middleOf = (element: Element) => {
  const { top, height } = element.getBoundingClientRect()
  return top + height / 2
}
/** What moves in a place comes first in it. */
const rowOf = (place: Element) => place.firstElementChild as HTMLElement
const coverOf = (place: Element) => place.querySelector<HTMLElement>('.cover')

/** Where a row makes room while another one is carried from one place to another. */
function roomFor(index: number, from: number, to: number) {
  if (index > from && index <= to) return index - 1
  return index < from && index >= to ? index + 1 : index
}

const glides = new WeakMap<Element, Animation>()
/** Moves a row from where it is seen now, as pixels from the middle of its place. */
function glide(row: HTMLElement, from: number, to = 0) {
  glides.get(row)?.cancel()
  row.style.translate = to ? `0 ${to}px` : ''
  if (isCalm() || Math.abs(from - to) < 0.5) return
  const steps = [{ translate: `0 ${from}px` }, { translate: `0 ${to}px` }]
  glides.set(row, row.animate(steps, { duration: 250, easing: 'cubic-bezier(0.2, 0, 0, 1)' }))
}

function scrollerOf(list: Element) {
  for (let element = list.parentElement; element; element = element.parentElement) {
    if (element.scrollHeight > element.clientHeight && getComputedStyle(element).overflowY === 'auto') return element
  }
}

export function useSortingTop(
  /** Its first children are the places of the books, with the id of the book as `data-book`. */
  list: Readonly<Ref<HTMLElement | null>>,
  ids: () => number[],
  /** A book was let go in another place, and the ids change now. */
  done: (from: number, to: number) => void,
) {
  /** The lifted book. */
  const held = ref<number>()
  let pointer: PointerEvent
  /** Pressed, but not dragged yet. */
  let pressed: { place: Element; start: PointerEvent; timer?: ReturnType<typeof setTimeout> } | undefined
  let drag: { from: number; to: number; grip: number; startY: number; scroller?: Element } | undefined
  /** Until the next press. The click that comes after a drag is not meant for the book. */
  let wasDragged = false
  /** Esc has ended the drag and may still be held down. */
  let isEscDown = false

  const places = () => [...list.value!.children].slice(0, ids().length)

  function release() {
    clearTimeout(pressed?.timer)
    pressed = undefined
  }

  function endDrag() {
    cancelAnimationFrame(frame)
    drag = undefined
  }

  function lift() {
    const from = places().indexOf(pressed!.place)
    release()
    if (from < 0 || ids().length < 2) return
    const row = rowOf(places()[from]!)
    // It may still be on its way from the last time.
    const grip = pointer.clientY - middleOf(row)
    glides.get(row)?.cancel()
    held.value = ids()[from]
    drag = { from, to: from, grip, startY: pointer.clientY, scroller: scrollerOf(list.value!) }
    wasDragged = true
    carry()
    last = performance.now()
    frame = requestAnimationFrame(moveAlong)
  }

  function carry() {
    const { from, to: before, grip } = drag!
    const all = places()
    const middles = all.map(middleOf)
    const { top, bottom } = list.value!.getBoundingClientRect()
    const half = all[from]!.getBoundingClientRect().height / 2
    const highest = Math.min(middles[0]!, top + half)
    const lowest = Math.max(middles.at(-1)!, bottom - half)
    const at = Math.min(lowest, Math.max(highest, pointer.clientY - grip))
    rowOf(all[from]!).style.translate = `0 ${at - middles[from]!}px`

    const distances = middles.map((middle) => Math.abs(middle - at))
    const to = distances.indexOf(Math.min(...distances))
    drag!.to = to
    all.forEach((place, index) => {
      const room = roomFor(index, from, to)
      if (index === from || room === roomFor(index, from, before)) return
      glide(rowOf(place), middleOf(rowOf(place)) - middles[index]!, middles[room]! - middles[index]!)
    })
  }

  let frame = 0
  let last = 0
  function moveAlong(now: number) {
    // The list has made room for something else.
    if (!list.value) return stop()
    const { scroller, startY } = drag!
    if (scroller && Math.abs(pointer.clientY - startY) > 4) {
      const { top, bottom } = scroller.getBoundingClientRect()
      const near = (distance: number) => Math.min(1, Math.max(0, edge - distance) / edge)
      const speed = near(bottom - pointer.clientY) - near(pointer.clientY - top)
      if (speed) scroller.scrollTop += speed * 0.55 * Math.min(40, Math.max(0, now - last))
    }
    last = now
    carry()
    frame = requestAnimationFrame(moveAlong)
  }

  function stop() {
    release()
    endDrag()
    held.value = undefined
  }

  function putBack() {
    if (drag && list.value) {
      for (const place of places()) glide(rowOf(place), middleOf(rowOf(place)) - middleOf(place))
    }
    stop()
  }

  function letGo() {
    carry()
    const { from, to } = drag!
    if (from === to) return putBack()
    // The book stays lifted until it is in its new place.
    endDrag()
    done(from, to)
  }

  // However the order changes, also in the middle of a drag: everything glides from where it is seen to its new place.
  watch(
    () => ids().join(),
    async () => {
      release()
      endDrag()
      const before = new Map(
        [...(list.value?.children ?? [])].map((place) => [
          place,
          { middle: middleOf(rowOf(place)), width: coverOf(place)?.offsetWidth ?? 0 },
        ]),
      )
      await nextTick()
      if (before.size && list.value) {
        for (const place of list.value.children) {
          const old = before.get(place)
          if (old) glide(rowOf(place), old.middle - middleOf(place))
          if (isCalm()) continue
          if (!old) place.animate({ opacity: [0, 1] }, 250)
          // The first one is bigger.
          const cover = coverOf(place)
          if (old?.width && cover && cover.offsetWidth !== old.width) {
            cover.animate({ scale: [old.width / cover.offsetWidth, 1] }, { duration: 250, easing: 'ease-out' })
          }
        }
      }
      held.value = undefined
    },
  )

  const isPointer = (event: PointerEvent) => event.pointerId === pointer?.pointerId && Boolean(pressed || drag)

  // The mouse and the fingers also count beside the list.
  const listeners: [string, (event: never) => void][] = [
    [
      'pointerdown',
      ({ isPrimary }: PointerEvent) => {
        if (!isPrimary) return
        // One before got lost.
        putBack()
        wasDragged = false
      },
    ],
    [
      'pointermove',
      (event: PointerEvent) => {
        if (!isPointer(event)) return
        if (!event.buttons) return putBack()
        pointer = event
        if (!pressed) return
        const { start } = pressed
        const isMouse = event.pointerType === 'mouse'
        // Nobody holds a finger completely still.
        if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < (isMouse ? 4 : 9)) return
        if (isMouse) lift()
        else release()
      },
    ],
    [
      'pointerup',
      (event: PointerEvent) => {
        if (!isPointer(event)) return
        pointer = event
        if (drag) letGo()
        else release()
      },
    ],
    ['pointercancel', (event: PointerEvent) => isPointer(event) && putBack()],
    [
      'keydown',
      (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || !(drag || (event.repeat && isEscDown))) return
        // Otherwise it would close the overlay.
        event.preventDefault()
        event.stopPropagation()
        isEscDown = true
        putBack()
      },
    ],
    ['keyup', ({ key }: KeyboardEvent) => key === 'Escape' && (isEscDown = false)],
  ]
  onMounted(() => {
    for (const [name, listener] of listeners) window.addEventListener(name, listener as EventListener, true)
  })
  onUnmounted(() => {
    stop()
    for (const [name, listener] of listeners) window.removeEventListener(name, listener as EventListener, true)
  })

  return {
    held,
    /** For the list. */
    events: {
      pointerdown(event: PointerEvent) {
        const target = event.target as Element
        const place = target.closest('[data-book]')
        if (event.button || !event.isPrimary || !place || target.closest('.buttons')) return
        pointer = event
        // A finger that moves at once scrolls.
        const timer = event.pointerType === 'mouse' ? undefined : setTimeout(lift, 330)
        pressed = { place, start: event, timer }
      },
      // Otherwise the browser would scroll now, and take the finger away.
      touchmove: (event: TouchEvent) => drag && event.preventDefault(),
      // Holding a finger on a book opens no menu.
      contextmenu: (event: Event) => (drag || pressed?.timer) && event.preventDefault(),
      // The browser would drag the picture of the cover.
      dragstart: (event: Event) => event.preventDefault(),
    },
    /** For every click on the list. Those of the keyboard have no detail. */
    skipClick(event: MouseEvent) {
      if (!wasDragged || !event.detail) return
      event.stopPropagation()
      event.preventDefault()
    },
  }
}
