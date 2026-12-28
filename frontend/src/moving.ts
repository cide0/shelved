// Moving a book or a decoration with the mouse or a finger, or tilting a book, until it is let go.
import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import type { Pose } from '../../shared/shelf.ts'
import { normalAngle } from './arrange/geometry.ts'
import { turn } from './arrange/place.ts'
import { settle } from './arrange/settle.ts'
import type { Moves, Space } from './arrange/space.ts'
import type ZoomArea from './components/ZoomArea.vue'
import type { StandingDecoration } from './decorating.ts'
import type { OnScreen } from './shelf.ts'
import type { Standing } from './standing.ts'

type Zoom = InstanceType<typeof ZoomArea>

/** Everything that can be moved on the shelf. */
export type Thing = Standing | StandingDecoration

export interface Held {
  item: Thing
  /** Tilted with the handle, and not carried around. */
  turning: boolean
  /** Where it is in the user's hand. */
  pose: Pose
  /** What would move if it was let go now. Nothing yet if the user has not moved it. */
  moves?: Moves<Thing>
  /** There is no place for it here. If it was let go now, it would go back. */
  blocked?: boolean
}

/** This close to the edge of the shelf's part of the screen, the view moves along. */
const edge = 48

/** Moves the view along while the pointer is close to its edge, or only to the sides. */
export function followEdge(area: Zoom, { clientX, clientY }: PointerEvent, time: number, isFlat = false) {
  const { left, top, width, height } = area.edges()
  const speed = (at: number, size: number) =>
    Math.min(1, Math.max(0, edge - at) / edge) - Math.min(1, Math.max(0, at - size + edge) / edge)
  const step = 0.55 * Math.min(40, time)
  const x = speed(clientX - left, width) * step
  const y = isFlat ? 0 : speed(clientY - top, height) * step
  if (x || y) area.moveBy(x, y)
}

export function onScreen(area: Zoom): OnScreen {
  const { left, top } = area.edges()
  const { x, y, scale } = area.view!
  return { left: left + x, top: top + y, scale }
}

/**
 * How far down a text or a button of something on the shelf may go: to the lower edge of the screen, or on phones to
 * the menu bar. The shelf ends 8 pixels above the edge of the screen.
 */
export const lowerEdge = (area: Zoom) => Math.min(window.innerHeight, area.edges().bottom + 8)

export function useMoving(
  area: () => Zoom | null,
  books: () => Standing[],
  space: () => Space,
  /** The user has let something go. */
  done: (item: Thing, moves: Moves<Thing>) => void,
  /** The same where there is no place for it. */
  refused: () => void,
) {
  const held = shallowRef<Held>()
  let pointer: PointerEvent
  let update: () => void

  const hasMoved = () => Boolean(held.value?.moves || held.value?.blocked)

  function start(event: PointerEvent, state: Held, onMove: () => void) {
    held.value = state
    pointer = event
    update = onMove
  }

  /** `land` finds out what moves if it is let go at a pose. It returns nothing if there is no place for it. */
  function carry(item: Thing, event: PointerEvent, land: (pose: Pose) => Moves<Thing> | undefined) {
    const toShelf = (event: PointerEvent) => {
      const { left, top, scale } = onScreen(area()!)
      return { x: (event.clientX - left) / scale, y: (event.clientY - top) / scale }
    }
    const { pose } = item
    const from = toShelf(event)
    const isStill = () => Math.hypot(pointer.clientX - event.clientX, pointer.clientY - event.clientY) <= 4
    start(event, { item, turning: false, pose }, () => {
      if (!hasMoved() && isStill()) return
      const to = toShelf(pointer)
      const next = { ...pose, x: pose.x + to.x - from.x, y: pose.y + to.y - from.y }
      // Back where it was, nothing changes.
      const isBack = Math.hypot(next.x - pose.x, next.y - pose.y) < 14
      const moves = isBack ? new Map() : land(next)
      held.value = { item, turning: false, pose: next, moves, blocked: !moves }
    })
    if (event.pointerType !== 'mouse') area()!.comeCloser(event)
    requestAnimationFrame(moveAlong)
  }

  function tilt(item: Standing, event: PointerEvent) {
    const { pose } = item
    const { left, top, scale } = onScreen(area()!)
    const angleOf = ({ clientX, clientY }: PointerEvent) =>
      (Math.atan2(clientY - top - pose.y * scale, clientX - left - pose.x * scale) * 180) / Math.PI
    start(event, { item, turning: true, pose }, () => {
      const angle = normalAngle(pose.angle + angleOf(pointer) - angleOf(event))
      const straight = [0, 90, -90, 180, -180].find((other) => Math.abs(angle - other) < 4)
      const turned = turn(item, straight ?? angle, books(), space())
      if (!turned) return
      // It only falls after it is let go.
      const moves = settle(books(), space(), turned, item)
      held.value = { item, turning: true, pose: moves.get(item) ?? pose, moves }
    })
  }

  let last = 0
  function moveAlong(now: number) {
    if (!held.value || held.value.turning) return
    const time = now - last
    last = now
    if (hasMoved()) followEdge(area()!, pointer, time)
    requestAnimationFrame(moveAlong)
  }

  function letGo() {
    const { item, turning, moves, blocked } = held.value!
    held.value = undefined
    if (blocked) return refused()
    // Only books can be tilted.
    if (moves) done(item, turning ? settle(books(), space(), moves as Moves<Standing>) : moves)
  }

  const isPointer = (event: PointerEvent) => held.value && event.pointerId === pointer.pointerId
  const cancel = () => (held.value = undefined)

  // The mouse and the fingers also count beside the shelf.
  const listeners: [string, (event: PointerEvent) => void, boolean?][] = [
    // A new first finger: the one before got lost. Before anybody else can use it.
    ['pointerdown', (event) => event.isPrimary && cancel(), true],
    [
      'pointermove',
      (event) => {
        if (!isPointer(event)) return
        pointer = event
        update()
      },
    ],
    ['pointerup', (event) => isPointer(event) && letGo()],
    ['pointercancel', (event) => isPointer(event) && cancel()],
  ]
  onMounted(() => {
    for (const [name, listener, capture] of listeners) {
      window.addEventListener(name, listener as EventListener, capture)
    }
  })
  onUnmounted(() => {
    cancel()
    for (const [name, listener, capture] of listeners) {
      window.removeEventListener(name, listener as EventListener, capture)
    }
  })

  // The view moves below the finger.
  watch(
    () => area()?.view,
    () => held.value && !held.value.turning && update(),
    { flush: 'sync' },
  )

  return {
    held,
    /** Lets the pointer carry something, starting where it is now. */
    carry,
    /** Lets the pointer tilt a book with the handle. */
    tilt,
    follow: (event: PointerEvent) => {
      pointer = event
      update()
    },
    cancel,
    /** Where something is drawn: also what is not decided yet. */
    poseOf: (item: Thing): Pose =>
      held.value?.item === item ? held.value.pose : (held.value?.moves?.get(item) ?? item.pose),
    /** Where the thing in the user's hand would land. */
    landing: computed(() => {
      const { item, turning, moves } = held.value ?? {}
      return item && moves && !turning ? { item, pose: moves.get(item) ?? item.pose } : undefined
    }),
  }
}
