// Pulls the bookmark out of a book that was taken off the shelf, and lets it fly into the window about it and back.
// Everything has one place in time, so the way can turn around at any moment, and nothing jumps.
import { computed, nextTick, ref, shallowRef, type InjectionKey } from 'vue'
import type { Bookmark } from '../../../shared/bookmarks.ts'
import { bookmarkSize } from '../bookmarks.ts'
import { isCalm } from '../device.ts'
import type { Point } from '../zoom.ts'
import { useAnimations } from './animate.ts'
import { flatten, lookBetween, lookOf, type Corners } from './markWay.ts'

/** In milliseconds: until the bookmark is free of the pages, and then until it is in the window. */
const slideTime = 360
const flyTime = 700
const wholeTime = slideTime + flyTime
/** It goes back faster. */
const hurry = 1.6
/** How fast it still is when it leaves the pages, where 1 would be its average speed. */
const speed = 0.5
/** From this part on, a release pulls it out. */
const enough = 0.15

/** Slow, fast, and slow again. */
const smooth = (part: number) => {
  const inside = Math.min(1, Math.max(0, part))
  return inside * inside * (3 - 2 * inside)
}
/** How far it is out of the pages. */
const slideAt = (part: number) => smooth(part) + speed * (part ** 3 - part ** 2)
/** When it is that far out. */
function timeOf(out: number) {
  let [from, to] = [0, 1]
  for (let i = 0; i < 20; i++) {
    const middle = (from + to) / 2
    if (slideAt(middle) < out) from = middle
    else to = middle
  }
  return from * slideTime
}

/** The parts of the window. */
export interface MarkWindow {
  /** Everything else that comes with it depends on two variables of this one, see BookmarkOverlay. */
  dialog: HTMLDialogElement
  /** The bookmark that flies over everything, and the shadow below it. */
  flying: HTMLElement
  shadow: HTMLElement
  /** The place of the bookmark in the window, and the picture there. */
  place: HTMLElement
  picture: HTMLElement
}

export function useMarkFlight() {
  const { animate } = useAnimations()
  /** Whether the window is there, also while it comes and goes. */
  const isOpen = ref(false)
  /** How far the bookmark is out of the pages, from 0 to 1. */
  const out = ref(0)
  /** From 0, in the book, to `wholeTime`, in the window. */
  const time = ref(0)
  /** It is on its way through the air or in the window, and no longer in the book. */
  const isAway = computed(() => time.value > slideTime)
  const hasLanded = computed(() => time.value === wholeTime)
  /** What was chosen last, until it is saved. */
  const chosen = shallowRef<Bookmark>()

  const shown = shallowRef<MarkWindow>()
  /** Belongs to the movement that is going on. Another one ends it. */
  let running: object | undefined
  let isLeaving = false
  /** By the browser, on the way back. */
  let wasClosed = false

  /** Where the whole bookmark is on the screen if it was just pulled out. */
  const corners = () =>
    [...(flight.tab?.querySelectorAll('.corner') ?? [])].map((corner) => {
      const { left, top } = corner.getBoundingClientRect()
      return { x: left, y: top }
    }) as Corners

  /** There is little room above a book, so it goes down while the bookmark is pulled out, and then comes back. */
  let room: Point = { x: 0, y: 0 }
  function makeRoom() {
    const all = corners()
    if (!all.length) return
    const fit = (key: 'x' | 'y', size: number) => {
      const [least, most] = [Math.min(...all.map((corner) => corner[key])), Math.max(...all.map((corner) => corner[key]))]
      const way = least < 16 ? 16 - least : Math.min(0, size - 16 - most)
      return Math.max(-0.45 * size, Math.min(0.45 * size, way))
    }
    room = { x: fit('x', window.innerWidth), y: fit('y', window.innerHeight) }
  }
  function pushBook(part: number) {
    const book = flight.tab?.parentElement
    if (!book) return
    // The closed book may be drawn larger than it is.
    const size = Number(book.style.zoom) || 1
    book.style.translate = part ? `${(room.x * part) / size}px ${(room.y * part) / size}px` : ''
  }

  /** It goes down late, so that the bookmark comes up first, and gently comes to rest. */
  const downAt = (part: number) => Math.max(0, part) ** 3 * (4 - 3 * part)
  function slide(part: number) {
    out.value = part
    pushBook(downAt(part))
  }

  function draw(now: number) {
    const part = Math.max(0, (now - slideTime) / flyTime)
    const { dialog, flying, shadow, place, picture } = shown.value ?? {}
    // First everything is measured, so that the browser arranges the page only once.
    const from = part && corners()
    const target = place?.getBoundingClientRect()
    const screen = flying?.parentElement!.getBoundingClientRect()

    time.value = now
    if (part) {
      out.value = 1
      pushBook(1 - smooth(part / 0.75))
    } else slide(slideAt(now / slideTime))
    if (!dialog || !flying || !shadow || !picture || !target || !screen) return

    const landed = smooth((part - 0.8) / 0.2)
    dialog.style.setProperty('--shown', String(smooth((part - 0.3) / 0.42)))
    dialog.style.setProperty('--landed', String(landed))
    flying.style.opacity = part ? String(1 - landed) : '0'
    if (!from || !from.length) return

    const { width, height, head } = bookmarkSize
    const start = lookOf(from)
    const end = {
      x: target.left + target.width / 2,
      y: target.top + (target.width * height) / width / 2,
      angle: 0,
      width: target.width,
      length: (target.width * height) / width,
    }
    // It leaves the pages as fast as it came out of them.
    const way = (start.length * (height - head)) / height
    const push = (way * speed * flyTime) / slideTime
    const look = lookBetween(start, end, part, push)
    const size = { width: target.width, height: end.length }
    flying.style.transform = flatten(look, { x: screen.left, y: screen.top }, size)
    picture.style.transform = flatten(look, { x: target.left, y: target.top }, size)
    // In the middle of the way, its shadow is the furthest away. At the end, that of the picture in the window takes over.
    const high = Math.sin(Math.PI * Math.min(1, part)) ** 2
    shadow.style.opacity = String(smooth(part / 0.25) * (0.6 - 0.22 * high) * (1 - landed))
    shadow.style.transform = `translate(${10 * high}px, ${8 + 34 * high}px) scale(${1 + 0.05 * high})`
  }

  /** Goes on to one of the two ends. Returns false if something else has come in between. */
  async function go(to: number, pace: number) {
    const own = (running = {})
    const from = time.value
    await animate(Math.abs(to - from) / pace, (part) => draw(from + (to - from) * part), () => running !== own)
    return running === own
  }

  const flight = {
    isOpen,
    out,
    isAway,
    hasLanded,
    chosen,
    /** The part of the bookmark that sticks out of the book, once the user has touched it. */
    tab: undefined as HTMLElement | undefined,
    shown,

    /** The way of the mouse or a finger since it has touched the bookmark. */
    drag(way: Point) {
      running = undefined
      if (!out.value) makeRoom()
      const { angle, length } = lookOf(corners())
      const up = { x: Math.sin(angle), y: -Math.cos(angle) }
      const whole = Math.max(90, (length * (bookmarkSize.height - bookmarkSize.head)) / bookmarkSize.height)
      const pulled = Math.max(0, way.x * up.x + way.y * up.y) / whole
      const back = Math.max(0, -(room.x * up.x + room.y * up.y)) / whole
      // The book goes down a bit in the meantime, and the bookmark has to stay at the finger.
      const nearly = pulled + back * downAt(Math.min(1, pulled))
      slide(Math.min(1, pulled + back * downAt(Math.min(1, nearly))))
    },

    /** Whether it was pulled far enough to come out. */
    isFarOut: () => out.value > enough,

    /** It slides back into the pages, a little too far at first. */
    async slideBack() {
      const own = (running = {})
      const from = out.value
      await animate(
        340,
        (part) => slide(from * ((1 - part) ** 3 - 1.9 * part * (1 - part) ** 2)),
        () => running !== own,
      )
      if (running === own) slide(0)
    },

    /** Opens the window, into which the bookmark flies. */
    async open() {
      if (isOpen.value) return
      running = undefined
      isLeaving = wasClosed = false
      isOpen.value = true
      if (isCalm()) {
        time.value = wholeTime
        return slide(0)
      }
      if (!out.value) makeRoom()
      time.value = timeOf(out.value)
      await nextTick()
      draw(time.value)
      if (await go(wholeTime, 1)) shown.value?.picture.style.removeProperty('transform')
    },

    /**
     * The whole way back, and closes the window. If the user doesn't want to wait for it, it is there at once.
     * Returns false if something else has come in between.
     */
    async leave() {
      if (!isOpen.value) return false
      const dialog = shown.value?.dialog
      if (dialog && !dialog.open && !wasClosed && !isCalm()) {
        // The browser insists on closing it if the user has done nothing in it. But they shall see the way back.
        wasClosed = true
        dialog.showModal()
        if (isLeaving) return false
      }
      if (isCalm() || isLeaving) {
        running = undefined
        draw(0)
      } else {
        isLeaving = true
        if (hasLanded.value) makeRoom()
        if (!(await go(0, hurry))) return false
      }
      isOpen.value = false
      return true
    },
  }
  return flight
}

export type MarkFlight = ReturnType<typeof useMarkFlight>

/** OpenBook has it, for the bookmark in the book and for the window. */
export const markFlight: InjectionKey<MarkFlight> = Symbol()
